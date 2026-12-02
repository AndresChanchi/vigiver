# Roadmap

Vigiver evolves through independently verifiable capabilities.

The project prioritizes complete security workflows over isolated
infrastructure components.

Each milestone must produce a meaningful result that can be
inspected, tested or demonstrated.

## Initial product milestone

Deliver an end-to-end blockchain resilience workflow that
investigates a security problem, identifies a feasible mitigation,
protects its execution and verifies the outcome.

The first scenario focuses on protecting transferable
administrative authority against conventional-key compromise.

QoreChain provides the initial post-quantum execution environment.

Concordium provides verifiable agent identity and proposal
attribution.

Arbitrum provides an external EVM investigation environment.

These integrations form one application workflow.

## Phase 1 — Validated foundation

- [x] Define the initial architecture and trust boundaries.
- [x] Establish reproducible contract development workflows.
- [x] Establish local unit and fuzz testing.
- [x] Validate native ML-DSA-87 verification on Diana.
- [x] Validate the Solidity verification adapter through simulation.
- [x] Investigate registered PQC key status and proof of possession.
- [x] Validate QoreX hybrid message-signing compatibility.
- [x] Investigate browser connectivity and simulation constraints.
- [x] Verify selected historical state proofs and validator signatures.
- [ ] Preserve the principal research probes as reproducible scripts.
- [ ] Resolve outstanding application authorization requirements.

The observed infrastructure capabilities and limitations are
recorded in [Network Validation](../contracts/evidence/NETWORK_VALIDATION.md).

Infrastructure research continues when it resolves a concrete
implementation requirement.

A complete consensus light client is not a prerequisite for
the first product milestone.

## Phase 2 — Protected authorization

- [x] Define canonical authorization messages.
- [x] Implement registered-key validation.
- [x] Implement operation-specific authorization.
- [x] Bind the authority, executor, controller and target.
- [x] Enforce nonces, expiry and policy epochs.
- [x] Enforce security-relevant state preconditions.
- [x] Implement and locally test policy invalidation and permanent revocation.
- [x] Simulate real signed INVALIDATE on Diana.
- [ ] Validate committed lifecycle transitions on disposable deployments.
- [ ] Specify safe successor migration and authority recovery.
- [ ] Establish native rotation guarantees before enabling SYNC_KEY.
- [x] Test malformed signatures and infrastructure responses.
- [x] Test replay, unauthorized execution and compromised executors.
- [x] Validate automatic native admission for the reference workflow.
- [ ] Validate the full native window restriction and failure lifecycle.
- [x] Deploy and verify the administrative target on Diana.
- [x] Deploy and verify the protected controller on Diana.
- [x] Observe automatic single-transaction deployment windows.
- [x] Migrate target ownership to the verified controller.
- [x] Execute a protected administrative operation on Diana.
- [x] Verify exact transition events, parameter and nonce.
- [x] Reject exact authorization replay through live eth_call.
- [x] Reconcile successful execution with native admission.
- [x] Preserve the protected execution evidence and browser source.
- [ ] Reconcile a mined EVM revert with native admission and monetary fees.

**Completion:** A real testnet operation succeeds only when the
implemented application and native authorization requirements
are satisfied.

### Phase 2 checkpoint — 2026-11-29

The central positive execution criterion is satisfied for the reference SET_PARAMETER operation. The negative cases were historical or live eth_call simulations, not mined reverts. Lifecycle, recovery and native failure accounting remain open. See [Current State](CURRENT_STATE.md).

## Phase 3 — Investigation and agent attribution

This is the recommended next product-oriented vertical slice. Begin with a deterministic, portable read-only EVM investigation module: typed findings, evidence commitments, exact supported mitigation rules, and explicit unsupported outcomes. Test known targets and controlled fixtures before external Arbitrum Sepolia investigation. Select agent frameworks only when the deterministic tool boundary is defined.

### Investigation

- [x] Implement a portable EVM investigation capability (runtime and bounded owner probe).
- [x] Observe bytecode, owner getters, known proxy slots and one-hop authority signals.
- [ ] Establish effective permission semantics beyond reviewed implementations.
- [ ] Identify supported authority-transfer mechanisms.
- [x] Produce structured, reproducible findings for the reviewed Diana reference.
- [x] Identify unavailable mitigation paths for the reference and explicitly reject unsupported targets.
- [x] Demonstrate external read-only investigation on Arbitrum Sepolia.

The seven historical Diana observations have been reproduced. Exact-runtime
reference assessment distinguishes conditional ownership transfer from v1's
unsupported onward migration. Three public Arbitrum Sepolia contracts were observed and reproduced at one
recorded block. General permission analysis remains open; a successful owner
probe is not proof of administrative authority.

The separately anchored authority reports and review plans are now recorded.
Prioritize the integrated MVP described in [MVP delivery](MVP.md). Broader
permission analysis is not a prerequisite for the controlled Diana demo.

### Agent

- [x] Define bounded review-session transitions, evidence commitments and deterministic path selection.
- [x] Connect the reference planner to saved evidence and explicit fresh external investigation.
- [ ] Validate actual inference selection and its adapter failure paths.

- [ ] Connect the agent to bounded investigation tools.
- [ ] Support iterative tool selection and evidence evaluation.
- [ ] Generate typed mitigation proposals.
- [ ] Validate proposals through deterministic rules.
- [ ] Prevent untrusted external content from overriding policy.
- [x] Register native CIS-8004 token 1599 and verify its unanchored state directly on Concordium testnet.
- [x] Anchor the immutable Agent Card through owner approval; record finalized receipt, direct post-state and public-byte verification.
- [x] Integrate current registry and card verification into the portable core; direct node acceptance passed on 2026-12-01.
- [ ] Validate browser gRPC-web transport and integrate the identity reader into the product.
- [x] Validate administrator read-only preflight, official schema decoding and observed regression fixture.
- [ ] Establish verifiable proposal attribution: local owner endorsement and current credential verification, then browser acceptance.

**Completion:** An identifiable agent investigates a real target
and prepares an evidence-backed proposal without unrestricted
execution authority.

## Phase 4 — Integrated resilience workflow

The read-only static preview has source and a local build gate. Verify the
actual browser (saved and fresh modes) before marking the UX gate complete.
The deterministic reference planner is not an AI model.

- [ ] Present investigation findings in accessible language.
- [ ] Support read-only use without mandatory authentication.
- [ ] Connect a compatible user-controlled signing wallet.
- [ ] Present the exact proposed operation and its expected effects.
- [ ] Simulate the intervention where supported.
- [ ] Request explicit operation-specific authorization.
- [ ] Establish the protected controller as the target authority.
- [ ] Execute an authorized administrative operation.
- [ ] Verify the resulting security postconditions.
- [ ] Demonstrate rejection of a classical-only authorization attempt.
- [ ] Preserve evidence sufficient for independent reproduction.

### Acceptance criteria

The initial product milestone is complete when:

1. A user provides a blockchain security objective.
2. The agent investigates through real tools.
3. Findings are supported by identifiable evidence.
4. A technically feasible mitigation is identified.
5. Relevant preconditions and expected effects are evaluated.
6. The agent's Concordium identity and attribution are verified.
7. A sensitive operation receives actual PQC protection on Diana.
8. The user reviews and authorizes the operation.
9. The resulting blockchain state is independently inspected.
10. The workflow has reproducible positive and negative evidence.

The demonstration must distinguish actual execution from
simulation.

An investigation without a feasible intervention must terminate
with an explicit explanation.

The manual developer workflow already establishes the authorization portions of this phase. Keep the integrated product checklist open until investigation, attribution, proposal review and execution are connected.

## Phase 5 — Security and release validation

- [ ] Complete adversarial unit and fuzz testing.
- [ ] Exercise stateful authorization invariants.
- [ ] Validate real network integration.
- [ ] Perform security assessments, including QCAI where applicable.
  - [x] Preserve both QCAI assessments and engineering dispositions for AuthorizationMessage.sol.
  - [x] Close the two-stage QCAI requirement for the MVP (developer confirmation, 2026-12-01).
- [ ] Resolve findings and add regression tests.
- [ ] Publish reproducible deployment and verification evidence.

Security review begins with the first security-critical
implementation and continues throughout development.

A passing test suite or automated audit does not establish
unconditional security.

## Phase 6 — Contract evolution

- [ ] Introduce the immutable contract release registry.
- [ ] Register independently deployed implementations.
- [ ] Establish protected release selection.
- [ ] Validate compatibility and lifecycle transitions.
- [ ] Prevent unauthorized downgrades.
- [ ] Establish explicit successor and migration mechanisms.
- [ ] Demonstrate cryptographic agility through versioned releases.

A minimal registry capability may be introduced earlier if required
by the initial workflow.

The complete release-management system is not a prerequisite for
demonstrating one protected intervention.

## Recommended development continuation order

1. Preserve and recheck the Authorization v1 checkpoint.
2. Define deterministic EVM investigation and evidence types through TDD.
3. Inspect code, permissions and supported authority-transfer paths; reject unsupported targets.
4. Demonstrate read-only investigation on Arbitrum Sepolia.
5. Connect bounded review tools and expose an accessible read-only client.
6. Integrate actual inference and Concordium testnet agent attribution; do not imply native cross-chain verification without evidence.
7. Integrate wallet authorization and outcome verification for a controlled Diana operation; finish the remaining submission gates in [MVP delivery](MVP.md).
8. Demonstrate the complete testnet resilience workflow.
9. Introduce the immutable registry and successor-compatible releases under their separately specified security requirements.

A minimal registry may move earlier if an explicit product or security requirement justifies it. Native failure accounting, disposable lifecycle tests and security regressions can proceed independently. Do not mark a phase complete on the basis of interfaces, simulations or generated explanations alone.

## Future capabilities

Potential extensions include:

- Additional classes of blockchain security investigation.
- Vulnerability and dependency assessment.
- Permission revocation and broader recovery operations.
- Additional cryptographic verification mechanisms.
- Multi-chain investigation.
- Delegated and bounded autonomous execution.
- Active-session and persistent monitoring.
- Imported cryptographic evidence bundles.
- Independently anchored light-client verification.
- Privacy-preserving evidence and decentralized distribution.
- Formal verification of selected security-critical components.

These capabilities require separate specifications and acceptance
criteria.

Production deployment requires additional security and operational
readiness decisions.

### External authority investigation checkpoint

Bounded one-hop authority-signal graphs and conservative protection-review
plans have been captured on Arbitrum Sepolia. Exact byte-pattern recognition
is not an authorization-policy audit. Keep effective privilege analysis,
key provenance, chain-local PQ enforcement and safe migration feasibility
open. Agent attribution and product integration remain separate milestones.

## Independent Foundry deployment checkpoint — 2026-11-30

- [x] Adapt local Foundry script execution to Diana native precompiles.
- [x] Deploy both production contracts through Solidity Foundry scripts.
- [x] Verify creation transactions, runtime, initial state and native admission.
- [x] Preserve a separate Foundry release manifest and verification commands.
- [x] Generate reproducible public application ABI and deployment coordinates.
- [x] Implement a bounded, read-only Foundry state investigation and connect it to the review session.
- [x] Confirm the fresh Foundry investigation on Diana (developer-reported live capture and offline reconstruction).
- [ ] Integrate a controlled execution workflow into the public product.

The previously completed Phase 2 reference workflow remains historical.
No additional QoreChain production contract is required for the historical
v1 demonstration. The permissionless public product is a separate release. Prioritize actual bounded inference, Concordium identity
and verified proposal attribution, and wallet authorization modules before
the React UI migration and static publication. Keep all outstanding MVP
acceptance gates open. The registry and safe successor migration remain
future work.

## Model-independent agent integration

The user may export a verified public investigation context to an existing
chat, connect a user-owned model credential, or use local inference. Keep
actual inference acceptance separate from deterministic reference planning.
Both hackathon demos target 2026-12-02; Concordium registration and proposal
attribution remain essential. Optional independent paid analysis providers
may use the same exchange protocol after x402 settlement is verified. See [Agent integration](AGENT_INTEGRATION.md).

## Permissionless public product — revised implementation priority

The developer explicitly requires any Diana testnet user, including judges,
to create and operate their own repeatable workspace without permission from
Vigiver's deployer or a shared EVM authority. The fixed Authorization v1
release remains immutable reference evidence, not the public product's ACL.
The operator in commit 83 remains a reference-release tool; its unfinished
migration is not required for the public product.

- [ ] Compile and test the permissionless public sandbox with Foundry.
- [ ] Deploy the shared hub once, verify the receipt, native admission and public ABI.
- [ ] Accept independent wallets creating and operating isolated targets.
- [ ] Demonstrate conventional control -> PQ protection -> protected action -> PQ-authorized return to conventional control -> reactivation on the same target.
- [ ] Integrate the public workspace discovery and dynamic wallet roles into React.
- [ ] Validate actual inference, Concordium attribution, scoped native windows and browser execution without a project backend.
- [ ] Verify end-to-end evidence and publish static assets.

The new sandbox provides deliberate return to the original user with the
currently admitted PQ key. This is not recovery from a lost or replaced key,
or a general migration of arbitrary external contracts. Successor controller
migration, authority recovery and the immutable release registry remain open.
See [Public sandbox specification](../contracts/specifications/PUBLIC_SANDBOX.md).
