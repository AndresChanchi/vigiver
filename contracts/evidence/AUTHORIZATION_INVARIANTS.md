# Authorization v1 stateful invariants

## Baseline

Repository revision:

`14be40773889287128ff4aaf3a238cf11f80cce0`

## Test architecture

The authorization handler maintains an independent reference
model of committed controller and target state.

Expected transitions are derived from modeled state rather
than copied from the controller's resulting storage.

Unexpected outcomes and state mismatches fail the campaign.

Native precompile responses are mocked. Verification rejects
by default and transient approvals are cleared between
authorization attempts.

## Campaigns

| Campaign | Scope |
|---|---|
| Active | Valid transitions and adversarial authorization attempts |
| Revocation | Irreversible terminal controller state |
| Rotation | Persistent simulated native key rotation |

Lifecycle operations include pending authorizations, delayed
submission, expiration, replay, policy invalidation and
consensus-time advancement.

## Final local validation

| Check | Result |
|---|---|
| Handler deterministic tests | 16 passed |
| Default profile | 179 passed |
| CI profile | 179 passed |
| Deep profile | 179 passed |
| Stateful campaigns | 3 |
| Static analysis | No unsuppressed warnings |

All three profiles completed without failed or skipped tests.

## Observed initial stateful campaign

| Campaign | Runs | Calls | Unexpected reverts | Discards |
|---|---:|---:|---:|---:|
| Active | 128 | 8192 | 0 | 0 |
| Revocation | 128 | 8192 | 0 | 0 |
| Rotation | 128 | 8192 | 0 | 0 |

Every configured operation selector was exercised.

Selector coverage does not establish complete branch coverage.

## Directed mutation testing

Seed: `0x27`.

| Mutation | Result | Reduced sequence |
|---|---|---|
| Nonce consumption removed | Detected | 2 calls |
| Epoch validation removed | Detected | 2 calls |
| Revocation persistence removed | Detected | 1 call |
| Expected state validation removed | Detected | 1 call |

The original classifier incorrectly marked invariant failures
as invalid because Foundry prints multiline counterexamples.

Compilation results, exit codes, counterexamples and failure
reasons were subsequently reviewed.

The epoch defect was additionally isolated by testing an
obsolete epoch with otherwise valid authorization conditions.

## Remaining validation boundaries

- Native cryptographic verification is mocked.
- Native key rotation has not been exercised on-chain.
- The handler tracks one pending proposal at a time.
- Successful selector execution does not establish every branch
  or lifecycle transition was exercised.
- Adversarial target behavior remains covered by deterministic
  controller tests rather than this stateful campaign.
- Atomic executor composition and gas exhaustion require
  separate validation.
- Native admission, window accounting and real execution costs
  require live Diana integration tests.

These campaigns are empirical security evidence, not formal
verification or a production security guarantee.
