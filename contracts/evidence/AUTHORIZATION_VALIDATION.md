# Authorization v1 validation

> Historical validation baseline.
> Subsequent stateful campaigns are documented in
> [Authorization Invariants](AUTHORIZATION_INVARIANTS.md).

## Scope

Validation recorded on 2026-11-28.

Baseline repository revision:

`14e25a4148babbd8e57b5f64f1f9d23970d77ee9`

The CEI candidate was evaluated locally before incorporation.

## Toolchain

- Foundry 1.10.0.
- Foundry commit: `083e22994195d6a7e3ad3104d0b57f478c9b9062`.
- Solidity 0.8.39.
- EVM target: Prague.
- Soldeer 0.12.1.

## Local execution evidence

| Check | Observed result |
|---|---|
| Controller suite | 70 passed |
| Administrative target suite | 15 passed |
| Ownership migration suite | 7 passed |
| Complete CEI candidate local suite | 160 passed |
| Suites | 9 |
| Failed or skipped candidate tests | 0 |
| Directed mutation baseline | 11 passed |
| Directed mutation scenarios | 12 detected |
| Surviving mutation scenarios | 0 |
| Invalid mutation executions | 0 |

Mutation scenarios M03 and M12 introduce the same nonce defect
and exercise different deterministic tests.

The campaign covers reentrancy, nonce consumption, mandatory
postconditions, event integrity, validity boundaries, signed
native value and target access control.

These are local tests using mocked native precompile responses.
They do not establish live application execution on Diana.

## Final pre-exception quality gates

| Check | Observed result |
|---|---|
| Default profile | 160 passed |
| CI profile | 160 passed |
| Deep profile | 160 passed |
| TypeScript compatibility | 20 passed |
| TypeScript assertions | 47 |
| Fuzz properties | 19 |
| Deep runs per fuzz property | 10000 |
| Total deep fuzz runs | 190000 |

All three Solidity profiles completed without failed or skipped
tests. These campaigns do not include stateful controller
invariants.

## Event ordering and atomicity

The CEI candidate emits controller transition events before
the mutable target interaction while preserving the reentrancy
boundary and mandatory postconditions.

Deterministic tests cover failed target execution, incorrect
parameter postconditions and incorrect ownership postconditions.

The tested reverted controller calls leave no committed logs
and do not consume the contractual authorization nonce.

The composed successful event sequence is:

1. AuthorizationExecuted.
2. ParameterChanged.
3. ParameterUpdated.

Consumers must verify the emitting contract and resulting state.

## Diana consensus time observation

Network: `qorechain-diana`.

EVM chain ID: `9800`.

Reported CometBFT version: `0.38.26`.

| Observation | Value |
|---|---|
| Block height | 10933647 |
| Native block time | 2026-11-28T22:06:34.335259791Z |
| Native time in whole seconds | 1795903594 |
| EVM block timestamp | 1795903594 |
| EVM TIMESTAMP opcode | 1795903594 |
| EVM NUMBER opcode | 10933647 |
| Observed timestamp difference | 0 seconds |

EVM block hash:

`0x84952b59e655dec4a12b3beca3eb7ef3bbe4e00ce40cca6bc5f929b094a5f0c8`

Deployless execution-context probe:

`0x436000524260205260406000f3`

This creation bytecode returns the block number and timestamp
as two 32-byte unsigned integers.

The observation establishes correspondence at one queried block.
It does not independently authenticate the RPC data or establish
a universal wall-clock accuracy bound.

Upstream CometBFT v0.38.26 validates block timestamps against
the weighted median of the preceding commit's vote timestamps.

The node's reported version does not establish that the
deployed implementation is identical to upstream.

## Static analysis

The CEI candidate removed both reentrancy-events diagnostics
without adding lint exclusions.

### AUTH-TIME-001: Consensus-time validity

Status: accepted residual risk for Authorization v1.

The inclusive start and exclusive end of the signed validity
interval intentionally depend on EVM consensus time.

A single line-local block-timestamp exception covers both
comparisons. No global lint exclusion is introduced.

The exception preserves the executable authorization logic.

Justification:

- Consensus time is the protocol-defined time reference.
- Both validity boundaries have deterministic regression tests.
- Directed mutation scenarios M07 and M08 were detected.
- Native and EVM timestamps matched at the observed Diana block.
- Block height is not equivalent to elapsed time.
- An external time oracle would introduce additional trust assumptions.

Residual risk:

Consensus time and transaction inclusion do not guarantee
precise elapsed wall-clock time. An observation at one block
does not establish a network-wide timestamp accuracy bound.

Reassessment is required if the consensus implementation,
supported network or authorization validity semantics change.

Reference:

https://getfoundry.sh/forge/linting/block-timestamp

## Remaining limitations

- Ownership migration is immediate and can be irreversible.
- A revoked controller cannot be reactivated.
- Outbound ownership migration is not implemented.
- Native key synchronization remains disabled.
- General callback-capable targets require separate security review.
- Intermediate read-only observations are not committed evidence.
- Native execution and authorization window behavior require live tests.
- Stateful controller invariant campaigns remain pending.
- Local test success is not a production security guarantee.

## References

- [Authorization specification](../specifications/AUTHORIZATION.md)
- [Foundry timestamp detector](https://github.com/foundry-rs/foundry/blob/083e22994195d6a7e3ad3104d0b57f478c9b9062/crates/lint/src/sol/low/block_timestamp.rs)
- [CometBFT v0.38.26 block validation](https://github.com/cometbft/cometbft/blob/v0.38.26/state/validation.go)
- [CometBFT v0.38.26 median time](https://github.com/cometbft/cometbft/blob/v0.38.26/state/state.go)
- [EIP-140: REVERT](https://eips.ethereum.org/EIPS/eip-140)
- [QoreChain EVM authorization windows](https://docs.qorechain.io/developer-guide/evm-window-reference/)
