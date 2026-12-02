# Architecture — published MVP

Vigiver separates investigation, interpretation, attribution, user authorization, enforcement and outcome verification. The implementation is client-side, with portable deterministic core modules and network-specific adapters. The future architecture is not a claim of implemented capabilities.

```text
                            Static React UI (Irys)
                          /          |             \
                 Investigation    Identity       Migration
                       |             |                |
                Portable evidence    |          QoreX wallet
                + bounded planner    |                |
                  /          \       |         Native admission
           Saved data    RPC reads   |                |
                          Arbitrum   |          Diana sandbox hub
                                     |                |
                              Concordium         User's target
                              CIS-8004 #1599          |
                                              Receipt / state / evidence
```

## Components

| Responsibility | Implementation |
|---|---|
| Evidence collection and reconstruction | `core/investigation/`; pinned heights, bounded read-only RPC, deterministic commitments and conservative control signals. |
| Bounded agent | `core/agent/`; reference planner, optional connected models, typed review paths and external context. |
| Identity / endorsement | `core/agent/concordium/`; pinned current registry/card, optional native owner signature verification. |
| Exact authorization | `core/authorization/authorization-v1.ts` and Solidity `AuthorizationMessage`; chain, controller, target, authority/executor, operation, value, expected state, key, epoch, nonce, time and evidence commitment. |
| Enforcement | `contracts/src/cryptography/`, `contracts/src/sandbox/`; registered native ML-DSA-87 key, exact operation, replay and state checks, no deployer ACL. |
| User-facing state | `apps/web/product/`; guided views, explicit approvals, read-only refresh, transaction journal, receipt/postcondition verification. |
| Publication | `tools/irys-publisher/`; immutable manifest, independent payment and signed upload, byte-level gateway verification. |

## Trust and execution

The investigation reader does not get a transaction sender. The planner selects bounded review tools, not executable authority. External chat output is advisory. The current Concordium identity identifies a registered operator; a native signature may attribute an exact validated review but is not evidence of model authorship or authorization to act on Diana. No common cross-chain signing key or bridge is assumed.

The public sandbox is distinct from the historical Authorization v1 controller and the separately deployed Foundry reference. Any eligible testnet user creates an isolated target, then explicitly migrates its ownership to the hub. Supported protected changes require an admitted PQ key and typed authorization. A PQ-authorized release returns ownership to the original user; reactivation advances the policy epoch without resetting the nonce. No permission to call arbitrary external contracts; no recovery without the admitted key.

QoreChain native admission constrains the outer transaction separately from application authorization. See [public sandbox specification](../contracts/specifications/PUBLIC_SANDBOX.md) and [authorization](../contracts/specifications/AUTHORIZATION.md). Receipts, events, runtime commitments and repeated RPC reads are observable evidence, not independently authenticated consensus. Hash commitments do not establish the truth of data.

## Evolution

Independent immutable releases preserve previous evidence; the proposed version registry, successor migration, arbitrary-contract mitigation, persistent monitoring, wider chain support and research into legacy/Web2 cryptography remain future work. See [ADR 0001](adr/0001-immutable-contract-registry.md) and [Roadmap](ROADMAP.md).

The [earlier architecture design](https://github.com/AndresChanchi/vigiver/blob/9923afc/docs/ARCHITECTURE.md) is preserved in Git history; its intended components are not all deployed.
