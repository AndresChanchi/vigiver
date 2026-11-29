# Native executor and deployment validation

**Network:** QoreChain Diana testnet
**Validation date:** 2026-11-29
**Baseline revision:** `d2af9300deb70d1602e6ba81fcc852e0a8f6044a`

## Executive summary

Vigiver successfully established separate post-quantum signing
and EVM transaction execution identities using QoreX.

A registered executor with proven key possession deployed the
reference administrative target through a wallet-generated,
single-transaction native authorization window.

The resulting contract bytecode and initial state were verified
against the locally compiled implementation.

This demonstrates that Vigiver can deploy its contracts without
exporting private keys, operating a signing backend or requiring
manual authorization-window configuration for each transaction.

Application-level protected execution remains a separate
validation milestone.

## 1. Identity model

| Role | Account type | Responsibility |
|---|---|---|
| Authority | Cosmos coin-118 | Signs application authorizations |
| Executor | Ethereum coin-60 | Submits EVM transactions |
| Target | EVM contract | Holds administrative state |
| Controller | EVM contract | Enforces application authorization |

Both wallet accounts were observed with registered ML-DSA-87
keys and proven possession.

The tested coin-60 Bech32 and hexadecimal address
representations were independently decoded and matched.

Account selection and network selection are independent
wallet operations.

The application must validate the active account before
requesting any state-changing operation.

## 2. Executor registration

The executor was initially unregistered and unfunded.

After receiving testnet assets, its first native transfer
triggered a separate PQC registration transaction.

| Transaction | Native transaction hash |
|---|---|
| Faucet | AF226B4D21AC89FB66DBF9A229E173D3A1970727F208904E2CDA9D28EDA83703 |
| PQC registration | 1FF64EB8414F22998F64573C8D56865AA7462198CE7CB91826294E666D06E033 |
| Native transfer | DC287AABBEAEBBC7FF20690D3FDE97CA7A77F64C2356838CF2D1457B33D949AB |

The subsequent registry observation confirmed:

- Algorithm identifier: 1.
- Public key length: 2592 bytes.
- Registration: true.
- Possession proven: true.

The original authority key commitment remained unchanged.

The transaction identifiers above originate from the wallet
history and reported faucet results.

## 3. Effective network limits

| Property | Observed value |
|---|---|
| Advertised release | 3.2.10 final-r2 |
| Native chain ID | qorechain-diana |
| EVM chain ID | 9800 |
| Consensus block gas limit | 500000000 |
| Effective EVM transaction gas limit | 30000000 |
| Effective protected precompile input limit | 16384 bytes |
| EVM contract creation access | Permissionless |
| EVM contract call access | Permissionless |
| Native denomination | uqor |
| Extended EVM denomination | aqor |

The release manifest identifies the distributed node artifact.
The node-info response did not identify its exact running
binary version or git commit.

Permissionless EVM deployment does not eliminate the native
transaction admission requirements.

Effective limits must be distinguished from zero-valued
stored parameter fields.

## 4. Manual authorization window

Opening transaction:

`613D600AE2B573616D3CA0324558E172320B16599FABAAEC9A8F0F2A565DE48C`

| Property | Observed value |
|---|---:|
| Opening height | 10984535 |
| Expiry height | 10984835 |
| Duration | 300 blocks |
| Maximum transactions | 5 |
| Maximum value | 1000000 uqor |
| Native-only | false |
| Allowed targets | Empty |
| Opening gas used | 186742 |
| Opening fee | 45000 uqor |
| Used transactions | 0 |
| Used value | 0 uqor |

The window expired without being used.

The tested QoreX manual interface did not accept smaller
transaction-count and spending-budget selections.

This is an observed wallet-interface limitation, not an
established minimum imposed by the native protocol.

## 5. Automatic authorization window

QoreX's EIP-1193 transaction request displayed a combined
approval for contract creation and a native hybrid-signed
authorization window.

No manual window was required for this deployment.

| Property | Observed value |
|---|---:|
| Opening height | 10985326 |
| Expiry height | 10985426 |
| Duration | 100 blocks |
| Maximum transactions | 1 |
| Maximum value | 33750 uqor |
| Native opening gas used | 186652 |
| Execution height | 10985328 |
| Used transactions | 1 |
| Used value | 33750 uqor |
| Remaining transactions | 0 |
| Remaining value | 0 uqor |
| Live after execution | false |

The opening event was `pqc_evm_window_opened`.

The execution block contained `pqc_evm_window_used` with
`source=ante`, referencing the observed opening height.

The event's `tx_value` field was 33750 uqor even though
the EVM transaction transferred zero native value.

This matches the requested maximum EVM gas fee.

The window's authorization budget is therefore distinct
from the final receipt fee.

This observation does not independently establish fee
refund settlement or failed-transaction accounting.

## 6. Target deployment

Contract: `ControlledAdministrativeTarget`

Address:

`0x37cc067155d284bcd7f1829d5a021ba8ca2aa914`

EVM transaction:

`0x97b4e9aafebd99651c11dede2ee70272a9f3655be245b059b1435e963f5d99bf`

Native carrier hash:

`ab0559a2779de4d08ec96e61b82eeae673faa847e359f7c76105a8455d6df916`

Block hash:

`0x61cc747974eda8716196006d3bbc4efcd1dcea020171e5b02b81c79a6c3af7cc`

Runtime Keccak-256:

`0x5f5cd75efc0493156df1f4e58189f1471b877a78c64703d02173c2b869a9bd2b`

| Property | Observed value |
|---|---:|
| Creation calldata | 852 bytes |
| Estimated gas | 223953 |
| Requested gas | 300000 |
| Receipt gas used | 223953 |
| Effective gas price | 112500000000 |
| Maximum EVM fee | 33750000000000000 aqor |
| Effective EVM fee | 25194712500000000 aqor |
| Initial parameter | 10 |
| Receipt status | Success |

Verification confirmed:

- The receipt identifies the selected executor.
- The transaction created a contract.
- The runtime matches the local compilation exactly.
- The initial owner matches the executor.
- The initial parameter equals 10.
- The queried block hash matches the receipt.

The target remains conventionally administered until ownership
is explicitly migrated to the protected controller.

## 7. Controller creation simulation

Contract: `ProtectedAuthorizationController`

Simulation block: `0xa7a092`

Block hash:

`0x6d3e5e525a4e2bb431bdd3fa246d8ff15fd368565a06aa2b67a3fb38815597b3`

Simulated runtime Keccak-256:

`0x11c345715c89b1309ce9630f87d0356eca59ed5ea988b98cbc3cfefa5109fe52`

| Property | Observed value |
|---|---:|
| Creation calldata | 10239 bytes |
| Runtime bytecode | 8072 bytes |
| Immutable reference groups | 3 |
| Estimated gas | 1916959 |
| Proposed gas limit | 2400000 |
| Observed gas price | 112500000000 |
| Proposed maximum EVM fee | 270000000000000000 aqor |

The constructor successfully resolved the registered
authority key using the live Diana precompile.

The simulated runtime was checked against compiler-provided
immutable references and the remaining runtime template.

The three expected immutable values were identified.

Their individual getter bindings must additionally be
verified after deployment.

This was a deployless simulation, not a confirmed deployment.

## 8. Confirmed controller deployment

The controller was successfully deployed using QoreX's
automatic authorization-window workflow.

Contract address:

`0x6ea3e831c40f941691765e9e34c6e80f0bc948e3`

Transaction:

`0x644990799ca5c13a3376eeaec2488af06f95f8b4ff11265ed012aba24035f561`

Execution height: `10985886`

Block hash:

`0x1eb51a7fa78e2282785f7f9d4b5f09907038091490052c64c1912367c17fe5b3`

Runtime Keccak-256:

`0x11c345715c89b1309ce9630f87d0356eca59ed5ea988b98cbc3cfefa5109fe52`

| Property | Observed value |
|---|---:|
| Estimated gas | 1916959 |
| Requested gas limit | 2400000 |
| Receipt gas used | 1916959 |
| Effective gas price | 112500000000 |
| Effective EVM fee | 215657887500000000 aqor |
| Runtime verification | Passed |
| Constructor event verification | Passed |
| Controller state checks | 9/9 |

The observed runtime matched the previously verified
simulation exactly.

The ControllerBootstrapped event matched the expected
indexed and non-indexed arguments.

The following contract getters were checked independently:

| Getter | Expected result |
|---|---|
| i_authority | Recognized coin-118 authority |
| i_target | Previously deployed target |
| i_targetCodeHash | Verified target runtime commitment |
| s_admittedKeyHash | Registered authority key commitment |
| s_policyEpoch | 1 |
| s_nextNonce | 0 |
| s_revoked | false |
| s_previouslyAdmittedKeys | true for the admitted key |
| controlState | Independently calculated state commitment |

All nine checks passed.

The target owner and parameter remained unchanged.

The controller has not yet received administrative
ownership of the target. Deployment therefore does not
establish an active protected administrative workflow.

The deployment identities and initial state commitments
are recorded in the
[deployment manifest](../deployments/diana/authorization-v1.json).

### Controller native admission reconciliation

The controller deployment was independently reconciled
with its native authorization-window events.

| Property | Observed value |
|---|---:|
| Opening height | 10985885 |
| Execution height | 10985886 |
| Expiry height | 10985985 |
| Window duration | 100 blocks |
| Maximum transactions | 1 |
| Used transactions | 1 |
| Maximum value | 270000 uqor |
| Used value | 270000 uqor |
| Native opening gas used | 186692 |
| EVM gas limit | 2400000 |
| EVM gas used | 1916959 |
| Effective EVM fee | 215657887500000000 aqor |
| Remaining transactions | 0 |
| Remaining value | 0 uqor |

Both deployments demonstrated single-transaction native
admission followed by successful EVM execution.

Historical verification succeeded even after the original
target deployment window had been replaced.

Historical events, rather than the current window alone,
are therefore required for transaction reconciliation.

The automatic opening transaction's monetary fee was not
independently extracted.

Native opening gas usage must not be interpreted as
the monetary opening fee.

## 9. Integration requirements

- Detect wallet capabilities at runtime.
- Distinguish the native authority and EVM executor.
- Verify account selection and chain identity before submission.
- Prefer transaction-specific wallet authorization windows.
- Disclose native opening fees separately from EVM fees.
- Distinguish window expenditure from effective transaction fees.
- Never infer successful execution from a transaction hash alone.
- Reconcile native admission with EVM receipts and contract state.
- Never request or export private signing material.
- Stop when required identity or state commitments change.

## 10. Remaining validation

- Verify ownership migration.
- Execute an exact application-level PQC authorization.
- Reconcile failed EVM execution with native admission accounting.
- Measure real application-level PQC execution costs.

The reported observations are not independently authenticated
consensus proofs or production security guarantees.

## References

- https://docs.qorechain.io/qorex/dapp-integration/
- https://docs.qorechain.io/developer-guide/evm-window-reference/
- [Network validation](NETWORK_VALIDATION.md)
- [Authorization specification](../specifications/AUTHORIZATION.md)
- [Authorization composition](AUTHORIZATION_COMPOSITION.md)

## 11. Reproduction

Run the verification commands from the contracts directory.

Requirements:

- Python 3.
- cURL.
- Access to the public Diana endpoints.

### Target deployment verification

    python3 script/verification/verify-diana-automatic-window.py 0x97b4e9aafebd99651c11dede2ee70272a9f3655be245b059b1435e963f5d99bf qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k

### Controller deployment verification

    python3 script/verification/verify-diana-automatic-window.py 0x644990799ca5c13a3376eeaec2488af06f95f8b4ff11265ed012aba24035f561 qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k

Both commands returned PASS on 2026-11-29.

The verifier preserves queried JSON responses, a structured
summary and a SHA-256 manifest in a temporary directory.

It does not request wallet access, sign messages or broadcast
transactions.

Historical reproduction depends on RPC availability and
retention of the required block results.

### Browser deployment procedures

The previously executed QoreX deployment procedures are
preserved in:

- [Target deployment template](../script/deploy/browser/deploy-target.js.in)
- [Controller deployment template](../script/deploy/browser/deploy-controller.js.in)

These templates require an independently constructed and
reviewed deployment plan.

They are not standalone deployment applications.

A generic deployment-plan generator remains outside this
validation milestone.

## 12. Local regression gate

The production contracts and existing test implementations
remained unchanged relative to the baseline revision.

| Test suite | Passed | Failed |
|---|---:|---:|
| Solidity | 198 | 0 |
| TypeScript authorization | 20 | 0 |

The Solidity tests executed across 14 suites.

The TypeScript tests reported 47 assertion calls.

This validation supplements, rather than replaces,
the extended baseline fuzz and invariant campaigns.
