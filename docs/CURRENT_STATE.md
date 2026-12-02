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

## Independent Foundry release checkpoint — 2026-11-30

Both production Solidity contracts were deployed through Foundry scripts at
revision `c5e5bdf406e3a4fe91c853fd25be57440098ab8f`.

| Property | Target | Controller |
|---|---|---|
| Address | `0xddcef468e8f399a132e8b8e38a7c91e0185ab606` | `0xdeeb27c1ec2876cc944df735a9d274156471edb7` |
| Block | 11057993 | 11058405 |
| Gas used | 223953 | 1916959 |

Both creations, constructor events, runtime, initial state and native
admission are recorded in the [Foundry release manifest](../contracts/deployments/diana/authorization-v1-foundry.json).
The new target retained its initial owner and parameter 10 at deployment;
the controller started at epoch 1, nonce 0 and revoked false. The historical
protected reference is unchanged. This checkpoint is not a claim about
current state. Use `make -C contracts foundry-release-status` for a fresh
observation and `make -C contracts export-abi` for generated integration data.

The React 19.3.1, Vite 8.4.0, TypeScript 7.0.2 and Bun 1.4.5 toolchain is
prepared; the actual UI remains the original read-only static preview.
The remaining integrated MVP gates are real bounded inference, Concordium
agent registration and verified proposal attribution, fresh Diana state
and explicit QoreX authorization, controlled migration and protected
execution from the application, React UI, browser acceptance and static
publication. No registry, recovery, native key synchronization or general
external mitigation claim is added by this checkpoint.

## Provider-independent agent implementation checkpoint

The portable external-chat context and decision validation modules support
the four saved investigation checkpoints. The connected-model adapter has
explicit Groq and local Ollama presets with bounded, validated tool selection.
The implementation and fixture tests do not establish real provider inference,
release-origin CORS, Concordium registration or proposal attribution. The
synthetic browser transport probe is not the product UI. See
[Agent integration](AGENT_INTEGRATION.md) and [agent commands](../core/agent/README.md).
The next integration gate is real model acceptance and Concordium testnet
identity/attribution; new-instance Diana authorization and React remain open.

## Concordium administrator preflight — 2026-12-01

Vigiver's native CIS-8004 token 1599 at registry (12802,0) was observed
Active directly through the official testnet gRPC TLS endpoint. The
administrator uses the pinned SDK 11.1.1, Node.js 26.14.0 via Mise and
Bun 1.4.5. The recorded module schema (11501 bytes, SHA-256
`652dfa6ce2ad6541cc2fd868c24c55f9c5ac009c3970dff39375ffe30dd0aed8`)
was checked and the observed 125-byte fixture decoded through the actual
SDK. SDK values use null-prototype records and bigint byte arrays; only
the recorded JSON fixture is restored to that native representation.

At finalized block
`f3ca09dc1d7c3b8f879d6fb29bf35bf55dde8e9a08facb4d93c51f748227b463`,
the direct owner, token, wallet, active status, empty URI and initial
metadata hash matched expectations. The owner-invoked setAgentURI
simulation succeeded, with next/finalized account nonce 2. The immutable
public card bytes matched the expected SHA-256
`ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3`.
The developer reported 11 passing JavaScript tests, four Python parameter
checks and no advisories reported by Bun audit for 59 installed packages.
The uuid 11.1.1 override is outside the SDK's declared dependency range;
installation scripts remain disabled. These are point-in-time results.

System DNS failed in WSL; an explicitly selected IPv4 with the official
hostname and TLS certificate verification succeeded. No automatic write
retries or provider switching. This is a node observation, not independently
authenticated consensus. No owner key was accessed, no production signature
was made, and no transaction was submitted in this preflight. Agent Card
anchoring, finalized receipt, proposal attribution and browser acceptance
remain separate gates. See [administrator tooling](../tools/concordium-admin/README.md).

## Finalized Concordium identity anchor — 2026-12-01

The owner authorized a single `CIS-8004.setAgentURI` update for token 1599.
The direct node reported finalized successful transaction `d80b79a9bfe421a86469f5b3eda0bc8a8beeae45b643ba1e6b90e66132f487e8`
in block `cbb9e00ddbb446badedbeeb5c79fe07936d910a9eb52c259bc5a23b11a5120c5`.
The update consumed 2128 NRG, cost 17688965 microCCD and transferred zero
CCD to the contract. The post-state was observed at finalized block
`5f8315abb6c17cc8519302321fa9d8af2371b60cf0cf8b016850a27d205e31ab`.
The active owner, URI and metadata SHA-256 matched the reviewed card.
The hosted MCP check also reported HTTP 200, 3407 bytes and match=true.
See the [recorded observation](../core/agent/concordium/anchor-observation.json).
These are developer-reported node/service observations, not independent
consensus authentication or a proposal signature. Do not repeat the anchor.
Product identity and proposal endorsement integration remain separate.

## Portable Concordium identity acceptance — 2026-12-01

Commit c4faebbc52e4136c2f64db1bca64c585bacee436 introduced the portable
identity reader. Seven tests passed, including the exact committed card.
The developer reported a successful direct TLS node read at finalized block
`40130b2e87069a5c62014e6a5983facb873aa3577f72e51d71c311c5c96d3c13`
(2026-12-01T23:18:16.772Z). The returned AgentView SHA-256 was
`fd763ec3569567dce1a73d17c39fe50034ea9419b5a48257c6f384f7a976fa64`.
The active native token, pinned module/schema, owner, anchored card hash and
public bytes matched. This is a developer-reported node observation, not
independent consensus authentication. No proposal signature or execution
authorization was established by that read.

## Foundry review and local operator checkpoint — 2026-12-01

The developer reported 214 core tests passing and 19 successful fresh Diana
requests at block 11116087; exact offline review reconstruction produced
`0x151305b5b4cb5e06abc0b6be5d94dd199cb5ef3631da51c687d9b5b9fc8dd605`.
The recorded Foundry review endorsement and its current Concordium
credential verification passed according to the developer. Commit 82
(56128956a8464cccd30147aa416c554f2edf4230) passed 222 Bun tests and 13 Node
regression tests; the exact ownership transfer simulation succeeded at block
11117187. Commit 83 (24626a6dfd06f701db8a1b906aa4c01706b97b16) passed its
reported local gate (221 Bun passes, one environment-dependent skip). Its
fresh simulation succeeded at block 11117936; native preflight stopped at
`Expected target-only window`. The later direct REST response reported an
expired, unused window with an empty destination list. No new-instance
migration was performed. These are developer-reported observations, not
independent consensus verification.

The public product now targets isolated, reusable workspaces under a shared
permissionless hub, rather than a single fixed administrator. The proposed
sandbox source and acceptance checklist do not establish compilation,
deployment, real PQ signing or browser acceptance. Historical v1 contracts
and evidence remain unchanged. See [Public sandbox specification](../contracts/specifications/PUBLIC_SANDBOX.md).
