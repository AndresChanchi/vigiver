# Authorization v1 — Protected Execution Validation

**Network:** QoreChain Diana testnet (9800, qorechain-diana)

**Observed:** 2026-11-29

**Integration baseline:** `29b4690d897068fcb44ebd1f5c01077e484a5e89`

**Contract source baseline:** `d2af9300deb70d1602e6ba81fcc852e0a8f6044a`

## Executive summary

The reference target was migrated to its verified immutable controller. A real QoreX ML-DSA-87 authorization changed its parameter from 10 to 11. Exact calldata, receipt, three transition events, state commitments and native admission were reconciled. Nonce advanced from 0 to 1; the identical replay returned InvalidNonce() through eth_call. Ownership, admitted key, epoch and revocation state remained unchanged. This is a confirmed reference operation, not a completed autonomous agent.

## 1. Roles and trust boundaries

- Native authority (coin-118): `qor1sh5qnq6rxlhn24cptvfqa5g759mf94gfhzcep9`.
- Native executor (coin-60): `qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k`.
- Authority signs the canonical application authorization. Executor obtains separate native admission and submits the EVM transaction. Controller resolves the registered authority key, verifies ML-DSA-87 and enforces the exact operation.
- No project-operated signing backend or private-key export was required.

## 2. Expired authority readiness (reported console observation)

Height 10988737; block hash `0xca129fa9c36d9f38f6bb224eb87a0358032c59a159104160c08ee838a1a8edb2`.

Authorization ID: `0x2fc79fc8d0732f1e45310cc6e3e051f1d10a787555af8137b61b10a0cb586236`.

Signature SHA-256: `0x4aa4481533b68f588917e65fbe61126bf42c710c7cae36716c0a8c97b049bed1`.

Registered key and possession matched the controller commitment. The hybrid signature had a 2592-byte PQC public key and 4627-byte PQC signature. Canonical message length was 578 bytes; framed message length was 611 bytes. Original verification returned true, while changed message, changed signature, missing domain and incorrect domain returned false. One message signature and zero transactions were reported. The authorization was deliberately expired.

The complete original readiness signature is not present in the supplied persistent evidence directory. Do not claim this exact signature can be replayed from repository files. The later consumed SET_PARAMETER signature is retained.

## 3. Live controller simulation (saved summary)

A real signed INVALIDATE was evaluated via eth_call at height 10989263, block `0xc2fd812608c4fdd652461a53b25feffe472618ead6feb2d776ba8074195c11ee`. Authorization ID `0x3330835061e87b12cf7b9d95aaba535e9dafc53131065c700fc5af67f064980b`. The original was accepted; modified signature reverted with InvalidSignature(). Nonce and epoch did not change. Migration waited for the 180-consensus-second interval to expire. No INVALIDATE transaction was mined; the simulation signature itself is not preserved in this record.

## 4. Confirmed ownership migration

| Property | Value |
|---|---|
| Transaction | `0xb48cecd28812fa42adb6e512e0000188d33ccf9359c3407c64462f5a986306c2` |
| Block | 10989438 |
| Block hash | `0x0d198550ce72f2dbc6b81d2a8b12fe79dd69bf44b2c62bc03ddd2f8cb1e32ad6` |
| Previous owner | `0x09e5bbaa835e19646957f4d08abe73ea7f5ba26a` |
| New owner | `0x6ea3e831c40f941691765e9e34c6e80f0bc948e3` |
| Parameter | 10 |
| Nonce | 0 |
| Epoch | 1 |
| Gas used | 28517 |
| EVM fee (wei) | 3208162500000000 |

The exact OwnershipTransferred event and resulting target-state commitment were checked. Native opening height 10989436, execution 10989438, expiry 10989536, one transaction, 4500 uqor budget consumed, opening gas 189012, EVM gas limit 40000. The observed current window allowed the target address. These native observations originate from the reported console; the historical verifier re-queries the transaction. The controller has no outbound ownership-transfer operation.

## 5. Confirmed SET_PARAMETER

| Property | Value |
|---|---|
| Transaction | `0x59f96f636c6f694d2634e28e4d8d1b91c3b2f1ae124856691ea9f5859c7f35ec` |
| Block | `10990470` |
| Block hash | `0xc96c3b1bc46f76b074493317849aa862c95b5073965470731f32e1ede1f5130b` |
| Authorization ID | `0xc270e1e7fa4951490788aa9b8c642e31c350538031a8d7a60556fd31624d6db7` |
| Controller | `0x6ea3e831c40f941691765e9e34c6e80f0bc948e3` |
| Target | `0x37cc067155d284bcd7f1829d5a021ba8ca2aa914` |
| Authority | `0x85e809834337ef3557015b120ed11ea17692d509` |
| Executor | `0x09e5bbaa835e19646957f4d08abe73ea7f5ba26a` |
| Admitted key SHA-256 | `0xdfecffdb0c513bd78aff15cf20ac954b23216b4001be38aaa634f1b7f0127b0b` |
| Target state | `0x3c1e60bb559d93146cc8feef75cac4b3ceb13600c6a7465215ff142bf7b6eaf4` |
| Control state | `0x85e5fd52196c516bb90444a7137c3c306bef1bde7169f84807dcaedc5c202e22` |
| Gas estimate | `440665` |
| Gas limit | `560000` |
| Gas used | `418575` |
| Gas price (wei) | `112500000000` |
| Fee (wei) | `47089687500000000` |
| Fee (QOR) | `0.0470896875` |

Parameter 10 -> 11, application nonce 0 -> 1, policy epoch 1, revoked false, owner controller. The 600-consensus-second signature binds chain, controller, authority, executor, target, action, argument, value, state, key, epoch, nonce, validity and evidence commitment. The proposal commitment is SHA-256 over the exact saved proposal JSON bytes, not an arbitrary claim of agent attribution.

Events in order: controller AuthorizationExecuted, controller ParameterChanged, target ParameterUpdated. Emitters, topics and data matched exactly. The mined input matched the reviewed authorization. The consumed signature and receipt are public transaction evidence.

## 6. Negative validation

| Scenario | Observed result | Method |
|---|---|---|
| Former owner direct operation | UnauthorizedOwner() | eth_call |
| Empty PQC signature | InvalidSignature() | eth_call |
| Modified signature | InvalidSignature() | eth_call |
| Modified argument | InvalidSignature() | eth_call |
| Exact consumed authorization | InvalidNonce() | eth_call |

No intentionally reverting transaction was broadcast by these checks. The native cost and window behavior for a mined revert remains open.

## 7. Native admission

| Field | Value |
|---|---:|
| openingHeight | 10990468 |
| executionHeight | 10990470 |
| expiryHeight | 10990568 |
| windowDurationBlocks | 100 |
| windowMaxTransactions | 1 |
| windowUsedTransactions | 1 |
| windowMaximumUqor | 63000 |
| windowConsumedUqor | 63000 |
| windowChargeUqor | 63000 |
| openingGasUsed | 189052 |

EVM fee: 0.0470896875 QOR. Window budget is distinct from actual receipt fee; opening gas usage is not a monetary opening fee. Automatic opening fees, refunds and failure settlement have not been independently established.

## 8. Regression gate

Reported deep-profile Solidity: 198/198 across 14 suites. TypeScript: 20/20, 47 assertion calls. Production Solidity, tests and domain source are unchanged from the integration baseline, as checked by the installer. Local tests supplement rather than replace live observations, independent review or formal verification.

## 9. Reproduction and limitations

See [persistent JSON records](diana/authorization-v1/README.md). From the root:

```bash
make -C contracts browser-check
make -C contracts evidence-check
make -C contracts evidence-live
```

Local checks reconstruct saved commitments, ABI, events and accounting. They do not independently authenticate the receipt or verify ML-DSA-87 in isolation. Live mode checks recorded historical state, replays positive and negative simulations, and reconciles native admission using historical RPC responses. No signing or broadcasting occurs. Endpoint availability and authenticity remain assumptions; the verifier is not an independently anchored light client.

Outstanding: mined-revert accounting, broader window restrictions, committed lifecycle transitions on disposable deployments, rotation/recovery, arbitrary target compatibility, portable investigation, Concordium identity, bounded agent, accessible UI, immutable release registry and independent security review. Do not revoke or migrate the reference deployment to reproduce evidence.

See [Current State](../../docs/CURRENT_STATE.md), [Authorization Specification](../specifications/AUTHORIZATION.md), [Native Executor Validation](NATIVE_EXECUTOR_VALIDATION.md), [Authorization Invariants](AUTHORIZATION_INVARIANTS.md) and [Authorization Composition](AUTHORIZATION_COMPOSITION.md).
