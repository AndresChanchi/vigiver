# Vigiver native Concordium testnet identity

CIS-8004 #1599, registry (12802,0), native owner endorsement only.
The registration observation is a dated response from Concordium's hosted MCP
service; it is not an independently authenticated consensus proof. No personal
identity attributes, private keys or wallet exports are used.

`agent-card.json` is a public metadata-only Agent Card, using the documented
Concordium badge extension. It advertises no callable A2A/MCP service or x402
capability. The MCP URL inside the badge is the registry verification service,
not a Vigiver inference endpoint. The document does not claim A2A server
conformance. The declared skills describe the core and reference workflow,
not completion of the integrated live browser workflow.

Publication uses the exact Git commit containing this file, not a mutable
branch URL. The byte hash (including the final newline) must match the public
raw response before building `setAgentURI`. A later Irys release may distribute
the same bytes; changing the anchored URI/card requires a separate owner-approved
update. The card is not a proposal signature and grants no execution authority.

From repository root (no push is automated):

    python3 core/agent/concordium/prepare-agent-card.py --prepare-update
    python3 core/agent/concordium/prepare-agent-card.py --verify

The first command reads chain observations and prepares an unsigned payload.
Do not submit until the owner, testnet registry, exact URI and hash are reviewed.
The second command is for after an explicitly approved wallet transaction.

References:
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/agent-card.html
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html
