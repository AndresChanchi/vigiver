# Reproducible Vigiver deployment

## Scope

Deploy Authorization v1 on QoreChain Diana using Foundry.

The historical browser deployment remains preserved as
experimental validation. This workflow does not overwrite
its addresses, manifests or evidence.

## Toolchain

- Foundry 1.10.0
- Solidity 0.8.39
- Prague EVM
- Optimizer: 200 runs
- forge-std 1.17.0
- Dependencies restored through Soldeer

## Deployment stages

DeployVigiver exposes two local-test entry points and two remote Diana entry points (below):

1. runTarget(address,address,bytes32,uint256)
2. runController(address,address,bytes32,address,uint256)

Each stage prepares exactly one contract creation transaction.

The deployer and authority are distinct, explicitly selected
accounts. Both must have eligible registered PQC keys.
The authority key must match the reviewed SHA-256 commitment.

The target runtime is compared against the locally compiled
runtime bytecode. The controller must bind the expected target,
authority and initial policy configuration.

Ownership migration is a separate operation.

## Security boundaries

- Diana testnet only: EVM chain ID 9800.
- No private keys or mnemonics in source or deployment arguments.
- No automatic signing, ownership migration or revocation.
- No FFI or additional filesystem permissions.
- Simulate before broadcasting.
- Native PQC admission and application authorization are separate.
- A failed or ambiguous broadcast must be reconciled before retrying.

Foundry simulations do not guarantee that external state remains
unchanged before inclusion. Recheck mined receipts, runtime
bytecode, immutable values, key commitments and initial state
before accepting a deployment.

A controller deployment alone does not protect its target.

Native admission requires an explicitly opened PQC window.
The EVM transaction is signed through an encrypted Foundry keystore.
Live broadcast remains subject to independent verification.

## Local verification

From contracts/:

    forge test --match-contract DeployVigiverTest -vv
    make check
    make deep

## Release evidence

Record new deployments under deployments/diana/ without replacing
the historical authorization-v1 manifest.

Preserve the source revision, compiler configuration, constructor
arguments, transaction hashes, block anchors, runtime commitments
and independently observed postconditions.

Never publish signing credentials or unused live authorizations.


## Diana execution adapter

Foundry's standard local EVM does not implement QoreChain's
native PQC precompiles.

DianaPreflight queries the real node through vm.rpc using
eth_call at the local fork's block. Account-specific responses
are replayed through vm.mockCall exclusively during local
script execution.

The existing production key registry validates the returned
ABI encoding, algorithm, registration, possession and key
commitment without modification.

The remote node also executes the exact contract creation
bytecode. The script compares the resulting runtime against
the original locally executed constructor.

The adapter is never deployed.

### Diana entry points

- runTargetDiana(address,address,bytes32,uint256)
- runControllerDiana(address,address,bytes32,address,uint256)

Each entry point prepares exactly one creation transaction.

### Foundry execution modes

The administrative target supports conventional script
execution and secondary local transaction simulation.

The protected controller requires adaptation because its
constructor invokes a QoreChain native precompile.

The --skip-simulation option skips secondary local transaction
simulation, not initial Solidity script execution.

With an unfixed transaction gas limit, Foundry can estimate
gas through the real RPC during broadcast.

A skipped-simulation dry run may report a zero or unset gas
limit. This does not establish that remote gas estimation
has already succeeded.

### Native authorization window

Open the window before final script execution because the
native opening transaction advances the account sequence.

Use an explicitly selected account, a bounded spending cap,
one transaction per deployment stage, and no recipient
restriction for contract creation.

Validate the available budget against the transaction gas
estimate and maximum fee.

Never automatically retry an ambiguous broadcast.

### Generated artifacts

Foundry persists dry-run transactions under:

    broadcast/DeployVigiver.s.sol/9800/dry-run/

The target entry point produces:

    runTargetDiana-latest.json

A dry-run transaction has no confirmed transaction hash or
mined receipt. Its predicted contract address is not an
accepted deployment address.

Broadcast artifacts must be reconciled with the real chain
before recording a versioned deployment manifest.

Never commit sensitive Foundry cache artifacts.

### Validation observations

Using Foundry 1.10.0 and Solidity 0.8.39:

- Original deployment tests: 11 passed.
- Diana adapter tests: 11 passed.
- Target script dry run: successful.
- Target script with skipped secondary simulation: successful.
- Target remote/local runtime comparison: successful.
- Target runtime length: 559 bytes.
- Target runtime Keccak-256:
  0x5f5cd75efc0493156df1f4e58189f1471b877a78c64703d02173c2b869a9bd2b
- Foundry classified the prepared transaction as CREATE
  with exactArtifactMatch enabled.
- Both adapter-based broadcasts succeeded through forge script.
- Runtime and constructor state verified for both contracts.
- Native admission reconciled through the release verifier.
- New instance ownership migration was not performed at deployment.

### Trust boundaries

Remote RPC observations are not independently authenticated
consensus proofs.

Local replay cannot guarantee that external state remains
unchanged before transaction inclusion.

Runtime equality alone does not establish storage state.
Verify receipts, immutable configuration, owner, policy
state and key commitments independently after mining.

Production contracts and constructor validation remain intact.

### References

https://github.com/qorechain/qorechain-asset-kit

https://github.com/foundry-rs/foundry/tree/083e22994195d6a7e3ad3104d0b57f478c9b9062/crates/script/src

## Recorded Foundry release — 2026-11-30

| Contract | Address | Block |
|---|---|---:|
| ControlledAdministrativeTarget | `0xddcef468e8f399a132e8b8e38a7c91e0185ab606` | 11057993 |
| ProtectedAuthorizationController | `0xdeeb27c1ec2876cc944df735a9d274156471edb7` | 11058405 |

Deployment revision: `c5e5bdf406e3a4fe91c853fd25be57440098ab8f`.
Combined EVM receipt fees: 0.2408526 QOR, excluding native opening costs.
See [release manifest](../../deployments/diana/authorization-v1-foundry.json).

## Operational runbook

From `contracts/`, for a NEW reviewed deployment, export the public
`DEPLOYER`, `AUTHORITY`, `AUTHORITY_KEY_HASH`, `NATIVE_ACCOUNT`, and for
controller creation `TARGET`. `KEYSTORE` defaults to `vigiver-diana`;
`INITIAL_PARAMETER` defaults to `10`. Use a dedicated testnet signer and
an encrypted Foundry keystore imported interactively. Do not pass secrets
or a keystore password in arguments or commit them.

```bash
make deployment-test
make deployment-tool-test
make diana-deploy-dry-run STAGE=target
```

Open the matching coin-60 native QoreX window manually. For each stage:

| Setting | Target | Controller |
|---|---:|---:|
| Blocks | 1000 | 1000 |
| Maximum transactions | 1 | 1 |
| Spending cap (QOR) | 1 | 2 |

Allow any contract, with no destination restriction. This grants a bounded
classical EVM admission window, not a PQC application authorization.
Only after reviewing the operation:

```bash
make diana-deploy STAGE=target
```

Independently verify the mined creation, runtime, event and owner before
setting `TARGET` to the new address. Prepare controller creation with
`make diana-deploy-dry-run STAGE=controller`. Open a new window and use
`make diana-deploy STAGE=controller` only after explicit approval.

The wrapper estimates a conservative fee budget; actual mined fee fields
and native events are authoritative. The wrapper is locally tested; the
recorded creations were executed directly through the underlying Solidity
scripts before this wrapper was introduced. Never auto-retry ambiguous
broadcasts. Reconcile receipts, nonce and native admission first.

## Release tooling

`make foundry-release-capture` is a one-time capture for the recorded
2026-11-30 release; it requires both original live Foundry artifacts and
refuses to overwrite an existing manifest. It is not a general deployment
manifest generator. Later checks only require the committed manifest and
compiled artifacts. The native summary is derived from the existing
verifier; historical replay retrieves native events again. Saved summaries
are not standalone consensus proofs.

```bash
make foundry-release-check
make foundry-release-live
make foundry-release-status
make export-abi
```

Do not redeploy to recover missing historical RPC data or generated files.

## Public product — permissionless sandbox

The staged deployment above refers to the independent reference release. The published application uses the separately deployed `PublicResilienceSandbox` hub, `0xb5478767e87401f9d7526696b38d92a02c057d43` on Diana (9800). Its users create isolated `ReversibleAdministrativeTarget` instances through the hub; the deployer receives no authority. The separate [public sandbox runbook](../../specifications/PUBLIC_SANDBOX.md) documents the exact script, prepare/preflight, scoped native window, broadcast, verification and capture. [Public release manifest](../../deployments/diana/public-resilience-sandbox-v1.json). No existing deployment should be repeated simply to reproduce evidence. CI runs only local tests and saved checks. Static publication is a distinct [Irys procedure](../../../tools/irys-publisher/README.md).
