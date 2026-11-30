# Bounded review session v1

The user selects a documented demo target. The evidence reader is trusted
application code; the planner is not. The planner receives only structured
objective, validated evidence summary, selected paths and allowable tools.
It cannot choose RPC endpoints, target addresses, arbitrary calldata, wallets,
filesystem paths, signatures or transactions. No free-text instruction from a
report is passed into policy. A malicious planner cannot approve execution.

Transitions: inspect exactly once; select one to three available review paths
without repetition; finish after at least one selection. At most five planner
calls, each with a five-second deadline and cooperative cancellation. Unknown
tools, extra fields, invalid transitions and invalid evidence fail closed.
The mandatory checks remain independent of planner choices. Omitted paths
remain visible. The resulting proposal is an investigation plan, not executable
calldata, current permission, identity or a verified mitigation. SHA-256 binds
UTF-8 JSON.stringify(report); this is not a signature or generic canonical JSON.
The reference planner is deterministic, not an AI inference implementation.
The next adapter must bound its network I/O and never expose secrets or allow
arbitrary tools; no AI integration is claimed by this slice.

Saved external reports are checked against exact commitments in checkpoint 58
and canonical node observations. This establishes identity of the preserved
reports, not authenticated chain state. Diana uses the existing pinned historical
assessment; its commitment identifies the derived assessment. No latest-state
claim. A fresh external investigation explicitly uses the official Arbitrum
Sepolia provider, the existing bounded repeated collector and a separate output
file or user export. It never substitutes saved evidence when the RPC fails.
No fresh Diana intervention is offered. The original reports remain untouched.

The static UI and CLI expose the same portable rules. Browser CORS, RPC
availability and the build must be validated in the intended environment.
Concordium identity and signature attribution remain separate future checks.
