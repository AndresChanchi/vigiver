# Current State — Authorization v1 checkpoint

**Observed:** 2026-11-29. **Integration baseline:** `29b4690d897068fcb44ebd1f5c01077e484a5e89`.

This is a historical checkpoint, not a claim about the latest blockchain state. Git HEAD and live observations are reported by the context commands.

## Product objective

Vigiver is an open-source blockchain security and resilience agent intended to connect investigation, evidence-backed mitigation, explicit authorization and verified outcomes. The long-term objective is cryptographic agility and accessible security, not dependence on a single algorithm or wallet.

## Verified reference milestone

| Property | Value |
|---|---|
| Transaction | `0x59f96f636c6f694d2634e28e4d8d1b91c3b2f1ae124856691ea9f5859c7f35ec` |
| Block | `10990470` |
| Block hash | `0xc96c3b1bc46f76b074493317849aa862c95b5073965470731f32e1ede1f5130b` |
| Authorization ID | `0xc270e1e7fa4951490788aa9b8c642e31c350538031a8d7a60556fd31624d6db7` |
| Controller | `0x6ea3e831c40f941691765e9e34c6e80f0bc948e3` |
| Target | `0x37cc067155d284bcd7f1829d5a021ba8ca2aa914` |
| Authority | `0x85e809834337ef3557015b120ed11ea17692d509` |
| Executor | `0x09e5bbaa835e19646957f4d08abe73ea7f5ba26a` |
| Admitted key SHA-256 | `0xdfecffdb0c513bd78aff15cf20ac954b23216b4001be38aaa634f1b7f0127b0b` |
| Target state | `0x3c1e60bb559d93146cc8feef75cac4b3ceb13600c6a7465215ff142bf7b6eaf4` |
| Control state | `0x85e5fd52196c516bb90444a7137c3c306bef1bde7169f84807dcaedc5c202e22` |
| Gas estimate | `440665` |
| Gas limit | `560000` |
| Gas used | `418575` |
| Gas price (wei) | `112500000000` |
| Fee (wei) | `47089687500000000` |
| Fee (QOR) | `0.0470896875` |

Network: Diana testnet (9800). Parameter 11, nonce 1, epoch 1, revoked false, owner controller. Native admission reconciled. See [Protected Execution Validation](../contracts/evidence/PROTECTED_EXECUTION_VALIDATION.md) for the evidence and assumptions.

## Implemented source map

| Responsibility | Path |
|---|---|
| Canonical authorization | core/authorization/authorization-v1.ts |
| Solidity framing | contracts/src/authorization/AuthorizationMessage.sol |
| Native verification | contracts/src/cryptography/qorechain/QorePqcVerifier.sol |
| Registered-key policy | contracts/src/cryptography/qorechain/QorePqcKeyRegistry.sol |
| Protected controller | contracts/src/authorization/ProtectedAuthorizationController.sol |
| Reference target | contracts/src/authorization/ControlledAdministrativeTarget.sol |
| Developer browser tools | contracts/script/verification/browser/ |
| Native admission verifier | contracts/script/verification/verify-diana-automatic-window.py |
| Historical context verifier | contracts/script/verification/report-authorization-v1.py |
| Deployment-time manifest | contracts/deployments/diana/authorization-v1.json |
| Persistent evidence | contracts/evidence/diana/authorization-v1/ |

The manifest describes initial state, not post-execution or latest state. The product agent, frontend, Concordium integration and registry are not delivered by this checkpoint.

## Investigation continuation

Historical Diana collection and exact reproduction passed for seven observations at four anchors in `core/investigation/evidence/diana/authorization-v1-observations.json`. The read-only portable collector and bounded HTTP reader are implemented. Observation integrity, reviewed reference-runtime authority rules and historical mitigation findings are implemented in `core/investigation/evm/`, `core/investigation/assessment/` and `core/investigation/integration/`. Use `bun test core/` and `bun core/investigation/integration/diana-assessment.cli.ts` for the current regression and offline diagnosis gates. Unknown targets remain unsupported for mitigation. This does not establish a current key, current authorization, general EVM permissions or an onward migration path.

The portable batch investigation and Arbitrum Sepolia CLI additionally captured
and reproduced three public testnet contracts (USDC, WETH and Uniswap V3 Factory)
at one historical block. See `core/investigation/evidence/arbitrum-sepolia/public-contracts-v1.json`.
All external mitigation findings remain unsupported; no signature or transaction
was requested. The original batch checkpoint reported 100 TypeScript tests; the later authority-review checkpoint reported 158 passing tests.

## Environment and verification

WSL2 Debian, Foundry 1.10.0, Foundryup 2.0.0, Solidity 0.8.39, Prague EVM, optimizer 200, Soldeer-managed forge-std 1.17.0, Bun, Python 3, Bash, cURL, jq; tested QoreX browser flow. Use pinned config and dependencies, not automatic upgrades. No signing backend. 198 Solidity tests across 14 suites and 20 TypeScript tests passed (reported deep regression gate).

From repository root:

```bash
make -C contracts context
make -C contracts context-live
make -C contracts browser-check
make -C contracts check
make -C contracts deep
bun test core/authorization/authorization-v1.test.ts
```

Historical verification does not sign or broadcast. Do not use migration or execution mode for replay of the finished milestone.

## Security and evidence boundaries

- SET_PARAMETER confirmed on-chain; INVALIDATE signed and simulated; REVOKE locally tested; SYNC_KEY disabled.
- Controller has no onward ownership transfer or recovery; permanent revocation is irreversible.
- Replay and classical-only rejection are eth_call observations, not mined reverts.
- Full native restriction semantics, monetary opening fees, refund and failed-execution accounting remain open.
- Local tests, saved evidence and historical RPC observations do not establish independently anchored consensus or formal proof.
- No arbitrary target or mainnet readiness claim. Concordium identity is not execution authorization.
- Initial expired readiness signature not retained in the supplied evidence directory; migration native summary was reported and can be queried again. Remaining original foundation research probes are not all preserved.

## Recommended continuation

Next: integrate bounded review sessions and a usable read-only client, then actual inference, Concordium identity and proposal attribution, and a controlled Diana authorization workflow. External Arbitrum investigation is read-only; broader permission rules and registry evolution are deferred. See [MVP delivery](MVP.md) and [Roadmap](ROADMAP.md).

## Recent external control review

The original Arbitrum observations remain preserved at block 333782009.
Extended reproduction at that historical height was blocked by RPC state
availability. A separate recent snapshot at block 333790750 (0x203db45f94a73edb511d30d522c2ef37f54864c669e303dfc3b2d39d9b441491),
using official, was collected and repeated at the same height during
capture. See `core/investigation/evidence/arbitrum-sepolia/control-review-recent-v1.json`.
This is read-only RPC observation; it does not establish general permission
semantics, cross-chain post-quantum protection or historical replay availability.

## Authority investigation checkpoint

Three independent public testnet authority reviews are recorded under
`core/investigation/evidence/arbitrum-sepolia/authority-*-v1.json`.
Each was collected twice at its own exact anchor during capture; subsequent
offline integrity checks do not imply historical state is still available.

| Demo | Provider | Block | Block hash |
|---|---|---|---|
| usdc | official | `333980978` | `0x7cec792e64f3040688ba2d585bedae34c39eb44927fc557d93247b5cd32c60ed` |
| weth | official | `333981023` | `0x16a1c83492684813a16e54deeb68d33f3c1a84cbbbf57e752123dc4b327cb2fb` |
| uniswap-v3-factory | official | `333981056` | `0x2c2e144c3ebc2f380152121b9d9268a6af43f6873a1ba7d3356cea97e6bcb3b0` |

The bounded one-hop graph observes role and slot signals and account runtime
patterns. Cryptographic exposure and effective permission semantics remain
unverified; review alternatives are not feasible or executable proposals.
See `core/investigation/specifications/AUTHORITY_REVIEW.md`.

## Read-only product preview

`core/agent/` contains bounded review sessions and evidence adapters. The
reference planner is deterministic; it does not establish an AI integration.
`apps/web/` builds a static, wallet-free review preview. Its actual browser
behavior, fresh RPC CORS, attribution and integrated authorization remain
separate acceptance gates. See [MVP delivery](MVP.md).

## QCAI assessment checkpoint

On 2026-11-30, both QCAI stages for AuthorizationMessage.sol
reported a security score of 95/100, LOW overall risk and
two informational findings.

The findings were reviewed without introducing unjustified
changes to the canonical authorization protocol.

Both PDF reports and the engineering dispositions are preserved
in [Security Assessment](AUDIT.md).

The assessment does not cover the complete contract system.
The historical Diana deployment predates the assessment.
