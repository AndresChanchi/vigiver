# Irys Devnet publication

Release operator, not a browser dependency. Publishes only the committed Vite
product to Irys Devnet; pays with Arbitrum Sepolia ETH (421614). Devnet retention
is not guaranteed. No private keys, passwords, build output or local journals
belong in Git. Python 3.10+, curl, Foundry, Bun 1.4.5, mise and native Node.js 26.14.0 are required.

The funding path signs with `cast mktx`, persists the transaction hash before
broadcasting once, then verifies the mined transfer and registers the hash via
`POST /account/balance/arbitrum` (Irys SDK funding implementation). Never repeat
funding if a journal exists; reconcile the recorded hash. This is a deposit, not
an L2/L3 bridge. The recipient is pinned to the observed `/info` response.

`upload.mjs` uses the official version-pinned modular SDK with a signing-only Ethers 6 adapter (`signer.mjs`). The SDK gets a public key and EIP-191 signing function, not the private key. EVM transaction creation and sending through this adapter are disabled. The offline SDK compatibility test signs and verifies a data item without uploading. It reads the encrypted
Foundry keystore, receives the password on stdin from Python's hidden prompt,
and keeps decrypted key material only in the publisher process's memory. The
script never prints it. Use a dedicated testnet account. The SDK may internally
retry data upload; do not rerun an ambiguous publication automatically.

## Run from repository root

```bash
mise install node@26.14.0
(cd tools/irys-publisher && bun install --ignore-scripts && bun install --frozen-lockfile --ignore-scripts && bun audit --audit-level=moderate && python3 -m unittest -v && mise exec node@26.14.0 -- node --test test_item_id.mjs test_signer.mjs)
export IRYS_ADDRESS="$(cast wallet address --account vigiver-irys)"
export IRYS_BUILD_DIR="$HOME/vigiver-tools/irys-release-$(date +%s)"
python3 tools/irys-publisher/publisher.py build "$IRYS_BUILD_DIR"
python3 tools/irys-publisher/publisher.py prepare "$IRYS_BUILD_DIR"
# After reviewing the plan, explicitly choose a spending cap in wei.
python3 tools/irys-publisher/publisher.py fund "$IRYS_BUILD_DIR" --max-wei 500000000000000
python3 tools/irys-publisher/publisher.py reconcile
python3 tools/irys-publisher/publisher.py upload "$IRYS_BUILD_DIR" --max-wei 500000000000000
python3 tools/irys-publisher/publisher.py verify "$IRYS_BUILD_DIR"
```

The cap covers the deposit plus maximum specified gas for `fund`, and the
estimated reserved storage cost for `upload` (not a protocol-level spend limit
on the preloaded credit). `prepare` checks balances, live node receiver and
network. Per-item prices include conservative 2048-byte overhead and a 25%
reserve; final actual charges may differ. If funds already suffice, skip
funding/reconciliation. An upload may take time to propagate; rerun only
`verify` while waiting. Verification checks all file hashes and MIME types at
both manifest paths and the index URL. Browser acceptance (including QoreX on
the new origin and RPC CORS) remains manual. The generated `.release.json` is
public evidence; copy it into `deployments/irys/testnet-v1.json` only after PASS.

References: [Irys SDK](https://github.com/Irys-xyz/js-sdk), [funding source](https://github.com/Irys-xyz/js-sdk/blob/master/packages/upload-core/src/fund.ts), [manifest source](https://github.com/Irys-xyz/js-sdk/blob/master/packages/upload-node/src/upload.ts), [Arbitrum chain information](https://docs.arbitrum.io/chain-info).

## Transport and dependency policy

The HTTP operator uses curl (as in the successful manual checks), reports the exact endpoint and RPC method on failure, and never retries a broadcast. The funding gas-price quote has 2x headroom, inside the explicit cap, because Sovereign Account documented base-fee races. No silent fallback to mainnet.

`csv-parse` and `ws` are pinned to 7.0.2 and 8.23.0 respectively for the advisories observed on 2 December 2026. The SDK still includes legacy `elliptic` (GHSA-848j-6mx2-7j84, no published fix verified); this remains visible in the full audit. The signing adapter uses Ethers 6 rather than the SDK's legacy Ethereum signer. This reduces exposure but is not a claim that the dependency tree is vulnerability-free. Stop on any moderate or higher advisory, unexpected low advisory, failed test, or unexpected signer. Use only a dedicated testnet key.

The release follows the immutable folder-manifest approach documented in [Sovereign Account](https://github.com/AndresChanchi/sovereign-account/blob/main/site/scripts/deploy.ts), retaining an individual data-item journal and recording each signed ID before upload. No mutable pointer is created.

## Data-item IDs and storage preflight

The locked `@irys/bundles@0.0.3` uses Base58(SHA-256(rawSignature)), not
43-character Base64URL IDs. See [the matching SDK source](https://github.com/Irys-xyz/bundles/blob/287a1db8c21b669c1f23d112da0d60ce2c6de0ea/src/DataItem.ts). The publisher binds each ID to its signature hash and independently runs SDK signature verification before any transmission. Verification accepts only Base58 encodings of exactly 32 bytes. The manifest budget uses 44-character placeholder IDs. The 25% reserve is a funding target, not an additional mandatory deposit; existing credit must cover the conservative quote and the signed-item quote before transmission, and both checks respect the approved cap.

A successful funding journal is retained. Do not fund again to fix local
signing. No upload journal is created until the whole batch has been signed
and checked. A failure after journal creation requires reconciliation, not a
blind retry. The SDK integration test uses an ephemeral wallet and sends no
transactions or uploads.

## Native Node runtime

Bun remains the package manager. The Irys publisher uses native Node.js 26.14.0
(through `mise exec` only, without changing global tool settings). A shell alias,
shim or Bun's Node compatibility REPL is not equivalent to `node --test`. The
operator resolves and validates the actual Node executable, runs the offline
SDK tests with it before requesting a real password, and uses that exact
executable for publication. The JavaScript entry point also rejects the wrong
runtime. If the offline gate fails, do not fund again or publish. The tests
cover Base58 data-item and manifest identifiers and signatures with an ephemeral
account; no upload or funding is performed.

## Published testnet release — 2026-12-02

- [Open Vigiver](https://gateway.irys.xyz/GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD/) (use the canonical gateway and trailing slash, not the transient CDN origin).
- [Verified public inventory](../../deployments/irys/testnet-v1.json), source `9d218c1fd7c1c8b9b0d7e4eefd003587f18b5ab5`, 12 files and 2,122,169 bytes.
- [Funding transaction](https://sepolia.arbiscan.io/tx/0x0637f0d16762a0bcda996c5bedf8b498775f0e658351e03bbfab25bd111d6f10) was credited. The release used 13 locally validated data items including the manifest.
- Offline gate: 15 Python tests and 3 native Node tests passed in the developer environment. The gateway verified every file and index URL. The developer reported the page working. The original `browserAcceptance: false` field is retained; it is not an exhaustive browser test report.

Do not repeat funding or upload for this recorded release. A fresh build can be compared without keys or network writes using `python3 tools/irys-publisher/check_release.py BUILD_DIR`. CI runs the offline gates and exact build comparison; it never publishes. For changed product bytes create a new immutable release and a new manifest. Devnet is not guaranteed permanent storage.
