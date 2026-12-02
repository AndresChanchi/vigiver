# Public React client

Run commands from repository root. The installer generates the function
selectors using `cast sig` from the exact deployed manifest ABI. Keep that
small generated source under version control. The legacy static preview
remains available through the existing `apps/web/build.sh`.

```sh
cd apps/web
bun install --ignore-scripts
bun install --frozen-lockfile --ignore-scripts
bun run typecheck
bun test product/tests/
bun audit --audit-level=low
bun run build --outDir "$HOME/vigiver-tools/react-preview-01"
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$HOME/vigiver-tools/react-preview-01"
```

Open http://127.0.0.1:8000. A new directory is required for each release
build. Commit the reviewed updated package and Bun lock. Concordium SDK
11.1.1 is the same reviewed version as local tooling; the existing uuid
11.1.1 override is retained (outside the SDK's declared dependency range).
It is lazy-loaded only when verification is requested. No extra animation,
i18n, EVM, routing or styling framework. Browser CORS, native wallet,
provider inference and SDK WASM bundling require real acceptance. See
[Design and acceptance](DESIGN.md).
