# MVP — delivery and acceptance

The submission demonstrates an evidence-backed cryptographic resilience workflow, not a comprehensive contract audit. The client is static, self-custodial and testnet-only.

## Judge walkthrough

1. Open the [published demo](https://gateway.irys.xyz/GtNmfzjLyLc7WTXskAprNyBUfzW8KdENLWfN2AE6kXKD/) without a wallet. Review the overview and vision.
2. Investigate one of the three selected Arbitrum Sepolia contracts or the historical Diana reference. Select saved evidence or supported live observations, choose deterministic analysis or an optional user-connected model, and inspect the report. External chat interpretation and JSON export are optional.
3. Open ID to verify Concordium native agent #1599 and the exact anchored public card. A separate signed review may be verified if supplied; no signing key is distributed.
4. For an actual migration, connect a funded registered QoreX coin-60 Diana account. Create an isolated workspace, activate PQ protection, inspect/simulate the intended operation, authorize explicitly and reconcile. The release path returns only that workspace's control and still requires the admitted PQ key. Historical protected execution remains separately verifiable without funds or signing.
5. Inspect the [CI results](https://github.com/AndresChanchi/vigiver/actions/workflows/ci.yml), [deployment manifests](../contracts/deployments/diana/), [QCAI reports](AUDIT.md) and [Irys release](../deployments/irys/testnet-v1.json).

## Evidence and limits

- The historical protected operation and public hub deployment have preserved evidence. A new user's live operation requires fresh account, chain, key, state, simulation and explicit consent; a previous transaction does not prove the next one.
- The application implements bounded advisory inference and identity verification. It does not run a permanent autonomous service, assert AI authorship of every review, or couple agent identity to spending rights.
- The developer reported the Irys demo functional and the publisher verified all 12 served files. Comprehensive release-origin wallet, model and browser combinations remain a manual acceptance exercise, documented in [Design](../apps/web/product/DESIGN.md).
- The two QCAI reports concern the canonical encoding library, not the entire deployed stack; see [scope](AUDIT.md).

The project targets both QoreChain Build Before Q-Day and Concordium Trusted Agents. Submission-specific video, category and platform fields are maintained by the developer. Earlier checked requirements and dates remain in [the historical submission checklist](https://github.com/AndresChanchi/vigiver/blob/9923afc/docs/MVP.md). No payment, hosted-agent endpoint, arbitrary target support or production recovery is claimed.
