// SPDX-License-Identifier: MIT OR Apache-2.0
import { observeContract, type EvmReadPort, type ObservationEvidence } from "./contract-observation.ts";
import { verifyObservationEvidence } from "./observation-integrity.ts";
import { assessMitigation, type MitigationFinding } from "../assessment/mitigation.ts";

export interface BatchRequest {
    readonly chainId: bigint;
    readonly sourceId: string;
    readonly addresses: readonly string[];
    readonly block?: bigint;
}
export interface ContractBatch {
    readonly schema: "vigiver-evm-contract-batch-v1";
    readonly trust: "rpc-observation";
    readonly observations: readonly ObservationEvidence[];
    readonly findings: readonly MitigationFinding[];
}
function require(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}
function addresses(input: readonly string[]): string[] {
    require(Array.isArray(input) && input.length >= 1 && input.length <= 8, "Expected 1–8 addresses");
    const normalized = Array.from(input, a => {
        require(typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a), "Invalid target address");
        return a.toLowerCase();
    });
    require(new Set(normalized).size === normalized.length, "Duplicate target address");
    return normalized;
}
function sameAnchor(a: ObservationEvidence, b: ObservationEvidence): boolean {
    const x = a.observation, y = b.observation;
    return x.chainId === y.chainId && x.sourceId === y.sourceId &&
        x.block.number === y.block.number && x.block.hash === y.block.hash && x.block.timestamp === y.block.timestamp;
}
async function derive(observations: readonly ObservationEvidence[]): Promise<ContractBatch> {
    addresses(observations.map(e => e.observation.address));
    require(observations.every(e => sameAnchor(observations[0]!, e)), "Batch anchor mismatch");
    const findings: MitigationFinding[] = [];
    // No cross-contract permission inference. Reference-controller assessment remains separate.
    for (const e of observations) findings.push(await assessMitigation(e));
    return { schema: "vigiver-evm-contract-batch-v1", trust: "rpc-observation", observations, findings };
}
/** Collect at one height, resolving latest only for the first observation. */
export async function collectContractBatch(reader: EvmReadPort, request: BatchRequest): Promise<ContractBatch> {
    const targets = addresses(request.addresses);
    const observations: ObservationEvidence[] = [];
    for (const address of targets) {
        const first = observations[0];
        const e = await observeContract(reader, { chainId: request.chainId, sourceId: request.sourceId,
            address, block: first ? BigInt(first.observation.block.number) : request.block });
        if (first) require(sameAnchor(first, e), "Batch anchor mismatch");
        observations.push(e);
    }
    // The final observation itself rechecks the height and chain. This is not atomicity or finality proof.
    return derive(observations);
}
/** Recompute all findings from canonical evidence, not from caller-supplied classifications. */
export async function verifyContractBatch(input: unknown): Promise<ContractBatch> {
    require(typeof input === "object" && input !== null && !Array.isArray(input), "Invalid batch");
    const b = input as Record<string, unknown>;
    require(b.schema === "vigiver-evm-contract-batch-v1" && b.trust === "rpc-observation" && Array.isArray(b.observations) && b.observations.length >= 1 && b.observations.length <= 8, "Invalid batch schema or size");
    const observations: ObservationEvidence[] = [];
    for (const e of b.observations) observations.push(await verifyObservationEvidence(e));
    const rebuilt = await derive(observations);
    require(JSON.stringify(b) === JSON.stringify(rebuilt), "Batch integrity mismatch");
    return rebuilt;
}
export function serializeContractBatch(batch: ContractBatch): string { return JSON.stringify(batch, null, 2) + "\n"; }
