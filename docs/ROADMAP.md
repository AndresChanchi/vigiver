# Roadmap — cryptographic resilience beyond deployment

The 2026 hackathon MVP is published on testnet. A system that survives changes in its cryptography needs investigation, a safe transition path, explicit authority and evidence of the result. The direction is technology-agnostic; each new integration needs its own evidence and safety constraints.

| Horizon | Scope |
|---|---|
| **Delivered foundation** | Canonical authorization, native PQ verification, reference execution, permissionless sandbox, bounded investigation, registered agent identity, optional model interpretation and static Irys release. |
| **Next: stronger investigation** | More chain adapters, user-selected addresses in the browser, proxy and effective permission analysis, richer evidence and independently verifiable observations. |
| **Next: safe evolution** | Immutable release registry, supported successor migrations, key rotation/recovery designs with explicit threat models, formal verification of critical invariants. |
| **Later: accountable agents** | Persistent opt-in monitoring, authenticated services and bounded recommendations across systems; explicit attribution and delegation policies. Payments and automated actions need separate acceptance criteria. |
| **Beyond chains** | Experimental research into legacy signatures, certificates, software supply chains and encrypted data, even where no blockchain is involved. Protocol-level quantum resistance does not automatically repair old applications. |

A deployed reference, interface or simulation is not proof of a completed new capability. The existing protected workspace cannot recover without its admitted key; no general production mitigation or universal PQ guarantee is offered. See [Current state](CURRENT_STATE.md), [architecture](ARCHITECTURE.md) and [ADR 0001](adr/0001-immutable-contract-registry.md).

The [development roadmap before release](https://github.com/AndresChanchi/vigiver/blob/9923afc/docs/ROADMAP.md) remains in Git history.
