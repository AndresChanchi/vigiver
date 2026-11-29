# EVM investigation — observation boundary v1

Status: deterministic collector and bounded HTTP JSON-RPC read adapter.
Public network integration remains a separate milestone.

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
server; they require no public network or wallet. Browser CORS, real endpoint
compatibility and historical chain observations remain separately validated
in the next integration milestone.

References: [JSON-RPC 2.0](https://www.jsonrpc.org/specification) and
[EIP-1474](https://eips.ethereum.org/EIPS/eip-1474).

## Test and next step

From the repository root:

    bun test core/investigation/evm/contract-observation.test.ts
    bun test core/investigation/evm/http-evm-reader.test.ts
    bun test core/

The suite checks request validation, exact read sequence, block consistency,
owner response classes, deterministic serialization and evidence binding,
without network access. The next milestone establishes historical observations through the
HTTP adapter on Diana, followed by Arbitrum Sepolia. No wallet, agent, frontend or Solidity change is required here.

References: [EIP-1474](https://eips.ethereum.org/EIPS/eip-1474) and
[EIP-1898](https://eips.ethereum.org/EIPS/eip-1898).
