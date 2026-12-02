# Public React product

This directory is the released Vigiver application. See the [web runbook](../README.md) for prerequisites, commands, published demo and supported workflows.

| Module | Responsibility |
|---|---|
| `src/app.tsx`, `main.tsx` | Guided views, wallet and review state, identity dialog and receipt reconciliation. |
| `src/sandbox.ts`, `sandbox-wire.ts`, `selectors.generated.json` | Diana workspace discovery, typed calldata, authorization and receipt/state verification against the deployed hub. |
| `src/native-admission.ts` | Separate native admission reconciliation. |
| `src/review.ts`, `saved.ts` | Bounded saved/fresh evidence, selected planner, cancellation and export. |
| `src/concordium.mjs`, `concordium-sdk.mjs`, `concordium.d.mts` | Lazy SDK and portable identity/endorsement adapters. |
| `src/ask.ts`, `journey.ts` | Compact public assistant links, wait states and observed migration stages. |
| `src/i18n.ts`, `style.css`, `visuals.tsx`, `migration-story.tsx`, `vision.tsx`, `vigiver-mark.svg` | Localized accessible mathematical interface and roadmap. |
| `tests/` | ABI cross-check, sandbox wire, journey, assistant links and cancellation regressions. |

`selectors.generated.json` is the small committed integration artifact generated from the exact sandbox ABI using `cast sig`; do not substitute selectors from unrelated deployments. The Vite build imports the reviewed core and public release metadata, not a wallet secret or Foundry cache. See [Design and acceptance](DESIGN.md) for trust boundaries and a manual browser checklist.
