# Vigiver review preview

Static testnet client, no framework or project-operated backend. This is the
first read-only product surface, not the complete agent or signing workflow.
The selected contract can be reviewed using saved checkpoint evidence or a
fresh Arbitrum read-only investigation. A reference planner evaluates available
paths; it is not an AI model. Historical evidence is not current authorization.

From the repository root, build into a new directory outside the checkout:

```bash
bash apps/web/build.sh "$HOME/vigiver-tools/web-preview"
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$HOME/vigiver-tools/web-preview"
```

Open http://127.0.0.1:8000. For repeated builds choose another new directory.
The generated files can also be hosted as static assets over HTTPS. Browser
Web Crypto requires a secure context (HTTPS or loopback). No wallet or secret
is required. Fresh mode sends public RPC queries to the configured Arbitrum
endpoint; saved mode loads only the hosted static evidence. A CORS or RPC
failure must be reported as such; do not silently fall back. Export contains
the review and underlying public evidence. Verify the actual browser before
claiming that the preview is working live. No registration or signing action.

## Prepared application toolchain

React 19.3.1, Vite 8.4.0, TypeScript 7.0.2 and Bun 1.4.5 are selected.
The existing static preview remains the implemented UI; the React migration
and integrated signing are pending. From the repository root:

```bash
make -C contracts export-abi
```

This generates `contracts/abi/authorization-v1.json`. The future application
build will consume this public artifact and validate current deployment state.
Never import Foundry cache. The historical Diana saved-evidence scenario is
separate from the independent controlled instance.
