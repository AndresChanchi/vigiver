# EVM investigation — observation boundary v1

Status: deterministic collector, bounded HTTP JSON-RPC read adapter, reproduced Diana historical evidence, and bounded saved/fresh Arbitrum authority reviews integrated in the [published web product](../../apps/web/README.md). Arbitrary browser targets and general effective-permission assessment remain future work. Historical capture notes below describe their dated checkpoints.

## Scope

Collect runtime bytecode and the result of an `owner()` probe for a
specified EVM address and expected chain. An observation is not an
assessment, a proof of authority, or a mitigation proposal.

The reader has only four capabilities: chain identity, block header,
runtime code and simulated call. The collector does not import a wallet,
HTTP client, signing interface or transaction submission capability.

## Collection protocol

1. Validate expected chain ID, address, public source label and optional
   block number before reading anything.
2. Compare RPC chain ID, resolve the requested height (or latest once),
   and validate the number, hash and timestamp.
3. Read code using that exact height. Reject missing, malformed or
   oversized code; do not substitute empty code when a query fails.
4. If code is nonempty, probe selector `0x8da5cb5b` at the same height,
   with zero sender, zero value and a fixed 200,000 gas budget.
5. Re-read that height and compare number, hash and timestamp. Re-check
   the chain ID. On mismatch reject the entire observation.
6. Serialize the normalized observation and compute its SHA-256 digest.

A height recheck can detect some reorganization or provider inconsistencies
but cannot prove atomicity or prevent a dishonest provider from presenting
consistent false data. EIP-1898 hash-pinned queries are a future capability
when tested against the relevant endpoints. All results are classified as
`rpc-observation`, not authenticated proofs.

## Owner probe outcomes

| Outcome | Meaning |
|---|---|
| not-probed | Code was empty; owner probe skipped |
| returned-address | Exactly one ABI address word with nonzero address |
| returned-zero-address | Exactly one ABI address word with zero address |
| noncanonical-return | Bounded hex data, not exactly a canonical ABI address word |
| invalid-response | Malformed or oversized response |
| call-unavailable | Read port rejected the call |

The caller and gas are part of the observation. A caller-dependent getter,
fallback function, proxy, delegation designator or incompatible execution
environment may affect the result. A return value does not establish a real
owner, exclusive authority, transferability or lack of alternative roles.
Zero address does not establish renunciation. Empty code does not establish
an EOA. A rejected call does not establish getter absence. No code-based
classification or authorization recommendation is made in this module.

## Evidence representation

Schema: `vigiver-evm-observation-v1`. Chain ID, block height and timestamp
are decimal strings. Addresses, hashes and hex data are lowercase. Code
SHA-256 covers decoded runtime bytes; it is **not** the EVM Keccak code hash.
The evidence digest covers UTF-8 of the exact `evidenceJson` string returned
by the collector (no final newline). The schema uses the explicit property
order in the producer, not generic JSON canonicalization. Preserve those
bytes; reformatting JSON changes its digest. The digest detects changes
relative to a known commitment, not the truth of its contents.

Public source labels must not contain secrets. They are labels, not proof of
provider identity. Do not store arbitrary error text in evidence; the
collector distinguishes a call failure from malformed returned data.
The byte limits (128 KiB runtime, 4 KiB call return) and gas budget are
application resource bounds, not chain protocol limits. Transport-level
response size, timeout, error classification and endpoint policy belong to
the read port adapter and require their own tests.

## HTTP JSON-RPC read adapter

`evm/http-evm-reader.ts` implements the existing `EvmReadPort` through
Fetch. It exposes only `eth_chainId`, `eth_getBlockByNumber` (header with
transaction hashes, not full transactions), `eth_getCode` and `eth_call`.
Only block acquisition may use `latest`; code and calls require an exact
canonical hexadecimal height. No arbitrary RPC method, batch, signing,
transaction submission or state override is exposed. Calls accept only
explicit sender, destination, data, gas and zero value, with at most
4 KiB calldata and 200,000 gas. These are application bounds, not EVM limits.

The endpoint is supplied by trusted application configuration, not by an
agent or untrusted contract metadata. HTTPS is required except explicit
opt-in to literal loopback HTTP (127.0.0.1 or ::1) for local development.
URL userinfo, query parameters and fragments are rejected. Endpoint paths
are not included in diagnostics or evidence. This policy is not an SSRF
sandbox: HTTPS hosts may resolve to private networks, so deployment-level
endpoint allowlists and network isolation remain the caller's responsibility.
No redirects, automatic retries or browser credentials are requested.

Each request has a 15-second default deadline (1–60000 ms configurable),
including asynchronous fetch and body consumption, and a 512 KiB default
response byte budget (1 byte–2 MiB configurable). The adapter checks
advertised Content-Length when numeric and also counts actual bytes delivered
by the decoded response stream. It cancels the reader on timeout or overflow.
A busy block's transaction hashes may exceed the budget; the adapter fails
closed instead of silently truncating. These limits do not bound all memory
used internally by Fetch, nor synchronous JSON parsing wall-clock time.

The adapter checks UTF-8, JSON object shape, version 2.0, matching numeric
request ID and exactly one result/error member; an error requires an integer
code and string message. Requests are independent HTTP exchanges, each
using ID 1. No batching or multiplexing is supported. JSON.parse semantics
apply to duplicate object keys; the adapter does not authenticate the provider.
Result representations are passed unchanged to the domain for validation.

`EvmReadError.kind` distinguishes invalid request, timeout, transport,
HTTP status, response size, invalid JSON, invalid envelope and RPC error.
Provider error messages/data and endpoint URLs are never included in these
errors. The existing observation collector still records any rejected owner
call as `call-unavailable`; code/header/chain failures stop collection.
This preserves the v1 evidence schema. It does not establish getter absence.

The adapter uses standard Fetch, Web Streams and URL APIs, with injectable
Fetch for deterministic tests. Tests also exercise a real loopback HTTP
server; they require no public network or wallet. Browser CORS remains separate. Real endpoint compatibility and historical
chain observations are evaluated through the Diana integration procedure
below.

References: [JSON-RPC 2.0](https://www.jsonrpc.org/specification) and
[EIP-1474](https://eips.ethereum.org/EIPS/eip-1474).

## Diana historical integration

`integration/diana-authorization-v1.ts` composes the existing observation
collector and an injected EVM runtime Keccak calculator. The companion Bun
CLI connects to the fixed Diana public EVM endpoint using the bounded HTTP
reader. It constructs a seven-observation plan from the reviewed deployment
manifest, ownership migration summary and protected execution summary.

| Historical stage | Target | Controller |
|---|---|---|
| Target deployment | Runtime and original owner | Not queried |
| Controller deployment | Runtime and original owner | Runtime and owner probe |
| Ownership migration | Runtime and controller owner | Runtime and owner probe |
| Protected execution | Runtime and controller owner | Runtime and owner probe |

Each observation is pinned to the recorded block height and hash. The final
execution timestamp is also compared with the preserved checkpoint. Runtime
bytes are hashed using Foundry `cast keccak` and compared with the deployment
manifest; the collector's separate SHA-256 commitments are preserved. Target
owner responses must match the recorded historical transition. The controller
has no `owner()` function in the reviewed source, but a returned value or an
unavailable call is preserved as an observation, not interpreted as authority.
The integration does not independently re-prove parameter, nonce, signature,
receipt or native admission; the existing authorization evidence verifier
covers those distinct checks. Run that local verifier before capturing.

From the repository root:

    make -C contracts evidence-check
    bun test core/investigation/integration/diana-authorization-v1.test.ts
    bun core/investigation/integration/diana-authorization-v1.cli.ts --capture
    bun core/investigation/integration/diana-authorization-v1.cli.ts --verify

Capture writes `evidence/diana/authorization-v1-observations.json` below
`core/investigation/` only after all seven checks succeed. The file is created
exclusively, never overwritten. Verify repeats the historical queries and
compares the complete serialized bundle byte-for-byte. Provider-dependent
probe outcomes can vary (including unavailable calls); a mismatch stops
verification and preserves the original. Do not erase the record or relax
expected state to make a new query pass. Historical RPC access and retained
state are prerequisites. Neither command selects a wallet, signs, broadcasts,
or queries the latest state. The endpoint is trusted configuration, not
agent input. Foundry is a developer-tool dependency of the CLI only, not of
the portable domain collector. Fixture tests use an injected hash oracle;
the live CLI supplies the actual EVM Keccak implementation.

This is RPC observation and checkpoint consistency, not independently
anchored consensus, source-code attestation or generic administrative
permission assessment. Public network integration is established only when
capture and reproduction succeed in the intended environment. Browser CORS
remains separately evaluated; the Bun CLI does not establish browser access.

## Deterministic reference assessment

`evm/observation-integrity.ts` reconstructs a v1 observation offline through
its original collector using recorded data. It compares canonical JSON,
the duplicated observation object, runtime SHA-256 and evidence SHA-256.
It accepts parsed JSON evidence, not executable objects. An attacker who
fabricates a consistent observation and recomputes its commitments can still
pass self-consistency; neither integrity nor a source label authenticates RPC.

`assessment/administrative-authority.ts` recognizes only the reviewed Diana
reference target at its exact chain and address, using the runtime SHA-256
preserved by the Keccak-checked historical integration and the manifest's
source revision. It uses the known target source semantics, not selector
heuristics. The reference controller requires matching chain, address,
height, hash, timestamp, source label and pinned runtime SHA-256. Its
`owner()` probe is not interpreted. Empty code does not establish EOA status;
unknown code with a returned owner word does not establish authority.

`assessment/mitigation.ts` recomputes the finding before classifying it:

| Outcome | Meaning |
|---|---|
| transfer-path-conditional | Recognized target with a non-controller owner; current owner execution capability, recipient configuration, irreversibility, simulation, authorization and postconditions remain to be checked. |
| onward-transfer-unsupported | Matching reference v1 controller owns the target; its reviewed action set does not permit onward transfer or recovery. |
| insufficient-evidence | Owner or matching controller evidence is unavailable or unresolved. |
| unsupported-target | Empty runtime or unrecognized reference instance. No supported mitigation rule. |

Every outcome has `executionAuthorized: false`. No calldata, signer, live
key status, account type, key algorithm or transaction is inferred. No
claim is made that a controller is currently active or that a historical
owner can still execute. The controller's on-chain verification and actual
historical operation are distinct evidence from this read-only assessment.

`integration/diana-assessment.ts` checks all seven reproduced observation
commitments in order and derives four findings. Only the committed observation
content and stage/role order are used; duplicated integration metadata such
as `expectedOwner` is not an authority input. The CLI reads the committed
bundle and emits JSON to stdout without accessing RPC, wallets or Foundry:

    bun core/investigation/integration/diana-assessment.cli.ts

The expected historical outcomes are two conditional transfer paths followed
by two unsupported onward transfers. This is a reference-specific diagnosis,
not a general contract analyzer or latest-state report.

## External EVM investigation — Arbitrum Sepolia

`evm/contract-batch.ts` composes the existing observation and mitigation
boundaries for 1–8 distinct EVM addresses. The first observation resolves
latest once unless an explicit height is supplied. Every subsequent read
uses the same height; all observations must match chain, source label,
block hash, number and timestamp. This detects inconsistent anchors, not
provider dishonesty, finality or atomic execution. Saved batches reconstruct
all evidence and findings rather than accepting supplied classifications.
The portable module takes a configured read port and chain ID; it does not
select an arbitrary RPC endpoint from user or agent input.

`integration/arbitrum-sepolia.ts` defines a fixed demonstration catalogue:

| Public testnet target | Address | Official documentation |
|---|---|---|
| USDC | `0x75faf114eafb1bdbe2f0316df893fd58ce46aa4d` | [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) |
| WETH | `0x980b62da83eff3d4576c647993b0c1d7faf17c73` | [Uniswap](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-arbitrum-deployments) |
| Uniswap V3 Factory | `0x248ab79bbb9bc29bb72f7cd42f17e054fc40188e` | [Uniswap](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-arbitrum-deployments) |

The [official Arbitrum chain information](https://docs.arbitrum.io/chain-info)
identifies chain 421614 and `https://sepolia-rollup.arbitrum.io/rpc`.
The names describe published deployment addresses, not authenticated runtime
semantics. Each external finding remains unsupported for mitigation even
if an owner word is returned. No proxy, role, minting, upgrade, custody,
key algorithm or vulnerability classification is inferred. No cross-chain
post-quantum enforcement is implied. The controlled Diana reference remains
the only demonstrated protected execution path.

From the repository root:

    bun core/investigation/integration/arbitrum-sepolia.cli.ts --capture
    bun core/investigation/integration/arbitrum-sepolia.cli.ts --verify
    bun core/investigation/integration/arbitrum-sepolia.cli.ts --report
    bun core/investigation/integration/arbitrum-sepolia.cli.ts --inspect ADDRESS

Capture writes `core/investigation/evidence/arbitrum-sepolia/public-contracts-v1.json`
exclusively after all three nonempty runtime observations pass the shared
anchor checks. Verify re-queries the recorded height and compares complete
serialized bytes; report reconstructs saved findings offline. Inspect accepts
1–8 explicit addresses on the configured Arbitrum testnet and emits a batch
to stdout; it does not alter saved evidence. None of the modes signs or
broadcasts. Historical RPC access is required to reproduce, and a mismatch
must preserve the original evidence. Browser access and CORS are not
established by the CLI. Testnet USDC has no financial value.

For existing contracts, the objective is to establish actual permissions
and feasible migration paths; unsupported evidence is not proof of safety.
For new contracts, the objective is to design supported, operation-specific
post-quantum authority and future migration from the outset. The same
read-only investigation boundary supports both workflows. The initial
prototype does not provide a general permission analyzer, recovery or
cross-chain protection.

## Test and next step

From the repository root:

    bun test core/investigation/evm/contract-observation.test.ts
    bun test core/investigation/evm/http-evm-reader.test.ts
    bun test core/investigation/integration/diana-authorization-v1.test.ts
    bun test core/investigation/evm/observation-integrity.test.ts
    bun test core/investigation/assessment/administrative-authority.test.ts
    bun test core/investigation/assessment/mitigation.test.ts
    bun test core/investigation/integration/diana-assessment.test.ts
    bun test core/investigation/evm/contract-batch.test.ts
    bun test core/investigation/integration/arbitrum-sepolia.test.ts
    bun test core/

The suite checks request validation, exact read sequence, block consistency,
owner response classes, deterministic serialization and evidence binding,
without network access. Historical Diana capture and reproduction passed for seven observations.
The reference assessment is deliberately narrow. Three public Arbitrum Sepolia
observations were captured and reproduced at the recorded height. General
permission analysis remains open; next establish bounded agent tools and
verifiable attribution. No wallet, frontend or Solidity change is required here.

References: [EIP-1474](https://eips.ethereum.org/EIPS/eip-1474) and
[EIP-1898](https://eips.ethereum.org/EIPS/eip-1898).

## Recent external control snapshot

The earlier public observations at block 333782009 remain intact. Three
public providers returned the original block header but failed the historical
USDC bytecode read during extended review. This is evidence of unavailable
historical state through those endpoints, not proof of their node configuration.
The original historical control-review command remains strict; it does not
fall back to latest.

The separate recent snapshot was captured from provider `official` at block
`333790750` (`0x203db45f94a73edb511d30d522c2ef37f54864c669e303dfc3b2d39d9b441491`). Two independent collections at the same resolved
height matched byte-for-byte during capture. The full fresh demo and extended
slot/getter observations are stored together in
`evidence/arbitrum-sepolia/control-review-recent-v1.json`. This is not a
reproduction of block 333782009 or an independently authenticated proof.
The capture resolves latest once before collecting, then pins the exact
height and compares the header. Each collection reviews up to three targets
in parallel. Future historical replay may require archive RPC access.

    bun core/investigation/integration/arbitrum-control-snapshot.cli.ts --verify official

The optional RPC decorator emits bounded JSONL telemetry to stderr with
provider label, method, sequence, attempt, elapsed time and sanitized
error category. Raw RPC errors, endpoint URLs and credentials are excluded.
One retry is allowed for timeout, transport failure and HTTP 429/502/503/504,
with a 250 ms delay. RPC application errors and other HTTP statuses are not
retried. A retry of latest, before the anchor is selected, can resolve a
newer block; all subsequent state reads use the selected height. No automatic
provider switching or mixed-provider evidence occurs. The provider label is
configuration metadata, not authentication. An unavailable role getter
remains an inconclusive probe; inspect telemetry for its cause.

Permission semantics, source/runtime matching and external PQC enforcement
remain unverified. No action is authorized.

## Bounded external authority investigation

The one-hop authority report is specified in
[Authority Review](specifications/AUTHORITY_REVIEW.md). The local CLI captures
separate fixed-anchor reports for USDC, WETH and Uniswap V3 Factory. Each
capture repeats its own graph at the same height before exclusive writing.
The three targets need not share a block or provider; each report retains
its own provenance. Use `--report ID PROVIDER` for offline commitment and
node-integrity checks or `--verify ID PROVIDER` for exact historical replay.
Neither offline checking nor live RPC consistency authenticates state or
proves effective authorization. No execution is authorized.

    bun core/investigation/integration/arbitrum-authority-report.cli.ts --inspect ADDRESS official
    bun core/investigation/integration/arbitrum-authority-report.cli.ts --report usdc official

The second command requires the provider actually recorded in the saved file.

## Released browser integration

The four curated choices and their supported evidence modes are documented in [Web](../../apps/web/README.md). The CLI inspect and Foundry reader remain separate tools. Browser reviews support cancellation; failures do not fall back from live to saved. No model output authorizes migration or proves effective permissions.
