#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0

"""Reconcile successful Diana EVM execution with native admission."""

import argparse
import hashlib
import json
import re
import subprocess
import tempfile

from datetime import datetime, timezone
from pathlib import Path


EVM = "https://evm-testnet.qore.host"
RPC = "https://rpc-testnet.qore.host"
REST = "https://api-testnet.qore.host"

CHAIN_ID = "0x2648"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class EvidenceReader:
    """Read-only transport and evidence persistence."""

    def __init__(self, directory):
        self.directory = directory

    def request(self, name, url, payload=None):
        path = self.directory / f"{name}.json"

        args = [
            "curl",
            "--fail-with-body",
            "--silent",
            "--show-error",
            "--connect-timeout", "10",
            "--max-time", "30",
            "--output", str(path),
        ]

        if payload is not None:
            args.extend([
                "-H", "Content-Type: application/json",
                "--data-binary", json.dumps(payload),
            ])

        args.append(url)

        subprocess.run(args, check=True)

        return json.loads(path.read_text())

    def evm(self, name, method, params):
        allowed = {
            "eth_chainId",
            "eth_getTransactionReceipt",
            "eth_getTransactionByHash",
            "eth_getBlockByNumber",
        }

        require(
            method in allowed,
            "Unsupported EVM method",
        )

        body = self.request(name, EVM, {
            "jsonrpc": "2.0",
            "id": 1,
            "method": method,
            "params": params,
        })

        require(
            body.get("jsonrpc") == "2.0"
            and body.get("id") == 1
            and body.get("error") is None
            and body.get("result") is not None,
            f"Invalid EVM response: {name}",
        )

        return body["result"]

    def block_results(self, name, height):
        body = self.request(
            name,
            f"{RPC}/block_results?height={height}",
        )

        require(
            body.get("error") is None,
            f"Invalid native block response: {name}",
        )

        result = body["result"]

        require(
            int(result["height"]) == height,
            "Unexpected native block height",
        )

        return result.get("txs_results") or []

    def seal(self):
        files = sorted(
            path for path in self.directory.iterdir()
            if path.is_file()
            and path.name != "SHA256SUMS"
        )

        manifest = "".join(
            f"{hashlib.sha256(path.read_bytes()).hexdigest()}"
            f"  {path.name}\n"
            for path in files
        )

        (self.directory / "SHA256SUMS").write_text(
            manifest
        )


def events_of(transaction, event_type):
    return [
        event
        for event in transaction.get("events", [])
        if event["type"] == event_type
    ]


def attributes(event):
    result = {}

    for attribute in event["attributes"]:
        key = attribute["key"]

        require(
            key not in result,
            f"Duplicate event attribute: {key}",
        )

        result[key] = attribute["value"]

    return result


def verify(reader, transaction_hash, account):
    require(
        reader.evm("chain-id", "eth_chainId", [])
        == CHAIN_ID,
        "Unexpected network",
    )

    receipt = reader.evm(
        "receipt",
        "eth_getTransactionReceipt",
        [transaction_hash],
    )

    require(
        receipt["transactionHash"].lower()
        == transaction_hash,
        "Receipt hash mismatch",
    )

    require(
        receipt["status"] == "0x1",
        "Expected successful EVM execution",
    )

    transaction = reader.evm(
        "transaction",
        "eth_getTransactionByHash",
        [transaction_hash],
    )

    require(
        transaction["hash"].lower() == transaction_hash
        and transaction["from"].lower()
        == receipt["from"].lower()
        and transaction["blockHash"].lower()
        == receipt["blockHash"].lower()
        and transaction["blockNumber"]
        == receipt["blockNumber"],
        "Transaction and receipt disagree",
    )

    height = int(receipt["blockNumber"], 16)

    header = reader.evm(
        "execution-header",
        "eth_getBlockByNumber",
        [receipt["blockNumber"], False],
    )

    require(
        header["hash"].lower()
        == receipt["blockHash"].lower()
        and int(header["number"], 16) == height,
        "Receipt block mismatch",
    )

    native_transactions = reader.block_results(
        "execution-block",
        height,
    )

    matches = []

    for native_tx in native_transactions:
        evm_events = events_of(
            native_tx,
            "ethereum_tx",
        )

        if any(
            attributes(event)
            .get("ethereumTxHash", "")
            .lower() == transaction_hash
            for event in evm_events
        ):
            matches.append(native_tx)

    require(
        len(matches) == 1,
        "Expected one native transaction carrier",
    )

    native_tx = matches[0]

    require(
        int(native_tx["code"]) == 0,
        "Native carrier failed",
    )

    window_events = [
        attributes(event)
        for event in events_of(
            native_tx,
            "pqc_evm_window_used",
        )
    ]

    matching_windows = [
        event for event in window_events
        if event.get("address") == account
        and event.get("evm_address", "").lower()
        == receipt["from"].lower()
    ]

    require(
        len(matching_windows) == 1,
        "Expected one matching admission event",
    )

    used = matching_windows[0]

    require(
        used["source"] == "ante",
        "Unexpected admission source",
    )

    opening_height = int(used["window_open_height"])

    require(
        0 < opening_height <= height,
        "Invalid opening height",
    )

    opening_transactions = reader.block_results(
        "opening-block",
        opening_height,
    )

    openings = []

    for opening_tx in opening_transactions:
        for event in events_of(
            opening_tx,
            "pqc_evm_window_opened",
        ):
            data = attributes(event)

            if data.get("address") == account:
                openings.append((opening_tx, data))

    require(
        len(openings) == 1,
        "Expected one matching window opening",
    )

    opening_tx, opened = openings[0]

    require(
        int(opening_tx["code"]) == 0,
        "Window opening failed",
    )

    require(
        int(opened["max_txs"]) == 1
        and int(used["used_txs"]) == 1,
        "Not a consumed single-transaction window",
    )

    require(
        int(opened["expiry_height"]) > height,
        "Execution outside observed window interval",
    )

    maximum = int(opened["max_value"])
    consumed = int(used["used_value"])
    charged = int(used["tx_value"])

    require(
        0 <= charged == consumed <= maximum,
        "Inconsistent window accounting",
    )

    gas_used = int(receipt["gasUsed"], 16)
    gas_limit = int(transaction["gas"], 16)

    require(
        0 < gas_used <= gas_limit,
        "Invalid gas accounting",
    )

    price = int(receipt["effectiveGasPrice"], 16)

    current_window = reader.request(
        "current-window",
        f"{REST}/qorechain/pqc/v1/evm_window/{account}",
    )

    final_header = reader.evm(
        "final-header",
        "eth_getBlockByNumber",
        [receipt["blockNumber"], False],
    )

    require(
        final_header["hash"] == header["hash"],
        "Historical block changed",
    )

    return {
        "result": "PASS",
        "network": "qorechain-diana",
        "observedAt": datetime.now(
            timezone.utc
        ).isoformat(),
        "transactionHash": transaction_hash,
        "sender": receipt["from"],
        "contractAddress": receipt.get(
            "contractAddress"
        ),
        "executionHeight": height,
        "executionBlockHash": receipt["blockHash"],
        "openingHeight": opening_height,
        "expiryHeight": int(opened["expiry_height"]),
        "windowDurationBlocks": (
            int(opened["expiry_height"])
            - opening_height
        ),
        "windowMaxTransactions": 1,
        "windowUsedTransactions": 1,
        "windowMaximumUqor": str(maximum),
        "windowConsumedUqor": str(consumed),
        "windowChargeUqor": str(charged),
        "openingGasUsed": str(
            opening_tx["gas_used"]
        ),
        "gasLimit": gas_limit,
        "gasUsed": gas_used,
        "effectiveGasPriceWei": str(price),
        "receiptFeeWei": str(gas_used * price),
        "nativeTransactionValueWei": str(
            int(transaction["value"], 16)
        ),
        "currentWindowObservation": current_window,
        "transactionsBroadcast": 0,
    }


def main():
    parser = argparse.ArgumentParser(
        description=__doc__
    )

    parser.add_argument("transaction")
    parser.add_argument("native_account")

    args = parser.parse_args()

    transaction = args.transaction.lower()

    require(
        re.fullmatch(r"0x[0-9a-f]{64}", transaction),
        "Invalid EVM transaction hash",
    )

    require(
        re.fullmatch(
            r"qor1[023456789acdefghjklmnpqrstuvwxyz]{38}",
            args.native_account,
        ),
        "Invalid native account format",
    )

    directory = Path(tempfile.mkdtemp(
        prefix="vigiver-window-verification-"
    ))

    print(f"Evidence: {directory}", flush=True)

    reader = EvidenceReader(directory)

    try:
        summary = verify(
            reader,
            transaction,
            args.native_account,
        )

        report = json.dumps(summary, indent=2)

        (directory / "summary.json").write_text(
            report + "\n"
        )

        print(report)

    finally:
        reader.seal()


if __name__ == "__main__":
    main()
