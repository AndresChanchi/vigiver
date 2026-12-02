# Public resilience sandbox v1 — permissionless product deployment

## Scope and security model

The November Authorization v1 deployments are immutable reference evidence.
They are not the product's shared administration interface. Deploy the public
hub once. Anyone can create one isolated workspace using `createWorkspace`;
that transaction automatically creates its own administrative target. The
hub has no privileged deployer, administrator, allowlist, treasury or backend.
The user is the target's original owner and registered PQ signing authority.
An arbitrary executor can act only with a signature explicitly naming it.
The native chain's own admission and fees still apply to every transaction.

The target implements real ownership transitions, not a simulated flag. The
same target may be used repeatedly:

| State | Operation | Result |
|---|---|---|
| Absent | `hub.createWorkspace(initialParameter)` from user | New target owned by user |
| Conventional | `target.setParameter(value)` from user | Parameter changes |
| Conventional | `target.enableProtection(expectedKeyHash)` from user | Atomically validate eligible key and migrate ownership to hub |
| Protected | `hub.execute(envelope, signature)` action 1 | Exact PQ-authorized parameter change |
| Protected | `hub.execute(envelope, signature)` action 5, argument 0 | Return ownership to original user; parameter unchanged |
| Conventional | `target.enableProtection(newExpectedKeyHash)` | Same target, new epoch, newly checked key |

The hub accepts only its own registered targets and never exposes arbitrary
calls. Protection admits the exact native ML-DSA-87 key commitment. The epoch
increments on activation; protected actions increment the nonce, which is
never reset. Release requires the current admitted PQ key, even if the
conventional key is compromised. Release is an explicit opt-out: subsequent
conventional changes are not protected. There is no admin override. Loss or
rotation of the admitted key while protected can still lock the workspace;
recovery without that key, arbitrary external targets, successor controller
migration and registry release selection are separate requirements. Do not
claim those are solved. This sandbox is testnet-only.

## Exact authorization

Reuse the audited `AuthorizationMessage` encoding and existing TypeScript
codec unchanged. The envelope encoding version remains v1, even though the
hub is a different contract. `controller` = hub; `authority` = workspace
user; `executor` = exact EVM transaction sender; `target` = that user's target;
`chainId` = 9800; `value` = 0; `action` = 1 (parameter) or 5 (release to original
owner, argument 0). Action 5 is unsupported by the historical v1 controller.
`expectedState` = hub.stateCommitment(user), `keyHash`, `policyEpoch`, `nonce`
from the same current anchored workspace, `validAfter` and `validBefore` from
consensus time, interval at most 3600 seconds, `evidenceHash` nonzero. The
contract verifies the admitted key and exact QoreSign-framed message on-chain.
An evidence hash is a binding to bytes, not proof of their truth or a grant of
permission. Concordium endorsements remain attributable, not an EVM ACL.

`QoreX.native.signArbitrary('qorechain-diana', nativeUser, message)` is the
previously observed signing API. Use the unframed `encodeAuthorization` output
as message, verify native/EVM identity and the returned hybrid key type and
algorithm, extract the 4627-byte ML-DSA-87 signature, and simulate the exact
`execute` call before wallet approval. Never send a signature or transaction
from an AI planner. Verify actual events and postconditions after inclusion.

## Foundry release

From `contracts/`, use the existing default profile and pinned tools:

```bash
forge fmt src/sandbox test/unit/sandbox script/deploy/DeployPublicResilienceSandbox.s.sol
forge test --match-contract PublicResilienceSandboxTest -vv
forge fmt --check
forge lint
forge build
```

Do not deploy until these and the existing regression gates pass. Commit the
reviewed implementation. Use any funded, registered coin-60 testnet account
with its own encrypted Foundry keystore. The broadcaster gets no special
permission. Export only public addresses and the keystore alias:

```bash
python3 script/operations/public-sandbox-release.py prepare "$DEPLOYER"
forge script script/deploy/DeployPublicResilienceSandbox.s.sol:DeployPublicResilienceSandbox \
  --sig 'run(address)' "$DEPLOYER" --rpc-url diana --sender "$DEPLOYER" \
  --skip-simulation --gas-estimate-multiplier 130 -vvv
```

Open one manual native creation window with adequate budget (see
`requiredWindowUqor`), 1000 blocks, max transactions 1, EVM enabled, empty
allowed destinations for creation only. Recheck after opening because it
advances the account sequence:

```bash
python3 script/operations/public-sandbox-release.py preflight "$DEPLOYER" "$NATIVE_ACCOUNT"
```

Only after the reviewed preflight passes, explicitly authorize deployment:

```bash
forge script script/deploy/DeployPublicResilienceSandbox.s.sol:DeployPublicResilienceSandbox \
  --sig 'run(address)' "$DEPLOYER" --rpc-url diana --sender "$DEPLOYER" \
  --skip-simulation --gas-estimate-multiplier 130 \
  --account "$KEYSTORE" --gas-price 250000000000 --priority-gas-price 12500000000 \
  --slow --broadcast -vvv
```

Do not retry ambiguous broadcasts. Use the actual mined creation transaction
hash (not a dry-run predicted address) for the read-only verifier:

```bash
python3 script/operations/public-sandbox-release.py verify "$TX_HASH" "$NATIVE_ACCOUNT" \
  "$HOME/vigiver-tools/public-resilience-sandbox.json"
```

This compares creation calldata, pinned receipt block, runtime and native
admission; exports the two ABIs and target runtime template/immutable layout.
The source revision must remain the reviewed deployment revision. Public
release evidence may be committed after review. It is not consensus proof.
The existing v1 deployment manifest and historical transactions remain intact.

## Public workspace CLI probes (after verified hub deployment)

Set `HUB` from the verified manifest and `USER` to a judge's connected account.
`cast call "$HUB" 'targetOf(address)(address)' "$USER" --rpc-url diana`
returns zero before creation. The user may create a workspace by sending
`createWorkspace(uint256)` with argument 10 to the hub; the wallet must
authorize the transaction and its native EVM window must allow the hub.
Then read `targetOf`, `workspace(address)` and `stateCommitment(address)`;
use the exact target and user key commitment for `enableProtection(bytes32)`.
The activation transaction is addressed to the target, not the hub. Updates
and release are addressed to the hub. Each uses the appropriate native
window and explicit user consent. These are ABI operations, not an instruction
to import a user's key into the project. The browser integration will expose
these flows dynamically and must verify the actual destination restrictions.

## Checks-effects-interactions and regression policy

Activation updates the target owner and emits its transition before calling
the registered hub. The hub accepts the callback only from that target with
its new owner set to the hub. A failed admission rolls the entire transaction
back. Protected release clears the admitted key, consumes the nonce and
emits authorization/release events before the ownership interaction; a failed
interaction or postcondition rolls back every effect and log. The shared hub
lock covers creation, activation and execution. The target constructor has no
external calls, and its address is known after creation, so WorkspaceCreated
is emitted after CREATE. The three local lint exceptions document this fixed
constructor and guard unlock; no lints are disabled globally. Event ordering
and rollback are regression-tested, including a test-only malicious target
runtime. The test fixture key hashes are precomputed before one-shot Foundry
cheatcodes, because SHA-256 itself calls a precompile.

Run `forge lint --deny warnings` and `forge build --sizes` before deployment.
This is a testnet demonstration, not an independent security audit. Native
key loss and safe successor migration remain distinct requirements.
