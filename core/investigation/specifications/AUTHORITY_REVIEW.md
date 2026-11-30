# External authority investigation v1

Status: specification for a bounded, read-only investigation; not proof of
privilege, signature policy, quantum resistance or permission to execute.

## Inputs and invariants

An explicitly configured EVM read port and a canonical target observation
identify the chain, source, height, hash and timestamp. One fresh capture
resolves latest once. Historical reproduction always uses the saved anchor
and provider. No implicit fallback, wallet, signing or transaction methods.

The administrative account collector accepts at most eight input addresses,
normalizes and deduplicates them, and collects exact-anchor runtime and
owner-probe observations. Self references reuse target evidence. A required
code or anchor failure terminates the investigation rather than manufacturing
an empty account. The graph combines role-getter and known proxy-slot signals
with observed endpoint nodes. At most twelve unique nodes and depth one;
no recursive calls, transitive authority or recursive ownership proof.
Conflicting node evidence terminates the investigation. Unknown or unavailable
getters are not absence of authority. Unavailable or malformed storage blocks
capture of a complete report.

Canonical ERC-1167 bytecode and EIP-7702 delegation-indicator format may be
recognized by exact byte patterns. The latter alone does not establish chain
activation or policy; neither pattern proves a signer, multisig threshold,
key algorithm or post-quantum property. Empty code is not proof of an EOA.
No account-abstraction, Safe or other authorization implementation is
certified by this version. Format references are hints for subsequent review,
not recursively expanded edges.

A proposal is a review plan: role transfer, upgrade-authority review, or
replacement/migration review. These are alternatives to investigate, not
assertions of feasibility. Cryptographic exposure and PQ protection remain
`not-established` until deployed semantics, authority, keys, alternate paths,
chain-local enforcement, and migration/recovery are supported by evidence.
`executionAuthorized` is always false. No calldata or transactions generated.
The consumer must not elevate a report into authority or a signing request.

## Reliability and evidence

A live operation performs two complete collections with the same anchor
and provider; both settle and must serialize identically. Run one public
demo target per operation. Each operation has at most two concurrent
collection branches, 400 actual HTTP fetch attempts (including retries),
and a 120-second network-operation budget. The existing transport retains
its 15-second per-attempt deadline, response limits and transient retry
policy. On budget exhaustion no new network fetch starts; cancellation
propagates to in-flight fetches. The callback awaits all work and the final
result is rejected even if a probe caught the budget error. Cooperative
cancellation is not a hard real-time guarantee against a stalled or
nonconforming runtime. Local JSONL telemetry records attempt outcomes and
operation summary; no latency or counters enter canonical evidence.

The report commitment covers UTF-8 JSON.stringify(report), not generic JSON
canonicalization. The report stores the full graph, underlying node evidence,
raw proxy/getter observations and derived review plan. Saved reports have a
16 MiB file limit. Offline checking verifies the envelope commitment and
canonical node evidence/context; it does not independently rederive all
extended role/slot semantics or authenticate the RPC. A fabricated consistent
report can still pass self-consistency. Exact reproduction additionally
requires live access to the saved anchor. Preserve earlier evidence even if
that access is lost. Fresh reports are separate from historical reports and
from one another. The provider label is provenance metadata, not attestation.

## References

- https://eips.ethereum.org/EIPS/eip-1167
- https://eips.ethereum.org/EIPS/eip-7702
- [Engineering Standards](../../../docs/ENGINEERING_STANDARDS.md)
