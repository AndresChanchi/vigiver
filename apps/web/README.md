# Vigiver web application

[Open the published demo](https://gateway.irys.xyz/GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD/) · [Release inventory](../../deployments/irys/testnet-v1.json) · [Verification workflow](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml)

The public MVP is a static React application in `product/`. It has no project-operated backend. It reads public RPC endpoints and static evidence, communicates with the user's wallet for explicitly approved actions, and optionally uses a user-selected model. EN/ES and light/dark preferences remain local.

## Workflows

| View | Purpose |
|---|---|
| Overview | Explain conventional signature risk and the authorization migration with animated mathematical models. |
| Migration | Observe a Diana account and its own workspace; create it, activate protection, simulate a protected parameter change or release, explicitly authorize, and reconcile the mined result. |
| Investigate | Choose a curated contract, historical or supported fresh evidence, and a deterministic or connected-model review. Read results and optionally ask an external AI or export public evidence. |
| Why Vigiver | Show the wider research direction beyond the initial testnets. |
| ID (dialog) | Check the registered Concordium identity and exact public card; optionally verify a supplied signed review and its matching evidence. |

Investigation works without a wallet. USDC, WETH and Uniswap V3 Factory on Arbitrum Sepolia support saved/fresh reviews; the Diana reference is historical. Arbitrary user-entered addresses are a roadmap item for the browser. Groq BYOK and Ollama are optional; an external chat can interpret a deterministic result without an API key. ChatGPT/Claude may receive compact public prompts through a URL; Gemini and oversized prompts use copy/open. Review public data before sharing. No model receives signing authority.

Migration requires QoreX, Diana chain 9800, a funded coin-60 `ethsecp256k1` account and an eligible registered ML-DSA-87 key. Read-only steps may use RPC without signing; actual writes require the wallet and native admission. The hub checks operation-specific PQ authorization. MetaMask alone cannot supply the QoreX PQ signature/native admission. A workspace is not a wallet-wide key or asset migration. Release requires the admitted key; lost-key recovery is not implemented.

## Pinned toolchain

| Component | Version |
|---|---|
| Bun | 1.4.5 |
| React / React DOM | 19.3.1 |
| TypeScript | 7.0.2 |
| Vite | 8.4.0 |
| Concordium Web SDK | 11.1.1 |
| React types / React DOM types | 19.3.3 / 19.3.0 |
| Build target | ES2022; relative base `./` |
| Foundry Cast (ABI cross-check test) | 1.10.0 |

`bun.lock` pins dependencies. The reviewed `uuid` 11.1.1 override is outside the SDK's declared range. Use frozen installs and disabled lifecycle scripts. Node 26.14.0 is required for the separate administrator/publisher operators, not the Bun web build.

## Build and test locally

From the repository root with the pinned tools installed:

```bash
BUILD_DIR="$(mktemp -d)"
(
    set -e
    cd apps/web
    bun install --frozen-lockfile --ignore-scripts
    bun run typecheck
    bun test product/tests/
    bun run audit
    bun run build --outDir "$BUILD_DIR"
)
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$BUILD_DIR"
```

Open http://127.0.0.1:8000. Use a new build directory every time: Vite is configured not to wipe the output folder. Browser crypto requires a secure context (HTTPS or loopback). The lazy Concordium schema chunk can exceed Vite's 500 kB warning; the warning is not suppressed. The public release contains 12 files (2,122,169 bytes).

The old dependency-free `app.ts`, `index.html`, `style.css` and `build.sh` remain as a historical read-only review preview, **not** the release build. `bun run build` produces the public React product.

## Publish and verify

Use the [Irys release operator](../../tools/irys-publisher/README.md). It builds committed sources, records file hashes, estimates costs, separates funding from upload, signs data items and verifies every published path and MIME type. Never put publishing keys into the frontend. The released manifest is immutable; use a new release record for a changed build.

See [product implementation](product/README.md), [design and acceptance](product/DESIGN.md), and [CI](../../docs/VERIFICATION.md). Browser-origin CORS, QoreX behavior, optional inference quota and live network availability are separate from offline unit tests.
