# Security Assessment

This document records Vigiver's automated security assessments,
their scope, findings, engineering responses and supporting evidence.

## Scope

The initial QCAI assessment covers AuthorizationMessage.sol,
the canonical serialization library used by the post-quantum
authorization controller.

This assessment does not cover the complete application.

## QCAI Stage 1

| Property | Value |
| --- | --- |
| Date | 2026-11-30 |
| Auditor | QCAIA - QoreChain AI Security Engine |
| Audit ID | QCAIA-1796074849216-C2171214 |
| Component | AuthorizationMessage.sol |
| Blockchain setting | Ethereum |
| Framework | EVM/Solidity |
| Security score | 95/100 |
| Overall risk | LOW |
| Quantum readiness | Not scored |
| Critical findings | 0 |
| High findings | 0 |
| Medium findings | 0 |
| Low findings | 0 |
| Informational findings | 2 |

### Evidence

- [Original online report](https://qorechain-audit-reports-362958365954.s3.amazonaws.com/audits/QCAIA-1796074849216-C2171214/report.html)
- [Preserved PDF report](audit/2026-11-30-qcai-stage-1.pdf)
- [Source code](../contracts/src/authorization/AuthorizationMessage.sol)

Baseline repository revision:

    71edb92c1ffd8d3c9e256dc5a9b432f8d451585b

Source SHA-256 reported by QCAI:

    4ba5c131216d0e11caa496768708fcfac28792bedbe0bb1825e3ddd5da7c54c1

Preserved PDF SHA-256:

    6a80955dda2e3de6fbbb994c6a29a6620d447153ff24b48f6ff7a7ffec7dad6a

### Findings

| ID | Finding | Severity | Auditor status |
| --- | --- | --- | --- |
| ETH-001 | No Direct State Modifications | INFO | Open |
| ETH-002 | String Concatenation in Library Functions | INFO | Open |

ETH-001 concerns access control in contracts consuming the library.

ETH-002 concerns memory allocation and potential gas costs
associated with string concatenation.

### Engineering response

#### ETH-001 - No Direct State Modifications

Disposition: No contract change required.

AuthorizationMessage is intentionally a pure serialization library.
Access control belongs to ProtectedAuthorizationController.

Existing verification:

- testRejectsWrongAuthority
- testRejectsCopiedAuthorizationFromAnotherExecutor
- testRejectsSuccessfulAuthorizationReplay
- testRejectsReentrantNextNonceAuthorization

#### ETH-002 - String Concatenation in Library Functions

Disposition: No contract change required.

All 15 authorization fields have bounded Solidity types.
The existing maximum_encoding_boundary reference vector
produces a 981-byte canonical message and a 1014-byte
framed signing input.

The domain and signing prefix are already constants.

No unbounded user-controlled strings are accepted.
Assembly-based optimizations are deferred until justified
by measured performance requirements.

Existing verification:

- testMatchesIndependentReferenceVectors
- testBindsEveryEnvelopeField
- testFuzzBindsModifiedField
- testFuzzPreservesExactSigningDomain

Preserving exact cryptographic interoperability takes
precedence over speculative gas optimizations.


## QCAI Stage 2

Status: Completed within the documented assessment scope.

| Property | Value |
| --- | --- |
| Date | 2026-11-30 |
| Component | AuthorizationMessage.sol |
| Blockchain setting | Ethereum |
| Security score | 95/100 |
| Overall risk | LOW |
| Quantum readiness | Not scored |
| Informational findings | 2 |
| Critical, high, medium or low findings | 0 |

### Evidence

- [Preserved PDF report](audit/2026-11-30-qcai-stage-2.pdf)

Preserved PDF SHA-256:

    df5f99c35d49643f1e1e10e650825b5306548a0ba4084467bdf04cd7b1003ef8

The developer resubmitted the same source file using the same
blockchain setting. Production Solidity sources remain unchanged
relative to the Stage 1 baseline revision.

The second PDF does not expose an audit ID or source hash.
Consequently, it does not independently authenticate the
submitted source bytes.

### Comparison

| Finding | Stage 1 | Stage 2 | Engineering disposition |
| --- | --- | --- | --- |
| No Direct State Modifications | INFO | INFO | No source change required |
| String Concatenation | INFO | INFO | Optimization deferred |

Stage 2 reiterates the need for input validation in consuming
contracts and suggests fixed-size representations to reduce gas.

The controller already enforces application authorization.
The canonical encoder operates on bounded typed fields.

Replacing the canonical ASCII representation with bytes32
would not preserve the existing signing protocol. Internal
fixed-size buffer optimizations may be evaluated independently
if measured performance requirements justify them.

No new findings were reported.

## Assessment conclusion

Both QCAI stages reported 95/100, LOW overall risk and
two informational findings.

The engineering review did not identify a justified source
change in response to these findings.

The existing authorization protocol and its interoperability
are preserved. Future gas optimizations require measurement
and byte-for-byte compatibility tests.

The two-stage assessment is recorded for the selected library.
This is not an audit of the full contract system. On 2026-12-01 the
developer confirmed that the two-stage QCAI requirement is complete
for this MVP; no further QCAI submission task remains. This is a
developer confirmation, not an independently reproduced organizer decision.

## Limitations

The assessment scope is restricted to AuthorizationMessage.sol
under the available testnet audit credit budget.

QCAI is an automated assessment and does not constitute
a comprehensive independent security audit or formal verification.

The existing historical Diana deployment predates this assessment.

## References

- [QoreChain Builder FAQ](https://build.qorechain.io/faq)
- [Authorization specification](../contracts/specifications/AUTHORIZATION.md)
- [Engineering standards](ENGINEERING_STANDARDS.md)
- [Security policy](../SECURITY.md)
