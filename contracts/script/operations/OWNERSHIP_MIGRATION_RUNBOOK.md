# Diana Foundry ownership migration — local operator

The only supported transition is the active Authorization v1 target's
`transferOwnership(controller)` at its initial reviewed state. It is
irreversible within v1: the controller provides no onward ownership transfer
or recovery. This is separate from the future `controller.execute()` PQC
application authorization. No new contract or protocol is introduced.

From the repository root, retain the existing `evidence.json`, `review.json`,
and `endorsement.json` together in the local review directory outside Git.
Use the existing encrypted Foundry account `vigiver-diana` and the verified
coin-60 native counterpart of the manifest deployer. Do not export keys or
pass passwords in command arguments. `VIGIVER_CONCORDIUM_RPC_IP` is optional
and must be explicitly verified if used.

Open a QoreX native EVM window manually for the manifest deployer, with
exactly one transaction, target-only restriction to
`0xddcef468e8f399a132e8b8e38a7c91e0185ab606`, 1000 blocks, and a cap of
100000 uqor (0.1 QOR). Never allow arbitrary destinations. The wrapper
requires at least 100 blocks remaining, the exact unused cap and a sufficient
balance. The conservative gas limit is the estimate multiplied by 130%,
capped at 200000. Fee cap is 250 gwei and priority cap is 12.5 gwei (the
existing deployment fee policy). A read simulation budget is not a gas estimate.
Native opening fees are separate. If estimation or the scoped window is
unavailable, stop rather than weakening the limits.

```bash
make -C contracts foundry-release-check
python3 -m unittest discover -s contracts/script/verification -p test_diana_migrate.py -v
python3 contracts/script/operations/diana-migrate.py preflight "$FOUNDRY_REVIEW_DIR"
```

The preflight verifies the exact signed review using the existing Concordium
verifier, reconstructs and refreshes state through the commit 82 CLI, compares
Cast calldata, checks EVM nonce, fees and native admission. It does not access
a keystore, sign or send. Commit and review the implementation before any
broadcast. The local command below repeats preflight and requires the exact
interactive approval `MIGRATE FOUNDRY V1`. It verifies the encrypted account
address, refreshes the simulation again, checks nonce and window, and creates
an exclusive journal before invoking Cast once. Foundry prompts for the key.
There is no automatic opening of a native window or automatic retry.

```bash
python3 contracts/script/operations/diana-migrate.py broadcast "$FOUNDRY_REVIEW_DIR"
```

If submission is interrupted or ambiguous, do not remove the journal or
retry. Inspect the sender sequence, chain state and native window to locate
the transaction; preserve the journal. After inclusion, verify the recorded
hash read-only, without opening another window first:

```bash
TX_HASH="$(jq -r .transactionHash "$FOUNDRY_REVIEW_DIR/migration-execution/transaction-hash.json")"
python3 contracts/script/operations/diana-migrate.py verify "$FOUNDRY_REVIEW_DIR" "$TX_HASH"
```

The verifier reuses the native admission verifier, checks the exact mined
transaction and ownership event, compiled runtimes, target/controller state
and independently ABI-encodes the target-state commitment with Cast. The
consumed window must still be observable with the expected scope; a later
window could make this check unavailable. No protected parameter operation is
claimed. All evidence stays outside Git until reviewed for publication.
RPC observations are not independently authenticated consensus proofs.
Preflight is not atomic with transaction inclusion: changes before mining
remain possible; verified receipt and postconditions are essential. The
native admission verifier checks opening and use events; destination scope
is checked against the current node-reported window, not a consensus proof.
The wrapper's offline tests cover validators, not real key access or RPC writes.
