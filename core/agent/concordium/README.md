# Vigiver native Concordium testnet identity

CIS-8004 #1599, registry (12802,0), native owner endorsement only.
The registration observation is a dated response from Concordium's hosted MCP
service; it is not an independently authenticated consensus proof. No personal
identity attributes, private keys or wallet exports are used.

`agent-card.json` is a public metadata-only Agent Card, using the documented
Concordium badge extension. It advertises no callable A2A/MCP service or x402
capability. The MCP URL inside the badge is the registry verification service,
not a Vigiver inference endpoint. The document does not claim A2A server
conformance. The declared skills describe the core and reference workflow; the published browser UI is separate from this immutable metadata-only card.

Publication uses the exact Git commit containing this file, not a mutable
branch URL. The byte hash (including the final newline) must match the public
raw response before building `setAgentURI`. A later Irys release may distribute
the same bytes; changing the anchored URI/card requires a separate owner-approved
update. The card is not a proposal signature and grants no execution authority.

The Agent Card was anchored on 2026-12-01. See
[anchor-observation.json](anchor-observation.json) for the finalized receipt,
contract event, direct post-state and hosted card verification. Do not repeat
`--prepare-update` or `--anchor` for the completed operation.

Read-only current verification from repository root:

    mise exec node@26.14.0 -- python3 tools/concordium-admin/admin.py --status
    mise exec node@26.14.0 -- python3 tools/concordium-admin/admin.py --verify-direct
    python3 core/agent/concordium/prepare-agent-card.py --verify

The status command uses the original local journal; it is not needed to read
current identity. For WSL DNS failure an operator may explicitly set the
current verified IPv4 using VIGIVER_CONCORDIUM_RPC_IP; TLS remains mandatory.
The historical observation is not a fresh authorization or proposal proof.

References:
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/agent-card.html
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html

## Portable current identity verifier

`identity.mjs` uses the official SDK through an injected read-only transport,
checks the full testnet genesis, pinned module and embedded schema, queries
`agentOf` at a node-reported finalized block, checks the native record and
fetches the exact immutable Agent Card bytes. It uses Web Crypto and no Node
imports. The local probe reuses the already pinned and audited SDK; it does
not import the admin entrypoint, unlock a key or call a write RPC.

    VIGIVER_TEST_COMMITTED_CARD=1 mise exec node@26.14.0 -- node --test core/agent/concordium/identity.test.mjs
    mise exec node@26.14.0 -- node tools/concordium-admin/identity-probe.mjs

For the existing WSL DNS issue, set VIGIVER_CONCORDIUM_RPC_IP explicitly to a
currently verified IPv4. No fallback to historical observations is performed.
The verifier is restricted to the anchored Vigiver identity; a change to its
owner, URI, hash, module or schema requires review rather than silent acceptance.
Node-reported finalization is not independently authenticated consensus.
The React identity dialog integrates current verification and optional supplied endorsement verification. Browser-origin transport and each individual proposal signature remain separate acceptance checks.

## Local public review endorsement

From the repository root, use an existing saved review envelope (or the
connected-model/external-chat CLI output over saved evidence). The local
adapter reconstructs it with the trusted saved evidence reader. The selected
origin is a declaration, not verified provenance. Example (reference planner,
not AI):

```bash
bun core/agent/review-session.cli.ts --saved diana-reference > /tmp/vigiver-review.json
mise exec node@26.14.0 -- node tools/concordium-admin/endorsement-probe.mjs --sign /tmp/vigiver-review.json deterministic-reference /tmp/vigiver-endorsement.json
mise exec node@26.14.0 -- node tools/concordium-admin/endorsement-probe.mjs --verify /tmp/vigiver-endorsement.json
```

Use a new output path. Explicitly select the official endpoint IPv4 only if
needed and confirmed; use `GPG_TTY` for local pinentry. Review the full public
message before `ENDORSE 1599`. The existing encrypted keystore is opened
only for signing. Verification requires no keystore, reconstructs the exact
message and verifies account credentials at the current finalized registry
block. No transaction construction or broadcast. This is a local acceptance
path, not a browser wallet or an integrated intervention.

### Recorded Foundry review

Retain the evidence and review files from `--fresh diana-foundry` together.
Use the explicit `--foundry-evidence` prefix for both operations:

```bash
mise exec node@26.14.0 -- node tools/concordium-admin/endorsement-probe.mjs --foundry-evidence "$FOUNDRY_REVIEW_DIR/evidence.json" --sign "$FOUNDRY_REVIEW_DIR/review.json" deterministic-reference "$FOUNDRY_REVIEW_DIR/endorsement.json"
mise exec node@26.14.0 -- node tools/concordium-admin/endorsement-probe.mjs --foundry-evidence "$FOUNDRY_REVIEW_DIR/evidence.json" --verify "$FOUNDRY_REVIEW_DIR/endorsement.json"
```

Use `VIGIVER_FOUNDRY_EVIDENCE` and `VIGIVER_FOUNDRY_REVIEW` with the
`endorsement-review.test.mjs` test to exercise the captured evidence offline.
Without those paths the captured-file test is skipped. The existing signed
bundle and canonical message schemas are unchanged. No Diana request occurs
in this path. The evidence must be supplied separately for later verification;
a current Concordium credential check endorses the recorded review, not the
current EVM state. No execution authority or model authorship is established.
