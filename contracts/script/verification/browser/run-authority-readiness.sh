#!/usr/bin/env bash
# SPDX-License-Identifier: MIT OR Apache-2.0

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"

cd "$ROOT"

for tool in bun cast python3 sha256sum curl; do
    command -v "$tool" >/dev/null || {
        echo "[STOP] Missing tool: $tool" >&2
        exit 1
    }
done

SOURCE="$ROOT/contracts/script/verification/browser"

case "${1:-}" in
    "")
        MODE="readiness"
        ENTRY="authority-readiness.ts"
        ;;
    --migration)
        MODE="migration"
        ENTRY="ownership-migration.ts"
        ;;
    --execute)
        MODE="execution"
        ENTRY="ownership-migration.ts"
        ;;
    *)
        echo "Usage: $0 [--migration|--execute]" >&2
        exit 1
        ;;
esac

test "$#" -le 1

export MODE
export ROOT
export WORK="$(mktemp -d /tmp/vigiver-authority-readiness.XXXXXX)"

trap 'rm -rf -- "$WORK"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

python3 - <<'PY'
import json
import os
import subprocess
from pathlib import Path

root = Path(os.environ["ROOT"])
work = Path(os.environ["WORK"])

manifest = json.loads(
    (
        root
        / "contracts/deployments/diana/authorization-v1.json"
    ).read_text()
)

assert manifest["network"]["evmChainId"] == 9800
assert manifest["network"]["nativeChainId"] == "qorechain-diana"

target = manifest["contracts"]["controlledAdministrativeTarget"]
controller = manifest["contracts"]["protectedAuthorizationController"]

def cast(*args):
    return subprocess.check_output(
        ["cast", *args],
        text=True
    ).strip()

def address_word(address):
    return "0x" + address[2:].lower().zfill(64)

def uint_word(value):
    return "0x" + format(int(value), "064x")

state = controller["initialState"]
configuration = controller["configuration"]

expected_state = cast(
    "keccak",
    cast(
        "abi-encode",
        "state(address,bytes32,address,uint256)",
        target["address"],
        target["runtimeKeccak256"],
        controller["address"],
        "10",
    ),
)

checks = {
    "i_authority()":
        address_word(configuration["authority"]),
    "i_target()":
        address_word(target["address"]),
    "i_targetCodeHash()":
        target["runtimeKeccak256"],
    "s_admittedKeyHash()":
        state["admittedKeySha256"],
    "s_policyEpoch()":
        uint_word(1),
    "s_nextNonce()":
        uint_word(0),
    "s_revoked()":
        uint_word(0),
    "controlState()":
        state["controlState"],
}

calls = [
    {
        "name": name,
        "data": cast("sig", name),
        "expected": expected.lower()
    }
    for name, expected in checks.items()
]

calls.append({
    "name": "s_previouslyAdmittedKeys(bytes32)",
    "data": cast(
        "calldata",
        "s_previouslyAdmittedKeys(bytes32)",
        state["admittedKeySha256"]
    ),
    "expected": uint_word(1)
})

plan = {
    "expectedState": expected_state,
    "statusSelector": cast("sig", "pqcKeyStatus(address)"),
    "verifySelector": cast("sig", "pqcVerify(bytes,bytes,bytes)"),
    "ownerSelector": cast("sig", "owner()"),
    "parameterSelector": cast("sig", "parameter()"),
    "controllerChecks": calls
}

if os.environ["MODE"] in ("migration", "execution"):
    rpc_url = "https://evm-testnet.qore.host"

    def rpc(method, params):
        raw = subprocess.check_output(
            [
                "curl",
                "--fail-with-body",
                "--silent",
                "--show-error",
                "--connect-timeout", "10",
                "--max-time", "30",
                "-H", "Content-Type: application/json",
                "--data-binary", json.dumps({
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": method,
                    "params": params
                }),
                rpc_url
            ],
            text=True
        )

        result = json.loads(raw)

        assert result.get("jsonrpc") == "2.0"
        assert result.get("id") == 1
        assert result.get("error") is None
        assert result.get("result") is not None

        return result["result"]

    assert rpc("eth_chainId", []) == "0x2648"

    runtimes = {}

    for name, contract in [
        ("target", target),
        ("controller", controller)
    ]:
        height = hex(int(contract["blockNumber"]))

        block = rpc(
            "eth_getBlockByNumber",
            [height, False]
        )

        assert block["number"] == height
        assert block["hash"] == contract["blockHash"]

        code = rpc(
            "eth_getCode",
            [contract["address"], height]
        )

        assert code != "0x"

        assert cast(
            "keccak", code
        ) == contract["runtimeKeccak256"]

        runtimes[name] = code

    execute = (
        "execute((uint256,address,address,address,address,"
        "uint8,uint256,uint256,bytes32,bytes32,uint256,"
        "uint256,uint64,uint64,bytes32),bytes)"
    )

    fixture = [
        "9800",
        controller["address"],
        configuration["authority"],
        target["initialState"]["owner"],
        controller["address"],
        "2",
        "0",
        "0",
        state["controlState"],
        state["admittedKeySha256"],
        "1",
        "0",
        "1",
        "2",
        state["admittedKeySha256"]
    ]

    plan.update({
        "runtimes": runtimes,
        "executeSelector": cast("sig", execute),
        "abiFixture": cast(
            "calldata",
            execute,
            "(" + ",".join(fixture) + ")",
            "0x010203"
        ),
        "invalidSignatureSelector":
            cast("sig", "InvalidSignature()"),
        "targetStateSelector":
            cast("sig", "targetState()"),
        "transferCalldata": cast(
            "calldata",
            "transferOwnership(address)",
            controller["address"]
        ),
        "ownershipTopic": cast(
            "keccak",
            "OwnershipTransferred(address,address)"
        ),
        "executorKeyHash": (
            "0x2047dcb07dfd9548ee7ac44d6a221c029"
            "2fd2d1b635a01a781771f300e7341e0"
        )
    })

    print("[PASS] Historical runtimes match manifest commitments")

plan["mode"] = os.environ["MODE"]

if plan["mode"] == "execution":
    next_target_state = cast(
        "keccak",
        cast(
            "abi-encode",
            "state(address,bytes32,address,uint256)",
            target["address"],
            target["runtimeKeccak256"],
            controller["address"],
            "11"
        )
    )

    next_control_state = cast(
        "keccak",
        cast(
            "abi-encode",
            "state(address,bytes32,uint256,uint256,bool)",
            configuration["authority"],
            state["admittedKeySha256"],
            "1",
            "1",
            "false"
        )
    )

    plan.update({
        "nextTargetState": next_target_state,
        "nextControlState": next_control_state,

        "directParameterCalldata": cast(
            "calldata",
            "setParameter(uint256)",
            "11"
        ),

        "unauthorizedOwnerSelector":
            cast("sig", "UnauthorizedOwner()"),

        "invalidNonceSelector":
            cast("sig", "InvalidNonce()"),

        "authorizationExecutedTopic": cast(
            "keccak",
            "AuthorizationExecuted(bytes32,address,address,"
            "uint8,address,uint256,uint256,bytes32)"
        ),

        "parameterChangedTopic": cast(
            "keccak",
            "ParameterChanged(bytes32,uint256,uint256)"
        ),

        "parameterUpdatedTopic": cast(
            "keccak",
            "ParameterUpdated(uint256,uint256)"
        )
    })

    print("[PASS] Protected execution commitments generated")

(work / "plan.json").write_text(
    json.dumps(plan, indent=2) + "\n"
)

print("[PASS] Readiness plan generated")
PY

bun build \
    "$SOURCE/$ENTRY" \
    --target browser \
    --format iife \
    --outfile "$WORK/probe.js"

cat > "$WORK/index.html" <<'HTML'
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Vigiver — Authority Readiness</title>
    <style>
        :root { color-scheme: light dark; }
        body {
            font-family: system-ui, sans-serif;
            max-width: 1000px;
            margin: 40px auto;
            padding: 0 20px;
        }
        button {
            padding: 12px 18px;
            margin: 8px 8px 8px 0;
            cursor: pointer;
        }
        pre {
            border: 1px solid #777;
            padding: 20px;
            border-radius: 8px;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            line-height: 1.6;
        }
    </style>
</head>
<body>
    <h1>Vigiver — Authority Readiness</h1>
    <p>QoreChain Diana testnet · Coin-118 authority</p>
    <p>
        Expired message signing only.
        No transactions or ownership changes.
    </p>

    <button id="run">Run authority readiness</button>
    <button id="save" disabled>Copy evidence JSON</button>

    <pre id="output"></pre>

    <script src="./probe.js" defer></script>
</body>
</html>
HTML

cd "$WORK"

sha256sum index.html probe.js plan.json > SHA256SUMS

sha256sum --check SHA256SUMS

echo
echo "[PASS] Temporary environment generated"
echo "Directory: $WORK"
echo "Open: http://127.0.0.1:8765/"
echo "Press Ctrl+C to stop and remove generated files."
echo

python3 -u - <<'PY'
from http.server import (
    SimpleHTTPRequestHandler,
    ThreadingHTTPServer
)

class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header(
            "Cache-Control",
            "no-store, max-age=0"
        )
        super().end_headers()

with ThreadingHTTPServer(
    ("127.0.0.1", 8765),
    NoCacheHandler
) as server:
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
