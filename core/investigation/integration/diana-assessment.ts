// SPDX-License-Identifier: MIT OR Apache-2.0
import { verifyObservationEvidence } from "../evm/observation-integrity.ts";
import { assessMitigation, type MitigationFinding } from "../assessment/mitigation.ts";

// Exact commitments of the reproduced commit-35 reference observations.
const checkpoint = [
    ["target-deployed","target","0x7aa6ffc27101cf53966b662a1ba0d6577cd0c60d59a136092f537714b918d169"],
    ["controller-deployed","target","0x3caffb46b255f52d05cf3989fd29f12ff4d4f20dd32731aa54ac69eceafcaab1"],
    ["controller-deployed","controller","0xa9fe5022cc5cf0ba3a4e273889aa3a3e3cbc1e164248306f24d7ed68b7fe63e0"],
    ["ownership-migrated","target","0x3e44cda05a076338852edaefe32f58cdc112012fd809eb9e85b573bd690af51b"],
    ["ownership-migrated","controller","0xbb5df1ce94726383debaafb12034ccf24865a77600a9e8606b581cfb2a3c10a8"],
    ["protected-executed","target","0xb0a96eba3fa33fb14e15cf1933f9e99dc1676532cc87b0905cd1d1921b352492"],
    ["protected-executed","controller","0x936c2768f4144c310adec851482eee2f6393145549a9e2278549411c3a9f80f7"],
] as const;
function object(value: unknown): Record<string,unknown> {
    if(typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid reference bundle");
    return value as Record<string,unknown>;
}
export interface DianaAssessmentReport {
    readonly schema: "vigiver-diana-assessment-v1";
    readonly scope: "historical-reference-only";
    readonly trust: "rpc-observation";
    readonly observationHashes: readonly string[];
    readonly findings: readonly {readonly stage: string; readonly finding: MitigationFinding}[];
}
/** Reassess exact historical evidence, never contact a network or construct transactions. */
export async function assessDianaHistory(input:unknown): Promise<DianaAssessmentReport> {
    const bundle=object(input);
    if(bundle.schema!=="vigiver-diana-authorization-observations-v1" || bundle.trust!=="rpc-observation" ||
        !Array.isArray(bundle.records) || bundle.records.length!==checkpoint.length) throw new Error("Unexpected reference bundle");
    const observations=[];
    for(let i=0;i<checkpoint.length;i++) {
        const record=object(bundle.records[i]);
        const [stage,role,hash]=checkpoint[i]!;
        if(record.stage!==stage || record.role!==role) throw new Error("Unexpected reference record order");
        const e=await verifyObservationEvidence(record.evidence);
        if(e.evidenceHash!==hash) throw new Error("Reference evidence commitment mismatch");
        observations.push(e);
    }
    const findings=[];
    for(const [target,controller] of [[0,-1],[1,-1],[3,4],[5,6]] as const) {
        findings.push({stage:checkpoint[target][0],finding:await assessMitigation(observations[target],controller<0?undefined:observations[controller])});
    }
    return {schema:"vigiver-diana-assessment-v1",scope:"historical-reference-only",trust:"rpc-observation",
        observationHashes:observations.map(e=>e.evidenceHash),findings};
}
