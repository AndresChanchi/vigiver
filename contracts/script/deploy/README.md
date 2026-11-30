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

DeployVigiver exposes two independent entry points:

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

The browser signer and native window integration must be
validated independently on Diana.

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
