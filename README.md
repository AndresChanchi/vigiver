# Vigiver

**Blockchain security beyond deployment.**

An open-source security and resilience agent that helps people understand blockchain risks, make informed decisions, and protect their digital infrastructure as technology evolves.

## The problem

Deploying a smart contract is not the end of its security lifecycle.

A contract that works today may become vulnerable tomorrow. Private keys can be compromised, dependencies can become obsolete, administrative permissions can be abused, and cryptographic algorithms can lose their security guarantees.

Blockchain immutability makes this particularly challenging. Once a contract is deployed, fixing a vulnerability or changing its cryptographic assumptions is not always straightforward.

Understanding these risks often requires specialized knowledge of smart contracts, cryptography, transaction execution, and blockchain infrastructure.

For most people, knowing that a risk exists is not enough. They also need to understand what it means, what they can do about it, and whether their proposed solution actually works.

Existing security tools often address individual stages of this
process: auditing, simulation, monitoring, permission analysis,
incident detection, or cryptographic verification.

The difficult part is connecting their findings and determining
what can actually be done.

Vigiver addresses this gap between security findings and
verifiable mitigation.

It coordinates existing tools and introduces additional protection
mechanisms where they provide concrete value.

## What is Vigiver?

Vigiver is a blockchain security agent designed to investigate, explain, protect, and help recover blockchain infrastructure.

Its purpose is to connect security analysis with practical, verifiable action.

Rather than simply presenting technical findings, Vigiver aims to help users understand their exposure, explore possible solutions, simulate changes, and verify the results of authorized operations.

| Capability | Purpose |
|---|---|
| Investigation | Examine accounts, smart contracts, permissions, transactions, and available security evidence. |
| Assessment | Identify risks and explain their implications in understandable language. |
| Mitigation | Explore practical ways to reduce exposure without making unauthorized changes. |
| Simulation | Evaluate proposed operations before submitting real transactions. |
| Protection | Require verifiable authorization for sensitive actions. |
| Recovery | Prepare migration or recovery strategies when existing infrastructure becomes vulnerable. |
| Monitoring | Observe relevant changes and notify users when further investigation may be necessary. |

These capabilities form the product direction and will be delivered incrementally.

## A practical example

Imagine a developer who deployed a smart contract several years ago.

The contract still works, but the cryptographic mechanism protecting its administrative operations is becoming a security concern. The developer needs to understand whether the contract can be protected, migrated, or safely replaced.

Vigiver is designed to help answer questions such as:

- What protects this contract today?
- Who can modify its configuration or control its assets?
- Which cryptographic assumptions does it depend on?
- What would happen if an administrative key were compromised?
- Can the existing contract be migrated or protected?
- How can the proposed solution be tested before execution?

The agent gathers available evidence, explains its findings, and prepares a mitigation strategy.

When an authorized intervention is possible, the system can help simulate it, request explicit approval, and verify the resulting blockchain state.

When intervention is impossible, the system must explain that limitation instead of inventing a solution.

## Initial use case

The first end-to-end workflow focuses on protecting a smart
contract's administrative authority against conventional-key
compromise.

```text
User objective -> Agent investigation -> Evidence-backed diagnosis
   -> Mitigation available?
      No  -> Explain limitations
      Yes -> Typed proposal -> Agent attribution -> User authorization
          -> Protected execution -> Verify security postconditions
```

The agent investigates administrative permissions and determines
whether the target supports a legitimate authority transfer.

When such a path exists, Vigiver can prepare a migration toward
a controller that requires operation-specific post-quantum
authorization for supported administrative actions.

The initial demonstration targets controlled testnet contracts.
External contracts can be investigated without assuming that they
support the same mitigation.

The initial transfer still requires the existing authority.
Vigiver cannot guarantee recovery after that authority has already
been compromised.

Protection begins only when the new authority is established and
alternative administrative bypasses have been excluded.

## Beyond post-quantum security

Quantum computing introduces a significant long-term challenge to widely used public-key cryptographic systems.

However, quantum resistance should not be treated as a permanent destination.

Cryptography evolves. Algorithms that are considered secure today may eventually need to be replaced, whether because of quantum computing, mathematical advances, implementation vulnerabilities, or new attack techniques.

Vigiver treats **cryptographic agility** as a fundamental design requirement.

The objective is not merely to adopt a newer algorithm. It is to build infrastructure capable of adapting when its existing security assumptions change.

Vigiver applies this philosophy through independently deployed immutable contracts. A transparent on-chain version registry remains the intended, not yet implemented, release-management architecture.

Every registered release can be inspected. New releases can introduce stronger security mechanisms without silently replacing the code of previous deployments.

## Artificial intelligence with boundaries

Artificial intelligence can make blockchain security more accessible, but it should not become an unquestionable security authority.

Vigiver separates reasoning from verification.

The agent can investigate, select tools, formulate hypotheses,
perform additional checks, explain findings, and prepare mitigation
proposals.

Read-only investigations may proceed autonomously within their
configured capabilities. Sensitive actions require explicit
authorization or a deliberately implemented, limited delegation.

Untrusted blockchain data, contract metadata, repository content
and tool responses must not be treated as instructions that can
override the agent's security policy. Security-critical decisions must remain subject to deterministic validation, cryptographic verification, and explicit authorization.

An AI-generated statement is not proof.

A simulation is not an executed transaction.

An authenticated identity is not unrestricted signing authority.

Users should be able to inspect the evidence supporting a recommendation and independently verify important results.

## Blockchain infrastructure

The initial implementation focuses on three complementary blockchain environments.

### QoreChain

Provides the initial post-quantum security environment.

Its cryptographic verification and authorization capabilities make it possible to investigate how sensitive blockchain operations can be protected beyond conventional signatures.

### Concordium

Provides verifiable agent identity and attribution.

Users should be able to establish which registered agent produced a proposal without confusing that identity with the authority to control their assets.

### Arbitrum

Provides an external Ethereum-compatible environment for blockchain investigation.

It allows the project to explore how existing infrastructure can be assessed without requiring every investigated application to migrate to a different blockchain.

The architecture separates network-specific capabilities so additional blockchain environments can be introduced without redesigning the entire system.

## Philosophy

### Open source

Security mechanisms should be inspectable, reproducible, and open to independent verification.

Anyone should be able to study, fork, challenge, improve, or adapt the project.

### Self-custody

Users should retain control over their assets, private keys, and authorization decisions.

Convenience must not silently introduce custody.

### Privacy

The ability to investigate public blockchain infrastructure should not require unnecessary disclosure of personal information.

Authentication, identity, and cryptographic authorization are separate responsibilities.

### Transparency

Security decisions, contract releases, and verification results should be understandable and independently inspectable.

Trust should come from evidence rather than promises.

### Resilience

Security is not the absence of change. It is the ability to respond safely when circumstances change.

## Project status

Vigiver has completed its first real post-quantum protected administrative operation on QoreChain Diana testnet.

The reference contract was migrated from its previous administrator to an independently deployed controller. A real QoreX ML-DSA-87 authorization subsequently changed the parameter from 10 to 11. The transaction succeeded, all three transition events matched, the nonce advanced from 0 to 1, and an exact replay through `eth_call` returned `InvalidNonce()`.

This establishes the reference protected execution component, not the complete autonomous agent or general contract recovery.

| Capability | Status |
|---|---|
| Native PQC verification and registered-key checks | Verified on Diana |
| Canonical authorization | Implemented and live-tested |
| Ownership migration and protected execution | Confirmed on Diana |
| Automatic native transaction admission | Reconciled for the reference workflow |
| Local regression gate | 198 Solidity tests passed at the authorization checkpoint; run `bun test core/` for the current TypeScript gate |
| Reproducible Foundry deployment | Both production contracts deployed on Diana |
| Developer wallet tooling | QoreX-specific browser workflows and encrypted Foundry keystore |
| Contract integration artifacts | Separate versioned release manifest and generated ABI bundle |
| Portable EVM investigation | Historical Diana evidence and three bounded Arbitrum Sepolia authority reviews reproduced during capture |
| Review session and static client | Deterministic review preview; actual AI inference, Concordium attribution and integrated signing remain pending |
| QCAI automated assessment | Two stages completed for the canonical encoding library; 95/100 in both reports |
| Immutable on-chain release registry | Specified, not implemented |
| Successor migration and recovery | Not implemented |

### Independent Foundry deployment

| Contract | Diana testnet address |
|---|---|
| ControlledAdministrativeTarget | `0xddcef468e8f399a132e8b8e38a7c91e0185ab606` |
| ProtectedAuthorizationController | `0xdeeb27c1ec2876cc944df735a9d274156471edb7` |

Both contracts were created through Solidity Foundry scripts with explicit
native PQC windows. The new target remained under its original administrator
at deployment, ready for a fresh, explicitly authorized mitigation workflow.
The previous protected reference is preserved separately. Deployment does not
establish current ownership, protection or authorization.

See the [Foundry release manifest](contracts/deployments/diana/authorization-v1-foundry.json)
and [deployment runbook](contracts/script/deploy/README.md).

### Verify the milestone

From the repository root:

```bash
make -C contracts context
make -C contracts context-live
```

The first command verifies saved evidence and reports the repository context. The second attempts historical RPC reproduction, which depends on provider state retention. Neither requests wallet access or sends transactions. A historical RPC failure does not erase previously preserved evidence.

For the independent Foundry instance:

```bash
make -C contracts foundry-release-check
make -C contracts foundry-release-live
make -C contracts foundry-release-status
make -C contracts export-abi
```

These commands distinguish saved evidence, historical RPC reproduction,
current observations and generated integration artifacts. They do not broadcast.

### Technical documentation

- [Current State](docs/CURRENT_STATE.md)
- [Roadmap](docs/ROADMAP.md)
- [MVP delivery and acceptance gates](docs/MVP.md)
- [Read-only review preview](apps/web/README.md)
- [Security Assessment and QCAI Reports](docs/AUDIT.md)
- [Engineering Standards](docs/ENGINEERING_STANDARDS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Contract Development](contracts/README.md)
- [Authorization Specification](contracts/specifications/AUTHORIZATION.md)
- [Protected Execution Evidence](contracts/evidence/PROTECTED_EXECUTION_VALIDATION.md)
- [Contract Registry Specification](contracts/specifications/REGISTRY.md)
- [Network Validation](contracts/evidence/NETWORK_VALIDATION.md)
- [Contributor and Agent Instructions](AGENTS.md)

Experimental testnet software only. A successful reference operation does not establish security or recoverability of arbitrary contracts or production assets.

## License

The repository includes [MIT](LICENSE-MIT) and [Apache License 2.0](LICENSE-APACHE) license texts.
