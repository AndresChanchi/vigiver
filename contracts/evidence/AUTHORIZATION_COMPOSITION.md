# Authorization v1 execution composition

## Baseline

Repository revision:

`c1084543359116b8ef4b18b2dbc51f08a9c7d6c0`

Production contracts remain unchanged.

The contractual executor is a test-only harness, not a
production batching protocol.

## Execution semantics

Each operation retains its own signed envelope, authorization
nonce, policy epoch, executor binding and state commitment.

An atomic executor propagates operation failures and reverts
all state changes and logs within its reverted call.

A best-effort executor may catch a subsequent failure and
preserve earlier successful operations.

Irreversible revocation applies to committed state, not to
intermediate state within a subsequently reverted call.

Individual authorizations do not establish cryptographic
consent to an indivisible batch.

## Resource validation

Three deterministic resource tests confirmed OutOfGas in
the local EVM execution traces.

| Scenario | Observed result |
|---|---|
| Single call with insufficient gas | No authorization consumed |
| Atomic batch with insufficient second-call gas | Complete rollback |
| Caught second-call gas failure | First transition preserved |

An empty failure response alone does not identify OutOfGas.

The tested call gas budgets are local test inputs, not
recommended production transaction gas limits.

The requested forwarded gas may also be constrained by
the EVM call gas rules.

## Local resource profile

| Measurement | Observed value |
|---|---:|
| Signature bytes | 4627 |
| Single controller calldata bytes | 5188 |
| Two-operation batch calldata bytes | 10436 |
| Sparse batch nonzero bytes | 352 |
| Dense batch nonzero bytes | 9604 |
| Sparse EIP-7623 reference gas floor | 135920 |
| Dense EIP-7623 reference gas floor | 413480 |
| Local atomic call gas delta | 643440 |

The sparse and dense signatures are synthetic fixtures.
Native cryptographic verification is mocked.

The measured call gas delta is not a transaction receipt's
gasUsed value and does not establish live PQC verification cost.

The EIP-7623 calculation is an Ethereum reference, not a
verified Diana fee rule or an additive execution surcharge.

## Frontend integration requirements

- Preserve the exact approved authorization bytes.
- Predict sequential state commitments before signing a batch.
- Reconcile pending proposals after nonce consumption.
- Distinguish direct callers from contractual executors.
- Verify operation-level outcomes, not only transaction status.
- Confirm revocation only after the resulting state is committed.
- Re-evaluate authorization eligibility before retrying.
- Separate EVM rollback from native admission and fee accounting.

The test executor permits public submission of individually
authorized operations. Its address identifies the immediate
controller caller, not necessarily the outer transaction sender.

Production executor identity and submission policy require
independent design and review.

## Final local validation

| Check | Result |
|---|---|
| Composition tests | 19 passed |
| Default profile | 198 passed |
| CI profile | 198 passed |
| Deep profile | 198 passed |
| TypeScript compatibility | 20 passed |
| Unsuppressed lint warnings | 0 |
| Production contract modifications | 0 |

## Remaining validation boundaries

- Real native ML-DSA verification costs.
- Native transaction admission and authorization windows.
- Gas and fee accounting under effective Diana rules.
- Independent transaction inclusion and network concurrency.
- Production batch consent and executor architecture.
- Cross-VM and cross-chain transaction semantics.

This evidence does not establish arbitrary-length batching,
cross-chain atomicity or production readiness.

## References

- [Authorization specification](../specifications/AUTHORIZATION.md)
- [EIP-140: REVERT](https://eips.ethereum.org/EIPS/eip-140)
- [EIP-150: Gas cost changes](https://eips.ethereum.org/EIPS/eip-150)
- [EIP-7623: Increase calldata cost](https://eips.ethereum.org/EIPS/eip-7623)
