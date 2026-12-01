# Agent integration

See [Model-independent agent integration](../../docs/AGENT_INTEGRATION.md).
The deterministic reference planner and external-chat mode need no AI
credential, wallet or network connection when using saved evidence.

From the repository root:

```bash
bun core/agent/external-chat.cli.ts --context usdc es
bun core/agent/external-chat.cli.ts --context diana-reference en
```

Copy the emitted context into any chat, or save it as a text file and attach
it manually. Review the data before sending it to an external service. The
compact context omits repeated raw bytecode; the full original evidence is
available in `core/investigation/evidence/`. The context commitment binds the
exported context, not a proof of AI correctness or agent authorship.

If a chat returns a raw JSON decision, save it separately and validate it:

```bash
bun core/agent/external-chat.cli.ts --apply usdc /path/to/decision.json
```

Only an ordered subset of the evidence's review paths can be selected.
Evidence is revalidated and the review is reconstructed locally. Arbitrary
chat prose is not parsed as instructions. No signing, registration, identity
attribution, transaction preparation or broadcast occurs.
