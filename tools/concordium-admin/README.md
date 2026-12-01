# Concordium testnet administration

Administrator-only tooling. Never bundle this directory into the web app.
This release targets native CIS-8004 #1599 (12802,0) and the immutable
Agent Card revision b0e492976c52825ca7e60f2502416cff0c3ac08b. It uses the
pinned official @concordium/web-sdk 11.1.1 API, Bun for dependency resolution,
Node.js for the documented Node gRPC transport, Python 3 and GnuPG. Commit
bun.lock after reviewing it; restore with `bun install --frozen-lockfile
--ignore-scripts`. Review dependency audit results before unlocking any key.

## Reproducible toolchain

Node.js 26.14.0 (Mise), Bun 1.4.5, Python 3 and GnuPG. Run commands
from the repository root using `mise exec node@26.14.0 --`. The scoped
`mise.toml` records the Node version; no global Node shim is required.
The SDK remains pinned at 11.1.1. The uuid 11.1.1 override is outside the
SDK declared range; review the lockfile and validate SDK operations.
Lifecycle scripts stay disabled. Audit results are point-in-time only.

```bash
(cd tools/concordium-admin && bun install --frozen-lockfile --ignore-scripts && bun audit)
mise exec node@26.14.0 -- node --test tools/concordium-admin/admin.test.mjs
mise exec node@26.14.0 -- python3 tools/concordium-admin/admin.py --self-test
mise exec node@26.14.0 -- python3 tools/concordium-admin/admin.py --check
```

If system DNS fails, explicitly select a recently resolved IPv4 for the
same official hostname with `VIGIVER_CONCORDIUM_RPC_IP`. TLS certificate
validation and hostname/authority remain enabled. No automatic endpoint
switching. Never commit a transient IP or a secret. Each read phase has a
120-second budget, 15-second per-RPC timeout and at most two retries for
transient RPC errors; no transport retry or application resend of writes.
The direct `agentOf` check retrieves the versioned embedded schema at the
same finalized block and checks its recorded SHA-256 before invoking the
SDK 11.1.1 `deserializeReceiveReturnValue` API. It validates the decoded
native active record against the expected identity, URI, metadata hash and
wallet, rejects revocation/external references and requires empty on-chain
metadata. The narrow raw-length guard rejects trailing bytes for that profile.
`fixtures/agent-view-1599.json` preserves the developer's observed 125-byte
return value and decoded JSON. Each live preflight replays that fixture
through the actual SDK using the verified schema; offline tests validate
semantic checks and fixture integrity, not SDK schema deserialization.
Unexpected schema or record stops the operation. All state-dependent
registry reads and simulation share a finalized anchor; the latest nonce
must agree with the finalized account nonce. This is not an atomic CAS.

After an accepted preflight, import the key interactively and review the
exact transaction before explicitly typing `ANCHOR 1599`. Use the same
Mise invocation for `--import-key`, `--anchor`, `--status`, `--verify-direct`
and `--verify`. Use the explicit IPv4 only if needed and confirmed. Reconcile
finalized successful receipt plus direct registry state and public card;
a successful read alone does not prove the specific transaction succeeded.

Use `--import-export /path/to/existing/wallet.export` instead of `--import-key`
only if you already have a supported plaintext account export. The raw key
path accepts a 32-byte hex account signing key for a single-key account, not a
seed phrase. Import encrypts with GnuPG AES256 outside the repository; it does
not prove ownership until the signing path verifies a local message against
finalized account credentials. Preserve the original backup securely. Do not
put passwords or secrets in environment variables, shell history, repo, UI,
or messages. GnuPG prompts locally. Memory, local host security, pinentry,
and package integrity remain trust assumptions. This is not a hardware wallet.

The plan rechecks exact public card bytes and the current registry state via
hosted MCP; those are service observations, not independently verified state
proofs. The direct TLS node preflight verifies full genesis hash, module,
agent record, owner-invoked simulation and account nonce. No private key is needed for
`--check`. `--anchor` is a separate explicit confirmation and rechecks
simulation and finalized account credentials after keystore unlock. It sends
only the pinned setAgentURI update, 0 CCD, max contract execution energy
30000 NRG (fees and transaction base energy still apply). No automatic retries
of writes. A concurrent administrator update is not an atomic compare-and-swap.

The precomputed transaction hash is recorded before transmission at
`~/.local/state/vigiver/concordium/anchor-1599.json`. An existing journal
blocks another submission. `--status` queries the exact hash without signing;
`--verify` checks the registry URI and hash and public card separately.
Neither a submitted hash nor a successful simulation proves finalization.
Reconcile ambiguous submission or rejection manually; do not remove a journal
just to repeat the call. No automatic git commit, push, signing during install,
server or browser dependency. The signing and finalization path requires live acceptance on the target host.

SDK: https://docs.concordium.com/concordium-node-sdk-js/11.1.1/pages/transactions.html
