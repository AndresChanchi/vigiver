# Use of AI, according to ChatGPT :D

Vigiver was developed using an AI-assisted, human-directed engineering workflow. AI was used both during development and as an optional component of the application.

## AI-assisted development

ChatGPT supported architecture exploration, protocol research, implementation drafts, test design, debugging, security analysis, deployment tooling, documentation, and interface iteration.

The developer directed the project scope, reviewed proposed changes, executed tests and deployment commands, controlled signing keys, and approved repository changes. AI-generated suggestions were treated as candidates for verification rather than authoritative results.

QoreChain's QCAI was used as part of the smart-contract review process. Automated review complements testing and does not constitute a formal security audit.

## AI in the application

Vigiver separates investigation and interpretation from authorization and execution. Its agent-assisted workflow uses structured observations and reproducible evidence to support security recommendations. Users can optionally consult external AI services through the supported assistant workflows, including bring-your-own-key integration.

AI recommendations do not grant execution authority. Protected operations require explicit user approval and the applicable cryptographic and contract-level checks. Agent identity and transaction authorization are separate responsibilities.

## Verification and limitations

- Test-driven development, regression tests, fuzzing, and invariant testing support the implementation.
- On-chain observations, deployment records, and published artifact hashes provide independently inspectable evidence.
- Private signing keys and keystore passwords are not supplied to AI assistants.
- AI output may be incorrect or incomplete; neither an AI recommendation nor an automated review guarantees security.
- The MVP operates in testnet environments and is not a production security guarantee.

## References

- [Project overview](README.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Agent integration](docs/AGENT_INTEGRATION.md)
- [Verification guide](docs/VERIFICATION.md)
- [Contract development](contracts/README.md)
- [GitHub Actions](https://github.com/AndresChanchi/vigiver/actions)
