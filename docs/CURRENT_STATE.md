# Current state — hackathon MVP (2026-12-02)

**[Published testnet demo](https://gateway.irys.xyz/GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD/)** · [Release record](../deployments/irys/testnet-v1.json) · [CI](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml)

The static MVP has been published, all 12 gateway files were checked against the original build SHA-256 inventory, and the developer reported that the deployed page loads and is functional. This is a testnet release, not production readiness or an exhaustive browser acceptance record.

| Capability | Evidence and boundary |
|---|---|
| Historical Authorization v1 | Ownership migrated; real protected parameter 10→11, nonce 0→1, matching transition events, replay rejected by `eth_call`. [Evidence](../contracts/evidence/PROTECTED_EXECUTION_VALIDATION.md). |
| Independent Foundry instance | [Release](../contracts/deployments/diana/authorization-v1-foundry.json); distinct from the historical and public instances. |
| Public sandbox | [Hub manifest](../contracts/deployments/diana/public-resilience-sandbox-v1.json), creation verified on Diana, no deployer privilege. Frontend creates isolated targets, activates, prepares protected operations and releases/reactivates control subject to the admitted key. |
| External investigation | Saved USDC, WETH and Uniswap V3 Factory observations/reports, plus fresh supported Arbitrum reads; separate historical Diana reference. No arbitrary-contract audit or execution. |
| Agent | Deterministic reference planner, optional connected Groq/Ollama, public chat context, cancellation. No perpetual hosted autonomous agent. |
| Concordium | Native CIS-8004 #1599 and finalized immutable card anchor; current verifier and optional review endorsement verification integrated. Registration is not a signature on every new review. [Anchor](../core/agent/concordium/anchor-observation.json). |
| Automated assessment | QCAI stages 1 and 2, 95/100 each, scoped to AuthorizationMessage.sol. [Reports](AUDIT.md). |
| Distribution | Irys Devnet, signed data items and path manifest; Arbitrum Sepolia funding credited; no backend. |

## Deployed addresses

Diana chain 9800; use the explorer's testnet selector if necessary.

| Deployment | Address |
|---|---|
| Public hub | [`0xb5478767e87401f9d7526696b38d92a02c057d43`](https://explore.qore.network/address/0xb5478767e87401f9d7526696b38d92a02c057d43) |
| Historical target | `0x37cc067155d284bcd7f1829d5a021ba8ca2aa914` |
| Historical controller | `0x6ea3e831c40f941691765e9e34c6e80f0bc948e3` |
| Independent Foundry target | `0xddcef468e8f399a132e8b8e38a7c91e0185ab606` |
| Independent Foundry controller | `0xdeeb27c1ec2876cc944df735a9d274156471edb7` |

The live hub creates targets dynamically; the historical references are not shared user workspaces. [Historical manifests](../contracts/deployments/diana/) preserve original evidence and source revisions.

## Irys release

- Source revision: `9d218c1fd7c1c8b9b0d7e4eefd003587f18b5ab5` (the later publisher corrections and documentation do not change the built application).
- Manifest: `GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD`.
- Payment chain: Arbitrum Sepolia 421614. [Credited deposit transaction](https://sepolia.arbiscan.io/tx/0x0637f0d16762a0bcda996c5bedf8b498775f0e658351e03bbfab25bd111d6f10).
- Build: 2,122,169 bytes, 12 files; 13 signed data items including the manifest. Gateway verification passed. Devnet retention is not guaranteed.
- `browserAcceptance: false` in the generated record is retained as issued by the verifier. The developer's reported functional page is not an exhaustive recorded wallet/CORS acceptance matrix.

## Reproducibility

Foundry 1.10.0, Solidity 0.8.39, forge-std 1.17.0, Bun 1.4.5, native Node 26.14.0 (Mise for local operators), pinned package locks. See [Verification](VERIFICATION.md). The publisher's final local gate reported 15 Python and 3 native Node tests passed; the residual low-severity legacy SDK advisory remains documented. CI results must be read from actual runs, not assumed from local results. Optional tests requiring uncommitted captured evidence may skip explicitly.

Earlier checkpoints, exact transactions and investigation details are preserved in [the historical current-state document](https://github.com/AndresChanchi/vigiver/blob/9923afc/docs/CURRENT_STATE.md) and committed evidence files. No original evidence is rewritten.
