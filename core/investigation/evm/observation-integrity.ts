// SPDX-License-Identifier: MIT OR Apache-2.0
import { observeContract, type ObservationEvidence } from "./contract-observation.ts";

function object(value: unknown): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid observation evidence");
    return value as Record<string, unknown>;
}
function quantity(value: unknown): bigint {
    if (typeof value !== "string" || value.length > 78 || !/^(0|[1-9][0-9]*)$/.test(value)) throw new Error("Invalid observation quantity");
    const n = BigInt(value);
    if (n >= 1n << 256n) throw new Error("Invalid observation quantity");
    return n;
}
function tag(n: bigint): string { return "0x" + n.toString(16); }

/** Reconstruct the exact v1 observation from bounded, parsed JSON data.
 * Integrity is self-consistency, not authentication of the RPC source. */
export async function verifyObservationEvidence(input: unknown): Promise<ObservationEvidence> {
    const envelope = object(input);
    if (typeof envelope.evidenceJson !== "string" || envelope.evidenceJson.length > 280_000 ||
        typeof envelope.evidenceHash !== "string" || !/^0x[0-9a-f]{64}$/.test(envelope.evidenceHash)) throw new Error("Invalid evidence commitment");
    const o = object(JSON.parse(envelope.evidenceJson));
    const b = object(o.block), runtime = object(o.runtime), probe = object(o.ownerProbe), result = object(probe.result);
    const chainId = quantity(o.chainId), height = quantity(b.number), timestamp = quantity(b.timestamp);
    if (typeof o.address !== "string" || typeof o.sourceId !== "string") throw new Error("Invalid observation identity");
    const rebuilt = await observeContract({
        async chainId() { return tag(chainId); },
        async block() { return { number: tag(height), hash: b.hash, timestamp: tag(timestamp) }; },
        async code() { return runtime.code; },
        async call() {
            if (result.kind === "call-unavailable") throw new Error("Recorded unavailable call");
            if (result.kind === "invalid-response") return null;
            return result.raw;
        },
    }, { chainId, address: o.address, sourceId: o.sourceId, block: height });
    if (rebuilt.evidenceJson !== envelope.evidenceJson || rebuilt.evidenceHash !== envelope.evidenceHash ||
        JSON.stringify(envelope.observation) !== rebuilt.evidenceJson || Object.keys(envelope).length !== 3) {
        throw new Error("Observation integrity mismatch");
    }
    return rebuilt;
}
