<p align="center"><img src="apps/web/product/src/vigiver-mark.svg" width="76" alt="Vigiver mark"></p>

# Vigiver

**Security assumptions change. Stay in control.**

[![Verification CI](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml)

**[Live demo (testnet)](https://gateway.irys.xyz/GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD/)** · [Demo video (link pending)](https://www.youtube.com/) · [Verification runs](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml) · [Security assessment](docs/AUDIT.md)

Digital systems outlive their original security assumptions. A key, signature scheme or administrative policy that works today may fail tomorrow. Quantum computing is one example. Updating the infrastructure underneath a system does not automatically fix every older account, contract or application that depends on it.

Vigiver connects investigation with verifiable action: understand who controls a system, evaluate a safer authorization path, explicitly approve an operation and check what actually happened. AI helps interpret evidence; it does not decide who can sign or execute.

## Try the MVP

| Experience | What you can do |
|---|---|
| **Migration** | Connect a funded, registered QoreX Diana testnet wallet; create your own isolated practice workspace, migrate its administrative control to post-quantum authorization, perform a protected change and explicitly return control. |
| **Investigation** | Review curated contract-control evidence without a wallet, using deterministic analysis, your own model or an external chat. |
| **Agent identity** | Inspect Vigiver's registered identity and exact public Agent Card; verify an existing operator-endorsed review separately. |

The browser application is static, bilingual and self-custodial: no project-operated backend or shared signing secret. The published files are content-addressed and checked against their SHA-256 inventory. See the [release record](deployments/irys/testnet-v1.json).

## Complementary infrastructure

| Network or service | Responsibility |
|---|---|
| QoreChain Diana | Native ML-DSA-87 verification, registered-key checks and testnet transaction admission. [Public sandbox](contracts/deployments/diana/public-resilience-sandbox-v1.json) · [Reference execution](contracts/evidence/PROTECTED_EXECUTION_VALIDATION.md) |
| Concordium Testnet | Persistent agent identity, CIS-8004 #1599. [Finalized anchor](core/agent/concordium/anchor-observation.json) · [Attribution](docs/CONCORDIUM_ATTRIBUTION.md) |
| Arbitrum Sepolia | Read-only investigation of selected external contracts; payment network for the Irys Devnet release. |
| Irys Devnet | Immutable static distribution for the demo, with a path manifest. Devnet retention is not guaranteed. |

The long-term goal is cryptographic agility across chains and eventually conventional systems, not dependence on a single chain or algorithm.

## Verify the work

[GitHub Actions](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml) publishes actual test results for the checked-out revision. The checks cover Solidity (including extended fuzz/invariant campaigns), evidence reconstruction, TypeScript core, frontend, and the deployment/identity operators. [Manual live RPC checks](https://github.com/AndresChanchi/vigiver/actions/workflows/live-evidence.yml) are separate from local regression tests. See [CI and reproducibility](docs/VERIFICATION.md).

| Explore | Documentation |
|---|---|
| Architecture and trust boundaries | [Architecture](docs/ARCHITECTURE.md) · [Current state](docs/CURRENT_STATE.md) |
| Contract development | [Contracts](contracts/README.md) · [Deployment](contracts/script/deploy/README.md) |
| Frontend and user workflows | [Web](apps/web/README.md) |
| Investigation and agent | [Investigation](core/investigation/README.md) · [Agent](core/agent/README.md) |
| Publication | [Irys operator](tools/irys-publisher/README.md) |
| Scope and future direction | [MVP](docs/MVP.md) · [Roadmap](docs/ROADMAP.md) · [Security](SECURITY.md) |

**Testnet research prototype.** The workspace demonstrates a limited authorization migration, not a migration of all wallet funds or keys, arbitrary contract remediation, or a production security guarantee. Recovery from a lost admitted PQ key and persistent autonomous monitoring remain future research.

[Contributing](CONTRIBUTING.md) · [MIT](LICENSE-MIT) · [Apache-2.0](LICENSE-APACHE)
