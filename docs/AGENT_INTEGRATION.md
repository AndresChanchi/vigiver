# Model-independent agent integration

Status: model-independent interface and implementation boundaries for the published testnet MVP. The browser integrates bounded saved/fresh external review, reference planning, optional connected inference, external public chat links, identity and optional endorsement verification. The broader service-discovery, x402 and autonomous service design below remains future work.

## Purpose and trust boundaries

Vigiver is a verifiable security workflow, not a hosted model or chat platform.
The user chooses their AI: an existing chat, a user-controlled API credential,
a local model or a compatible agent client. Deterministic review works without
any AI account. Existing portable `Planner` is the narrow inference port.

| Mode | Input and output | Trust |
|---|---|---|
| External chat | Public review context and optional typed path selection | Untrusted interpretation, never execution permission |
| Connected model | Public bounded session view, compact findings and one allowed tool ID | Untrusted tool selection; application validates |
| Local model | Same session view through local inference | Untrusted selection, even locally hosted |
| Reference planner | Deterministic tool order | Reproducible reference, not actual AI |

The browser uses four saved validated checkpoints, fresh Arbitrum reads and the separate public Diana workspace flow. Fresh independent Foundry investigation remains a distinct CLI scenario.
The external chat receives a compact public projection (observations, anchors,
findings, commitments and limits); original raw evidence remains separately
available. The export is not a full byte-level reproduction bundle. Users choose whether to share compact public context; the browser can open bounded ChatGPT/Claude query URLs with copy/open fallback (Gemini uses copy/open). No credentials, private keys or signatures are included; no automatic message submission is guaranteed. Arbitrary model prose is for human review.
An optional JSON decision binds the exact context SHA-256 and chooses a
nonempty ordered subset of available review paths. Revalidate the evidence
and reconstruct the report using the trusted reader. Reject malformed,
foreign, stale or unauthorized decisions, rather than trusting chat claims.
Context hashes detect changes; they are not identity signatures.

## Model adapter policy

Use browser-compatible fetch and no additional AI SDK. A user-reviewed public
projection may accompany the session view only after evidence inspection and
matching its evidence commitment. First presets:
Groq (`https://api.groq.com/openai/v1/chat/completions`, strict schema-capable
models; initial candidate `openai/gpt-oss-20b`) and Ollama local
(`http://127.0.0.1:11434/v1/chat/completions`, JSON output). User chooses model.
These fixed provider presets are an initial allowlist, not a restriction of
`Planner` to two providers. Future endpoints require explicit origin review.
Only Groq receives its user-provided credential; local Ollama receives none.
No secret in source, URL, persistent browser storage, report or logs. In a
browser, session memory is not a vault; XSS, extensions, compromised hosting
and other client threats remain. No hidden retry or fallback. Redirects are
rejected, cookies omitted. The adapter bounds response size, per-step time,
output and allowed operations; the existing session bounds tool transitions.
Provider errors are sanitized. Real model execution and CORS from the release
origin require separate acceptance tests. Provider access and charges belong
to the user. Use a limited/revocable key where possible. A local provider
must explicitly permit the selected origin; do not broadly expose it.

## Identity, execution and distribution

Concordium CIS-8004 provides a registered agent identity; the live testnet
probe returned registry (12802,0), CIS-8 (12801,0), and MCP protocol
2024-11-05. Record these as service observations, not independent proofs.
Registration and immutable metadata hash verification have passed direct
node acceptance. The browser identity dialog and optional supplied review endorsement verification are integrated. Individual proposal signature acceptance and release-origin transport remain separate checks. An AI provider or external chat must not claim it
controls Vigiver's registered identity. An operator signature must be labeled
operator-backed attribution, not autonomous model authorship. Do not embed a
shared agent signing secret in a static site. Concordium attribution cannot
authorize QoreChain execution. QoreX approval and PQC controller validation
remain necessary. No new Solidity deployment or migration is needed for this
slice. Preserve the historical and independent Foundry instances separately.

For static publication, pin source revision, dependency lock, artifact hashes,
immutable content identifiers and reviewed connection policy. Static
immutability does not eliminate malicious source, gateway, extension,
supply-chain or XSS risks; do not claim absolute key safety. The browser
frontend and final publication are separate gates. MCP local/stdio is a future
adapter to the same core, not a dynamic endpoint hosted on static storage.

## Acceptance

1. Produce readable EN/ES context from each existing validated checkpoint.
2. Reject changed evidence, malformed decisions and unavailable paths; never
   return execution authorization or established attribution.
3. Validate connected inference with strict local parsing, bounded transport,
   cancellation, no hidden fallback and no exposed credentials.
4. Confirm an actual model result with user-owned credentials separately.
5. Register and independently verify Concordium testnet identity, then bind a
   concrete proposal to a verified signing key before the integrated demo.
6. Inspect fresh Diana state, prepare and explicitly authorize the operation,
   verify receipt and postconditions, and only then integrate the React UI.

References:
- https://console.groq.com/docs/structured-outputs
- https://console.groq.com/docs/production-readiness/security-onboarding
- https://docs.ollama.com/api/openai-compatibility
- https://docs.ollama.com/faq
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/index.html

## Open analysis services and optional x402

An analysis service is an independent provider, not Vigiver's execution
agent or administrative authority. The same `vigiver-analysis-context-v1`
and `vigiver-analysis-decision-v1` interchange is transport-independent:
copy/paste, model adapter, local MCP, or a compatible third-party service.
The reference planner remains deterministic and must never be represented
as AI. An analysis decision selects review paths only; it does not establish
correctness, executable calldata, permission, successful migration or identity.
The application reconstructs the review from its own validated evidence.

The browser opens compact public context links on explicit user action for ChatGPT/Claude, with a 6,500-character URL limit; copy/open is the interoperable fallback and is used for Gemini. This may disclose public context to the chosen service; no automatic execution or external message submission is guaranteed. The CLI typed-decision workflow remains separate. The compact projection is
not a substitute for original evidence or full byte-level replay.

An optional service-discovery adapter will resolve a CIS-8004 testnet token
address, check active status and owner, fetch the exact Agent Card bytes,
verify their on-chain SHA-256 and resolve the advertised analysis endpoint.
An anchored card describes the service but does not prove that every HTTP
response was produced by its owner. Future attribution must bind a versioned
signing scheme and verified agent key to the exact request/context commitment,
response/decision commitment, identity, network and validity or request ID.
A registered key binding or independently verified owner delegation is
required; a payment wallet is not automatically a proposal signing key.
Check current ownership, active status, card hash and key binding before
accepting attributed output; distinguish signed service attribution from
model authorship and factual correctness. External unsigned chat results
remain explicitly unattributed. No shared signing key in the static client.

For a paid service, perform identity/card/endpoint verification before
payment. Inspect HTTP 402 requirements, and fail closed unless the scheme,
network, asset, recipient, request identity, expiry, facilitator and price
meet an explicit user-approved policy. Verify that the recipient is the
agent's current registered payment wallet or a separately proven delegation.
A payment receipt proves settlement, not delivery or quality. Bind request
and response, prevent duplicate payment, report ambiguous settlement, and
never automatically retry a state-changing operation. x402 settlement and
QoreChain authorization are independent operations; neither confers the
other. No backend operated by Vigiver is required if independent services
and facilitators implement the dynamic endpoints. Do not send credentials
or private evidence to those endpoints; review disclosures before sharing.

### Research checkpoint — 2026-11-30 (not implementation)

Concordium's official x402 package was merged upstream on 2026-06-26:
`@x402/concordium` implements client, server and facilitator roles for the
exact scheme, with sponsored transfers and supported native/PLT assets.
The default public facilitator's `/supported` response was inspected on
2026-11-30 and did not advertise Concordium or `eip155:9800`. Therefore
protocol support does not establish a live settlement path. A public
independent Concordium testnet facilitator has been reported at
`https://ccd-facilitator.fizzl.eu`; its `/supported` endpoint could not be
verified in the research environment. No payments were made.
QoreChain's hackathon includes third-party PQ-402 and Overwinter projects
which describe Diana x402 extensions; no official Diana facilitator or
compatible payment asset/signer combination was independently established.
Do not assume generic EVM EIP-3009/Permit2 compatibility or PQC settlement.
No x402 dependency, payment implementation or spending capability is added
by this change. Establish facilitator compatibility, wallet signing,
recipient and asset verification, browser CORS, and confirmed settlement
on testnet before claiming the paid service integration works.

The registered identity and optional exact-review endorsement are distinct MVP capabilities; x402 remains future research. No mock paid service is presented as implemented.

References:
- https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club
- https://www.concordium.com/article/concordium-x402-foundation
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://github.com/x402-foundation/x402/blob/main/docs/core-concepts/network-and-token-support.mdx
- https://x402.org/facilitator/supported
- https://github.com/x402-foundation/x402/issues/4182
- https://build.qorechain.io/p/pq-402
- https://build.qorechain.io/p/overwinter

## Release status (2026-12-02)

The static [MVP](MVP.md) is published. The above design acceptance criteria distinguish available implementation from live service/provider tests and future discovery/payment/agent automation. The public permissionless workspace has its own typed deterministic transaction path, independent of advisory reviews. See [architecture](ARCHITECTURE.md) and [browser checklist](../apps/web/product/DESIGN.md).
