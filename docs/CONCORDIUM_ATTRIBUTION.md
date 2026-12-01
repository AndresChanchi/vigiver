# Concordium owner endorsement v1

Status: native testnet registration and finalized Agent Card anchoring
(token 1599) were observed on 2026-12-01. See the [anchor observation](../core/agent/concordium/anchor-observation.json).
Actual proposal endorsement, credential verification for a signed proposal
and live browser acceptance remain open.

The MVP of both hackathons uses external chat or user-owned inference. x402,
custom faucets, bridges and account abstraction are deferred. The same product
supports a wallet-free historical verification path and a real live operation.
The latter must use real chain interactions and explicit user approvals.

## Identity and responsibility

A CIS-8004 token identifies Vigiver's accountable operator, not its language
model. The native Concordium account owns the token. A signature over a
validated review means that the account endorses that exact review. It is not
proof of AI authorship, human identity attributes, effective EVM permissions,
or permission to execute. No permanent agent key in the client. Unendorsed
review remains usable and explicitly unattributed. No CIS-8 requirement for
native owner endorsement. Testnet registry (12802,0) was observed via the
hosted MCP service; independently confirm the actual instance and state.

## Message framing and validation

The schema `vigiver-owner-endorsement-v1` serializes the exact ordered JSON
object produced by `prepareOwnerEndorsement` as UTF-8, without a newline.
It binds testnet, registry coordinates, decimal token ID, owner address,
Agent Card SHA-256, declared review origin, review SHA-256, evidence commitment,
and demo target. The purpose is `review-endorsement-only`, never execution.
The input identity reference is syntactically checked, not authenticated.
The trusted evidence reader reconstructs the review and its commitment before
message preparation. Origin is declared, not proof of model provenance.
The signature is a native Concordium account message signature (not an EVM
transaction signature or QoreX ML-DSA-87 authorization). Use the official SDK
rather than inventing framing or ignoring credential thresholds.

## Required live verification gates (not implemented by this commit)

1. Resolve the CIS-8004 testnet record; verify contract/module, exact token,
   active state and owner. Fetch the exact Agent Card bytes, recompute SHA-256
   and verify its identity fields. Validate Base58 checksum with official SDK.
2. Review the exact message, verify that the connected account is the current
   owner, and obtain explicit user approval before `signMessage`.
3. Verify the signature against that account's chain credentials with
   `verifyMessageSignature`, including account/credential signature thresholds.
   Pin finalized registry and account observations to a common anchor or report
   limitations explicitly; reject stale or contradictory records. Current
   owner, card and active state must match before accepting current endorsement.
   A signature without a trustworthy historical anchor does not establish when
   it was made, and ownership/key changes may make historical verification
   unavailable. No claim of independent consensus verification from RPC alone.
4. Preserve signed review evidence separately from authorization and execution.
   Reject mutations and wrong owner, card, token, network or signature. No
   automatic signing, broadcasting, key export or backend-held secret.
5. Verify browser connectivity to the official testnet node via gRPC-web.
   Review and pin any required SDK dependencies before production integration.

References (checked 2026-11-30):
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://docs.concordium.com/en/mainnet/tutorials/verify-account-ownership-signature-proofs/signature-proofs.html
- https://docs.concordium.com/en/mainnet/tutorials/setup-env.html
- https://docs.concordium.com/concordium-node-sdk-js/11.1.1/pages/utility-functions.html

## Portable identity reader

`core/agent/concordium/identity.mjs` verifies the pinned current identity and
exact public card without wallet access. The SDK is injected; the local
read-only probe uses the existing administrative dependency installation.
The output explicitly marks proposal signature verification and execution
authorization false. The browser adapter and signed proposal verification
remain separate acceptance gates; the core does not import the keystore.
