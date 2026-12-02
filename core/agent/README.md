# Agent integration

See [Model-independent agent integration](../../docs/AGENT_INTEGRATION.md). The published [React product](../../apps/web/README.md) integrates four curated saved review scenarios, supported fresh Arbitrum evidence, deterministic reference planning, optional Groq/Ollama and public external-chat interpretation. CLI modes below retain their own exact contracts; importing a typed chat decision is a CLI capability, not unrestricted browser input. The current identity dialog and optional signed review verification are separate from the sandbox's deterministic proposal. No permanent autonomous agent or signing authority is granted to the model.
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

## Fresh Diana Foundry review

Run `make -C contracts export-abi` to check the pinned release. Then run:

```bash
bun core/agent/review-session.cli.ts --fresh diana-foundry /path/to/new-evidence.json
```

The reader checks current runtime commitments, target owner, parameter, immutable
controller configuration, policy state, and both registered ML-DSA-87 keys
at one rechecked block height. It retains raw public RPC evidence and returns
a bounded migration or protected-operation review, never executable approval.
Use `recordedFoundryEvidenceReader` to reconstruct the recorded review without
network access; this does not authenticate consensus or establish fresh state.
The historical reference remains separate. No wallet, signature, migration,
transaction or new deployment. The Foundry fresh review is a distinct CLI scenario; the browser uses the public workspace and historical Diana reference instead.

## User-selected model (BYOK or local)

The initial fetch adapter supports Groq strict JSON-schema-capable models and
Ollama on the explicit local endpoint. No new SDK dependency. The `Planner`
port remains provider-independent. The model receives the compact public
findings after evidence inspection and may choose only allowed review tools.
Do not paste credentials into a chat or commit them. Run in Bash without
shell tracing; input is hidden and the credential is passed only to Bun's
process environment for this invocation:

```bash
read -rsp 'Groq API key: ' GROQ_API_KEY; printf '\n'
GROQ_API_KEY="$GROQ_API_KEY" bun core/agent/model-review.cli.ts usdc groq openai/gpt-oss-20b
unset GROQ_API_KEY
```

For an already running local Ollama server and an installed model:

```bash
bun core/agent/model-review.cli.ts usdc ollama qwen3:4b
```

These explicit commands may consume the user's model quota. No provider
fallback, automatic retry, credential persistence or wallet access. The
existing five-step and five-second-per-planner-call limits remain; the
HTTP adapter has a 4.5-second subdeadline. Slow models fail explicitly.

Browser transport acceptance (optional, not the product UI):

```bash
probe_dir="$(mktemp -d "$HOME/vigiver-tools/model-probe-XXXXXX")"
bun build core/agent/model-browser-probe.ts --target browser --outfile "$probe_dir/probe.js"
cp core/agent/model-browser-probe.html "$probe_dir/index.html"
python3 -m http.server 8766 --bind 127.0.0.1 --directory "$probe_dir"
```

Visit http://localhost:8766 in the browser, choose a provider and run the
synthetic test explicitly. The key is only held in the request scope and
cleared from the input, but browser memory is not a security vault. Ollama
must allow the exact selected origin and the browser must permit local
network access. A loopback success does not establish release-origin CORS.
No live result is assumed by the unit tests.
