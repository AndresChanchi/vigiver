// SPDX-License-Identifier: MIT OR Apache-2.0
import { assessAdministrativeAuthority, type AuthorityFinding } from "./administrative-authority.ts";
export type MitigationOutcome = "transfer-path-conditional" | "onward-transfer-unsupported" | "insufficient-evidence" | "unsupported-target";
export interface MitigationFinding {
    readonly schema: "vigiver-mitigation-finding-v1";
    readonly authority: AuthorityFinding;
    readonly outcome: MitigationOutcome;
    readonly requiredChecks: readonly string[];
    readonly executionAuthorized: false;
}
/** Read-only advisory. Recompute assessment rather than accepting agent claims. */
export async function assessMitigation(target: unknown, controller?: unknown): Promise<MitigationFinding> {
    const authority = await assessAdministrativeAuthority(target,controller);
    let outcome: MitigationOutcome;
    let requiredChecks: readonly string[] = [];
    switch (authority.kind) {
        case "owner-address-observed":
            outcome = "transfer-path-conditional";
            requiredChecks = ["refresh-target-and-owner", "establish-owner-execution-capability", "verify-recipient-controller-configuration-and-key", "review-irreversible-v1-ownership-transfer", "simulate-exact-operation", "obtain-explicit-authorization", "verify-postconditions"];
            break;
        case "reference-controller-observed": outcome = "onward-transfer-unsupported"; break;
        case "empty-runtime": case "unrecognized-runtime": outcome = "unsupported-target"; break;
        default: outcome = "insufficient-evidence";
    }
    return {schema:"vigiver-mitigation-finding-v1",authority,outcome,requiredChecks,executionAuthorized:false};
}
