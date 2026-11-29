# Diana Authorization v1 Evidence

Historical records for the reference workflow validated on 2026-11-29.

| File | Contents |
|---|---|
| vigiver-ownership-migration.json | Real INVALIDATE simulation and confirmed migration |
| protected-execution.json | Proposal, canonical message, consumed signature, calldata, receipt and postconditions |
| protected-execution-window.json | Successful native admission reconciliation |

The initial expired readiness signature is not present in this directory; its console observations are described in [Protected Execution Validation](../../PROTECTED_EXECUTION_VALIDATION.md). Migration admission was separately reconciled and can be reproduced without a new transaction.

## Verification

```bash
make -C contracts evidence-check
make -C contracts evidence-live
make -C contracts context
make -C contracts context-live
```

Run these commands from the repository root. No wallet access or state changes are needed. Do not rerun the completed migration or execution for historical evidence.

## Browser tooling

`make browser-check` compiles the entrypoints. `make browser-readiness` signs an expired research message. `make browser-migration` and `make browser-execute` are explicit, state-specific testnet workflows. The migration simulation authorization lasts 180 consensus seconds and must expire before migration. The execution authorization lasts 600 consensus seconds to allow account switching and approval. These intervals are not processing delays.

Use Copy evidence JSON and paste into a persistent file with Neovim. Generated builds may be temporary; the browser source and evidence are persistent. Never preserve wallet secrets or still-executable signatures. The recorded signature is consumed in the observed chain and is already public in transaction calldata.

Historical RPC state may be unavailable or differ from latest state. A simulated rejection is not a mined revert.
