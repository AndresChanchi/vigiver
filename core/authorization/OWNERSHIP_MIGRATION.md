# Controlled ownership migration preparation

Scope: the independently deployed Diana Authorization v1 instance in the
verified Foundry release manifest. No historical deployment coordinates are
used. The contract tests in `ControlledTargetMigration.t.sol` establish the
reviewed semantics of `transferOwnership(address)`, not current chain state.

## Preparation boundary

- Reconstruct the recorded Foundry investigation and its exact review using
  the existing evidence validator and bounded review session.
- Require the initial MVP state (parameter 10, epoch 1, application nonce 0,
  original executor as owner, and the configured eligible keys). Reject any
  changed state or older/conflicting anchor. The newly captured evidence is
  retained separately from the original review.
- Encode only the known ownership transfer to the pinned controller. The CLI
  independently compares calldata with Foundry Cast before RPC access.
- Simulate via `eth_call` from the observed owner at the new, fixed block,
  with zero value and the existing 200000-gas read budget. Require the exact
  empty return and recheck the block and chain after simulation. The gas
  budget is not a broadcast gas estimate.
- Return a committed plan and expected postconditions, not a receipt. The
  ownership transfer is irreversible within v1; the plan cannot establish
  final state, native admission, actual signer possession, current Concordium
  attribution, or permission to execute. The original signed review remains
  separately verifiable. Reverify the exact endorsement and refresh current
  chain state before any later user-approved execution. No automatic signing,
  key access, native window opening or broadcasting is implemented here.

## Local acceptance

From the repository root, using the existing captured evidence and review:

```bash
bun test core/authorization/ownership-migration.test.ts
bun core/authorization/ownership-migration.cli.ts --prepare \
  "$FOUNDRY_REVIEW_DIR/evidence.json" "$FOUNDRY_REVIEW_DIR/review.json" \
  "$FOUNDRY_REVIEW_DIR/migration-plan.json"
```

The CLI requires Cast and a new output path. Keep the plan and fresh evidence
with the original investigation, review and endorsement. The resulting plan
is a read-only RPC observation, not an independent consensus proof. If the
state has changed, prepare a new review rather than updating the old evidence
or ignoring the mismatch. Never treat this simulation as a mined transaction.
