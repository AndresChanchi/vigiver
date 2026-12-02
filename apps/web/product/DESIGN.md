# Vigiver — product design and acceptance

## Interaction design

A blue-mineral/jade mathematical field, open diagrams, system fonts, responsive typography and a compact viewport-aware shell. EN/ES text and SVG labels are localized; raw identifiers remain canonical. There are distinct overview, migration, investigation and vision views. The identity dialog does not reset the migration session. Light/dark and language preferences are local. Geometrical animations continue during reading, except where reduced-motion preferences apply. Overview has a reading-pause control; vision loops automatically.

Migration stages derive from observed wallet/workspace state, not animation. Pending transactions, reviewed operation and actionable errors are adjacent to the main control. Elapsed-time colors are not latency predictions. Read-only refresh is bounded, pauses during prepared/pending operations, and never grants authority. Investigation is contract → evidence → analysis → results; connected model and RPC operations can be cancelled without authorizing writes. External assistant interpretation and evidence sit next to each other.

## Trust boundaries

The permissionless practice workspace is separate from an advisory agent review. The model cannot sign or broadcast. Concordium current identity and optional operator endorsement are distinct from the deterministic sandbox proposal and from QoreChain native admission. An endorsement does not prove model authorship. No project backend, shared signing secret, mandatory telemetry or automatic transaction resend.

Web Locks reduce same-origin concurrent submission. Pending hashes are stored per account and browser origin; no private keys or signature-bearing calldata are persisted. If a send is ambiguous, reconcile by hash; never clear a journal to make another send possible. Receipt/state checks are RPC observations, not independent consensus proofs. Local simulation is not a mined transaction; native admission reconciliation is separate.

## Manual release-origin checklist

The developer reported the published page opens and works; the release inventory verifies 12 files and MIME types. That is not a recorded exhaustive matrix of every browser, wallet and network combination. Independently repeat these checks as needed:

1. Open the Irys release over HTTPS, inspect EN/ES, light/dark, keyboard, mobile width, reduced motion and overview/vision loops.
2. Run saved USDC and fresh Arbitrum reviews independently; expect explicit failures on unavailable RPC/CORS, never saved fallback. Optionally connect a supported Groq model or local Ollama with the exact origin permitted. Cancel an in-flight review. Verify that public assistant context is the intended content.
3. Open the ID dialog and verify the current Concordium registry/card; a recorded anchor is not a live result. Optionally import an existing signed endorsement and matching evidence. No shared agent signing key in the browser.
4. Connect a funded, registered QoreX coin-60 Diana account. Observe hub runtime, current workspace and eligible PQ key. Reject incorrect chain/account; do not assume MetaMask can provide the hybrid signature. Wallet network selection and native window approval are user-controlled.
5. Create a workspace (10); activate protection; review and simulate 10→11; explicitly send; verify receipt, transition logs and state. PQ-authorize release; check the same target, unchanged parameter and conventional owner; reactivate with a new epoch. Verify isolation with another account if needed. Separately reconcile native admission using the transaction hash; native historical access can fail.
6. Observe wallet rejection, mined revert and ambiguous transport behavior. An unresolved hash remains pending; use read-only reconciliation, not a second broadcast. No timeout implies cancellation of a submitted transaction.

No claim of production wallet migration, arbitrary contract audit, lost-key recovery, continuous autonomous monitoring, or independent cross-chain consensus verification.
