// SPDX-License-Identifier: MIT OR Apache-2.0
import { verifyObservationEvidence } from "../evm/observation-integrity.ts";

// Reviewed Diana deployment manifest + historical runtime commitments. These
// identify only the reference instances, not all contracts with an owner().
export const DIANA_REFERENCE = Object.freeze({
    chainId: "9800",
    target: "0x37cc067155d284bcd7f1829d5a021ba8ca2aa914",
    targetRuntime: "0x0b2ff5a421061528a2a1009b9c6fa12cb5230e15ed9684c036ac54ccdb3be9de",
    controller: "0x6ea3e831c40f941691765e9e34c6e80f0bc948e3",
    controllerRuntime: "0xefc88baae4839e8662bd555c816ebedeb4d4cf2ba8d6eedff324244dda7dce31",
    sourceRevision: "d2af9300deb70d1602e6ba81fcc852e0a8f6044a",
});
export type AuthorityKind = "empty-runtime" | "unrecognized-runtime" | "owner-unresolved" | "owner-address-observed" | "controller-unconfirmed" | "reference-controller-observed";
export interface AuthorityFinding {
    readonly schema: "vigiver-administrative-authority-v1";
    readonly trust: "rpc-observation";
    readonly chainId: string;
    readonly address: string;
    readonly blockHash: string;
    readonly blockNumber: string;
    readonly sourceId: string;
    readonly kind: AuthorityKind;
    readonly ownerProbeAddress: string | null;
    readonly evidenceHashes: readonly string[];
    readonly recognizedTarget: boolean;
}
/** No signer identity, key algorithm, live policy status or reachability inferred. */
export async function assessAdministrativeAuthority(targetInput: unknown, controllerInput?: unknown): Promise<AuthorityFinding> {
    const t = await verifyObservationEvidence(targetInput);
    const o = t.observation, p = o.ownerProbe.result;
    const owner = p.kind === "returned-address" ? p.address : null;
    const r = DIANA_REFERENCE;
    const recognized = o.chainId === r.chainId && o.address === r.target && o.runtime.sha256 === r.targetRuntime;
    let kind: AuthorityKind;
    const hashes = [t.evidenceHash];
    if (o.runtime.bytes === 0) kind = "empty-runtime";
    else if (!recognized) kind = "unrecognized-runtime";
    else if (!owner) kind = "owner-unresolved";
    else if (owner !== r.controller) kind = "owner-address-observed";
    else kind = "controller-unconfirmed";
    if (controllerInput !== undefined) {
        const c = await verifyObservationEvidence(controllerInput), co = c.observation;
        if (co.chainId !== o.chainId || co.block.hash !== o.block.hash || co.block.number !== o.block.number ||
            co.block.timestamp !== o.block.timestamp || co.sourceId !== o.sourceId || co.address !== r.controller) {
            throw new Error("Controller observation context mismatch");
        }
        if (kind !== "controller-unconfirmed") throw new Error("Unexpected controller observation");
        hashes.push(c.evidenceHash);
        if (co.runtime.sha256 === r.controllerRuntime) kind = "reference-controller-observed";
    }
    return {schema:"vigiver-administrative-authority-v1",trust:"rpc-observation",chainId:o.chainId,address:o.address,
        blockHash:o.block.hash,blockNumber:o.block.number,sourceId:o.sourceId,kind,ownerProbeAddress:owner,evidenceHashes:hashes,recognizedTarget:recognized};
}
