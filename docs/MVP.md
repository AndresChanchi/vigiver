# MVP delivery — November 2026

The goal is a usable, evidence-backed cryptographic resilience workflow, not
an exhaustive contract audit or a general-purpose explorer. The target
architecture remains client-side, self-custodial, and independent of a
project-operated backend. A local development HTTP server is not a backend.

## Demonstration scenarios

| Scenario | Evidence / expected outcome |
|---|---|
| External existing contract | USDC, WETH, or Uniswap V3 Factory on Arbitrum Sepolia; show observed control signals, not proof of effective permissions. |
| Controlled protection | Diana reference target, migrated to the immutable PQ controller; show the confirmed parameter 10 -> 11 operation and the simulated rejection of replay. |
| New intervention | Independent Foundry-deployed Diana instance; fresh state, reviewed migration and operation, explicit QoreX authorization, receipt and postcondition verification. Not yet integrated. |
| Agent attribution | Native CIS-8004 token 1599 registered; immutable Agent Card anchored and verified after finalization. Integrated current identity and separately verified proposal signature remain pending. |

Do not present the historical Diana transaction as a new action, or an
external Arbitrum investigation as cross-chain PQ protection. No general
permission audit or automated recovery claim. Unknown or failed probes
must not become a green security verdict.

## Release acceptance gates

1. A user can choose a contract and obtain a readable, evidence-backed review
   without a wallet, with exact source commitments and explicit limitations.
2. An actual inference adapter can select bounded investigation tools;
   deterministic reference planning remains a separately labelled mode.
3. Verify the testnet registry coordinates and the registered native agent,
   anchor its exact public card through explicit owner authorization, verify
   the finalized registry state and the exact proposal's signature under a
   reviewed key binding. A registry
   token alone does not authenticate a proposal. CIS-8 is relevant only when
   using a supported external key binding; do not assume native QoreChain
   compatibility or reuse an application authorization signature.
4. Connect proposal review to the existing Diana authorization workflow.
   Re-evaluate current state and user authority before generating an exact
   operation. Use controlled testnet contracts only. Never automatically
   sign or broadcast. Recheck the actual result; do not overwrite evidence.
5. Record the browser behavior and failure paths, run the existing Solidity
   and TypeScript regression checks, publish the demo and its reproducible
   evidence. A fresh browser RPC failure must not silently substitute saved
   evidence. Identity and execution remain separate trust domains.

## Submission requirements (checked 2026-11-30)

QoreChain Build Before Q-Day closes 2026-12-02 23:59 UTC. The current
Post-Quantum dApp track requires a scoped EVM window, pqcVerify, Foundry or
Hardhat tests and a two-stage QCAI audit. The project has demonstrated PQ
verification and a reference protected operation; full scoped-window
requirements remain subject to validation. Both QCAI stages have been
completed for AuthorizationMessage.sol; see [Security Assessment](AUDIT.md).
The developer confirmed on 2026-12-01 that the two-stage QCAI requirement
is complete for the MVP; no additional QCAI assessment is planned for this
submission. The AI Agents
track additionally requires agent-owned scoped windows, smart-account
spending rules and authenticated messaging. The current advisory agent
architecture is closer to Post-Quantum dApp. The developer must verify the
selected category; no submission settings are changed by this document.
An AI-assisted development award has separate rules (including AI_USAGE.md).

Prepare a public repository with the correct license, README, featured image,
video up to three minutes and testnet addresses. Check the platform's actual
submission fields and rubric before submission.

Concordium Trusted Agents Hackathon: the announced deadline is 2026-12-09.
Prepare an actual CIS-8004 testnet registration, demo, code, relevant explorer
link and production path. Agent payments are a judging consideration, not an
implemented Vigiver capability. Verify the final programme rules.

Sources:
- https://build.qorechain.io/rules
- https://build.qorechain.io/prizes
- https://build.qorechain.io/faq
- https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club
- https://www.concordium.com/article/concordium-town-hall-6-recap
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/index.html
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html

## Priority after this slice

Integrate real inference, Concordium testnet attribution and the controlled
Diana workflow; finish the release gates. Defer broad proxy/AA analysis,
registry versioning, persistent monitoring, arbitrary cross-chain mitigation,
automated payments and recovery until they have concrete requirements.

## Controlled deployment inputs

Use the [Foundry release manifest](../contracts/deployments/diana/authorization-v1-foundry.json)
and generated public ABI bundle (`make -C contracts export-abi`). The
new instance was initialized under its conventional administrator. Establish
fresh ownership, controller configuration and key readiness before an
explicitly approved migration. Preserve the separate historical reference.
A new authorization must bind the new controller, target and fresh state.
