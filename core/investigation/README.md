# EVM investigation — observation boundary v1

Status: deterministic collector, tested using a simulated read port.
Live JSON-RPC transport and network integration are separate milestones.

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

## Test and next step

From the repository root:

    bun test core/investigation/evm/contract-observation.test.ts
    bun test core/

The suite checks request validation, exact read sequence, block consistency,
owner response classes, deterministic serialization and evidence binding,
without network access. The next milestone introduces a bounded HTTP
JSON-RPC read adapter and historical observations on Diana and Arbitrum
Sepolia. No wallet, agent, frontend or Solidity change is required here.

References: [EIP-1474](https://eips.ethereum.org/EIPS/eip-1474) and
[EIP-1898](https://eips.ethereum.org/EIPS/eip-1898).
