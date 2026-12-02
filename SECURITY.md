# Security

Vigiver explores mechanisms for investigating, protecting, and recovering blockchain infrastructure.

Because the project itself operates within a security-sensitive domain, independent research and responsible disclosure are encouraged.

## Current scope

The project is under active development and initially targets test networks.

Experimental contracts, signing mechanisms, and recovery workflows should not be used to protect production assets.

A successful test or automated security assessment does not establish that a system is free of vulnerabilities.

## Public sandbox limitations

The public testnet hub creates one isolated target per user. Protection transfers its administrative ownership to the hub; exact PQ-authorized release returns it to that same original user. Reactivation increments the policy epoch and does not reset the nonce. The admitted PQ key is required even for release; loss or rotation may lock the workspace. No deployer override, arbitrary target support, successor migration or recovery without that key. This is not a migration of wallet keys or funds. Native admission and application authorization are independent.

Browser-origin and gateway integrity, wallet extensions, RPC trust, CORS, user-selected model credentials and locally encrypted key handling remain relevant security boundaries. The Irys SDK retains a documented low-severity legacy advisory; see [publisher policy](tools/irys-publisher/README.md). QCAI reports cover only the canonical authorization encoding library.

## Historical Authorization v1 limitations

The verified testnet controller protects one directly deployed reference target and explicitly supported operations. Ownership migration is immediate; the deployed controller cannot transfer ownership onward or recover lost authority. Permanent revocation cannot be undone. Native key synchronization is disabled.

Replay and classical-only rejection were demonstrated with eth_call, not mined reverts. Native failure fees and budget settlement remain unverified. Public RPC observations do not establish independently anchored post-quantum consensus. Never publish private keys, recovery material, personal notes or still-executable authorization signatures.

## Reporting vulnerabilities

If you discover a vulnerability that could affect users, assets, authorization mechanisms, or contract integrity, please avoid publishing exploitable details before they can be reviewed.

Use GitHub's private vulnerability reporting feature if it is enabled for this repository. Otherwise, request a private communication channel without exposing the vulnerability publicly.

Useful information includes the affected component, reproduction steps, expected behavior, observed behavior, and potential impact.

Never include real private keys or personal information.

## Research responsibly

Use local environments, forks, test networks, and systems for which you have authorization.

The project welcomes reproducible evidence and constructive criticism. Its security claims should remain open to investigation and independent verification.

Security findings will inform subsequent tests, fixes, and contract releases.
