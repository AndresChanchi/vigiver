# Engineering Standards

Status: normative project guidance. This specifies design and review
requirements, not a claim that every mechanism below is implemented.

## 1. Product purpose and scope

Vigiver helps people and developers adapt blockchain infrastructure when
cryptographic assumptions or administrative controls become inadequate.
Investigate existing contracts, explain actual exposure, determine whether
an intervention is possible, prepare a reviewable proposal, and verify
outcomes. For new contracts, favor explicit, evolvable authorization and
safe successor paths from the start. Protection must not create an
unrecoverable dependency on one wallet, provider, network or algorithm.

Read-only investigation is available without wallet authentication.
Keep user identity, agent attribution, authority, signing and execution
separate. No project-operated backend is required for the initial product.
The absence of a backend does not remove distributed-system failure modes.
Apply reliability, security and observability standards to the browser,
local CLI, RPC adapters, inference adapters and contract integrations.
Do not introduce servers, queues, telemetry vendors or frameworks merely
to satisfy a pattern. Adopt new infrastructure only with a demonstrated
requirement and documented trust, privacy and operational consequences.

## 2. Think above the code

Inspired by Leslie Lamport's specification-first reasoning. Before a
security-sensitive change, identify the actors, state, inputs, outputs,
allowed transitions, external assumptions and trust boundaries. Specify
what must never happen (safety), and what progress or explicit termination
is expected under stated assumptions (liveness). Use precise prose,
transition tables or pseudocode at the simplest useful abstraction level.
Formal verification and TLA+ are not prerequisites for the MVP; introduce
them separately when justified. Testing is not a mathematical proof.

Examples of non-negotiable invariants:

- Read-only investigation cannot sign, broadcast or grant authority.
- A historical replay never silently changes its network, block or source.
- Missing, ambiguous or contradictory evidence cannot become permission.
- A proposal cannot grant itself authority, bypass state checks or claim
  a successful intervention before the postconditions are verified.
- A fresh observation never overwrites the evidence of an older one.

Specify success, refusal and failure behavior before implementation.
For distributed reads state whether observations share a height, hash,
timestamp and source; distinguish consistency checks from atomicity,
finality and independently authenticated state proofs.

## 3. Architecture and implementation

Use descriptive domain modules (Screaming Architecture). Keep portable
logic independent of HTTP, filesystem, wallets, AI, UI and clocks wherever
practical. Inject narrow ports for side effects, cancellation and time.
Runtime validation is required at trust boundaries; static types alone
are not sufficient. Use discriminated outcomes for meaningful domain
states rather than overloaded booleans, nulls or untyped error strings.

Prefer explicit dependencies and immutable, versioned evidence schemas.
Use standard platform APIs first; review and pin necessary dependencies,
record their purpose, provenance, maintenance and supply-chain risks.
Avoid speculative abstraction, generic helpers without a real use case,
provider-specific semantics in domain code and duplicated security rules.
Immutable contract releases, explicit migration and audited compatibility
are the preferred evolution model; do not silently substitute UUPS or
Diamond upgrades. Existing external proxies may be investigated read-only.

## 4. Distributed-system reliability

Treat external calls as unreliable, slow, potentially inconsistent and
untrusted. Each adapter must document:

| Concern | Required design |
|---|---|
| Time | Per-attempt deadline, operation-wide budget, cancellation and bounded waits |
| Resources | Response size, request count, concurrency, graph depth and memory limits as applicable |
| Errors | Typed categories; preserve safe method, phase, status and RPC code where available |
| Retry | Explicit transient allowlist, bounded attempts and delay; obey budget and cancellation |
| Rate limits | Respect provider limits and Retry-After where available; cap delays and request amplification |
| Provider selection | Explicit trusted configuration; no hidden network/source changes |
| Evidence | Pin anchor; verify network and relevant commitments; record provenance and limitations |

Avoid retrying invalid requests, unsupported methods or missing historical
state as if they were transient. A provider error code alone may be
ambiguous; a provider's message can be a diagnostic hint, not proof of
root cause. Unknown errors must not become successful empty results.
Use jittered bounded backoff for concurrent transient retries where
appropriate; document exceptions and test with injected time/randomness.
Respect cancellation, release resources, and avoid leaking pending work.
Bound aggregate work as well as individual calls. Consider circuit
breakers, bulkheads, caching and rate limiting only when measurable
failure modes justify them; document the policy rather than claiming
these patterns exist before implementation. Cache keys must include
network, anchor and relevant source/method context; cached evidence is
never a substitute for fresh authorization checks.

Never automatically retry or fail over signing, broadcasting or any
other state-changing operation. A timeout after submission is ambiguous;
reconcile the operation using its identity and confirmed network state
before considering another explicitly authorized submission.

### Historical replay versus fresh capture

A historical replay uses the recorded anchor and configured source;
pruned state is a distinct failure from an absent contract. If history
is unavailable, preserve the evidence and report the limitation. An
explicitly requested fresh capture resolves a new anchor once and pins
subsequent queries. Keep new evidence separate. Repeated same-anchor
reads improve reproducibility, not independent authentication, archive
availability or consensus finality. Provider changes must be explicit;
never silently splice observations across providers. Multiple provider
observations can be compared with their provenance retained separately.

## 5. Observability without surveillance

Design diagnostics with the feature, not after the first incident. Use
an injectable local event sink, structured events and stable categories.
The browser may keep bounded local diagnostics or offer explicit export;
the CLI may emit JSONL to stderr and machine-readable evidence to stdout.
Do not require a hosted telemetry service. Remote export is a separate,
opt-in feature requiring privacy review. Observability must not change
security decisions or canonical evidence hashes.

For each external operation identify a local correlation ID, provider
label, chain, phase, method, attempt, elapsed duration and outcome where
available. Record safe status/RPC code, retry decision and category;
record anchor or public address only when necessary for the requested
diagnostic and with appropriate privacy controls. Measure using a
monotonic clock; wall-clock timestamps are operational metadata, not
consensus time. Track traffic, latency (including tail latency when enough
samples exist), errors, retries and saturation (in-flight work and queue
pressure). Summarize an operation including partial failures even when
an individual probe normalizes a failure into an unavailable result.
Distinguish original failure from final outcome after retries. Correlate
requests across the client and adapter without trusting arbitrary
provider-supplied identifiers.

Never log private keys, seeds, credentials, authorization headers, raw
provider error messages, unconsumed signatures, personal notes, private
prompts or unnecessary wallet/account information. Do not embed secrets
in endpoint URLs, diagnostic labels or evidence. Bound event sizes,
retention and cardinality. Event sink failures must not fabricate results
or bypass policy; handle them according to the documented local policy.
Use separate deterministic evidence commitments for public observations;
exclude latency, retry counts, trace IDs and incidental diagnostics from
canonical evidence. Establish user-oriented reliability objectives only
when measurements exist; do not invent uptime or performance guarantees.

## 6. Blockchain and cryptographic security

Follow the project's existing Solidity/Foundry conventions, inspired by
Patrick Collins and Cyfrin's security-oriented development practices.
Specify authorization, replay protection, state commitments, failure
atomicity, key provenance, validity, network binding and postconditions.
Review external calls, reentrancy, storage, access control, failure modes,
upgrade authority and lifecycle risks. Favor existing reviewed primitives
and native verification; do not invent cryptographic schemes. Keep gas
and resource bounds explicit. Use compiler/formatter/linter and existing
pinned toolchain; do not upgrade dependencies simply to pass a test.

Account runtime, selector responses and proxy slots are observations,
not automatically verified semantics. Empty code does not prove EOA
status or key ownership. A Safe-like getter, delegated code, proxy,
multisig or account-abstraction interface alone does not prove a specific
signing algorithm or effective policy. Link reviewed source/runtime
commitments, relevant state, permission paths and bypass conditions before
claiming effective authorization. Keep unsupported, unknown, contradictory
and observed states distinct. Do not infer classical-key exposure or
post-quantum protection from a wallet brand, address, ABI or absence of a
known pattern. Distinguish operation-level protection from network-wide,
bridge, settlement and consensus assumptions. QoreChain protection does
not automatically protect contracts on another network.

## 7. Specification-driven testing and verification

TDD is the default for behavior changes: define acceptance and adversarial
cases, demonstrate meaningful RED, implement the smallest correct GREEN,
refactor, and run the cumulative regression gate. Keep each tested
capability and its tests in one coherent commit. Documentation-only changes
need a content/link/diff review, not manufactured RED tests.

Choose applicable tests: deterministic unit, boundary, property/fuzz,
stateful invariant, regression, fork and live testnet integration. Test
malformed data, wrong network, stale anchors, contradictory observations,
missing state, failures mid-operation, deadline/cancellation, resource
exhaustion, transient retry limits, no-secret diagnostics and rejected
unauthorized operations. Use fixtures for determinism; never report a mock
as live evidence. For network-dependent checks preserve reproducible
commands, network/source labels, exact anchors, expected invariants and
actual outputs. No wallet or broadcast for read-only tests. Use disposable
controlled testnet deployments and explicit approval for destructive
lifecycle operations; never replay completed transactions for evidence.

Run the relevant existing checks (Bun, TypeScript strict where supported,
Foundry fmt/lint/test/deep and saved evidence checks). Report exact checks
actually executed, tests passed/failed/skipped and outstanding integration
conditions. A tool or provider blocker is not a passing test. No false
claims of implementation, audit, formal proof or production readiness.

## 8. Delivery, incident response and handoff

A change is ready for review only when its purpose, assumptions, explicit
limits, tests, commands and affected trust boundaries are understandable.
Commit messages follow Conventional Commits; separate unrelated features,
verification and documentation. Stage explicit paths, inspect diffs and
never include AnotacionesPersonales.txt or secrets. Do not reset, rewrite
history, change branches or push without the developer's direction.

For an incident: preserve the original evidence; identify the first failed
operation, compare expected versus actual, collect sanitized diagnostics,
separate observations from hypotheses, reproduce with controlled tests,
fix the root cause or document the external blocker, and add regression
coverage. Avoid masking root causes with unlimited retries or arbitrary
provider substitutions. Record unresolved risks and what evidence would
resolve them. The Arbitrum checkpoint incident is an example: block
headers remained accessible while historical state queries failed at
multiple public endpoints; a new separately anchored snapshot was used.
This does not prove the providers' internal configuration.

For every new session, begin with Git HEAD and the current repository,
not a prior AI's narrative. Read AGENTS.md, this document, CURRENT_STATE,
ROADMAP and ARCHITECTURE, then the relevant actual code, tests and evidence.
Summarize verified capabilities, open assumptions, next coherent change,
acceptance criteria, and the validation that is still required. If source
is inaccessible or a local commit is not published, explicitly distinguish
known local output from independently inspected repository state. Never
invent a file, tool result, test count or artifact. Update milestone docs
only after the relevant acceptance criteria pass. Keep progress moving
with independently testable batches; stop at a genuine security or
infrastructure gate rather than guessing. Explain the effect to humans,
with inspectable technical evidence underneath.

## 9. References and interpretation

These references inform Vigiver's own standards, not claims of endorsement
or a requirement to adopt all their tools.

- Leslie Lamport, [A High-Level View of TLA+](https://lamport.azurewebsites.net/tla/high-level-view.html): precise reasoning above code.
- Patrick Collins / Cyfrin Updraft, [Foundry testing fundamentals](https://updraft.cyfrin.io/courses/foundry/smart-contract-lottery/setup-solidity-lottery-tests): test structure and practical smart-contract development.
- Google SRE, [Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/): observable behavior and golden signals.
- Google SRE, [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/): retry amplification and overload.
