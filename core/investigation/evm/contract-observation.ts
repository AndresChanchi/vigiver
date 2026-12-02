// SPDX-License-Identifier: MIT OR Apache-2.0

export interface EvmReadPort {
    chainId(): Promise<unknown>;
    block(reference: string): Promise<unknown>;
    code(address: string, block: string): Promise<unknown>;
    call(transaction: Readonly<{
        to: string; from: string; data: string; gas: string; value: string;
    }>, block: string): Promise<unknown>;
}

export interface ObservationRequest {
    readonly chainId: bigint;
    readonly address: string;
    readonly sourceId: string;
    readonly block?: bigint;
}

export type OwnerObservation =
    | { readonly kind: "not-probed"; readonly reason: "empty-code" }
    | { readonly kind: "returned-address"; readonly address: string; readonly raw: string }
    | { readonly kind: "returned-zero-address"; readonly address: string; readonly raw: string }
    | { readonly kind: "noncanonical-return"; readonly raw: string }
    | { readonly kind: "invalid-response" }
    | { readonly kind: "call-unavailable" };

export interface ContractObservation {
    readonly schema: "vigiver-evm-observation-v1";
    readonly sourceId: string;
    readonly chainId: string;
    readonly address: string;
    readonly block: Readonly<{ number: string; hash: string; timestamp: string }>;
    readonly consistency: "height-rechecked";
    readonly trust: "rpc-observation";
    readonly runtime: Readonly<{ code: string; bytes: number; sha256: string }>;
    readonly ownerProbe: Readonly<{
        from: string; data: string; gas: string; value: string;
        result: OwnerObservation;
    }>;
}

export interface ObservationEvidence {
    readonly observation: ContractObservation;
    readonly evidenceJson: string;
    readonly evidenceHash: string;
}

const ZERO = "0x" + "0".repeat(40);
const OWNER_SELECTOR = "0x8da5cb5b";
const PROBE_GAS = "0x30d40"; // 200,000 gas, an observation budget only.
const MAX_CODE_BYTES = 131072;
const MAX_RETURN_BYTES = 4096;
const UINT256_LIMIT = 1n << 256n;

function quantity(value: unknown): bigint {
    if (typeof value !== "string" || value.length > 66 ||
        !/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(value)) {
        throw new TypeError("Invalid RPC quantity");
    }
    return BigInt(value);
}

function hexData(value: unknown, maximum: number): string {
    if (typeof value !== "string" || value.length > 2 + maximum * 2 ||
        !/^0x(?:[0-9a-fA-F]{2})*$/.test(value)) {
        throw new TypeError("Invalid or oversized RPC data");
    }
    return value.toLowerCase();
}

function address(value: string): string {
    if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
        throw new TypeError("Invalid EVM address");
    }
    return value.toLowerCase();
}

function header(value: unknown) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new TypeError("Missing block header");
    }
    const h = value as Record<string, unknown>;
    const hash = hexData(h.hash, 32);
    if (hash.length !== 66) throw new TypeError("Invalid block hash");
    return { number: quantity(h.number), hash, timestamp: quantity(h.timestamp) };
}

function toBytes(data: string): Uint8Array {
    return Uint8Array.from(data.slice(2).match(/../g) ?? [], x => parseInt(x, 16));
}

async function sha256(bytes: Uint8Array): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes));
    return "0x" + Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

function decodeOwner(value: unknown): OwnerObservation {
    let raw: string;
    try { raw = hexData(value, MAX_RETURN_BYTES); }
    catch { return { kind: "invalid-response" }; }
    if (!/^0x0{24}[0-9a-f]{40}$/.test(raw)) {
        return { kind: "noncanonical-return", raw };
    }
    const owner = "0x" + raw.slice(26);
    return owner === ZERO
        ? { kind: "returned-zero-address", address: owner, raw }
        : { kind: "returned-address", address: owner, raw };
}

/** Collects RPC observations only; never establishes administrative authority. */
export async function observeContract(
    reader: EvmReadPort,
    request: ObservationRequest,
): Promise<ObservationEvidence> {
    const target = address(request.address);
    const { chainId, block, sourceId } = request;
    if (typeof chainId !== "bigint" || chainId <= 0n || chainId >= UINT256_LIMIT ||
        (block !== undefined && (typeof block !== "bigint" || block < 0n || block >= UINT256_LIMIT))) {
        throw new RangeError("Invalid requested network or block");
    }
    if (typeof sourceId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(sourceId)) {
        throw new TypeError("Invalid public source label");
    }
    if (quantity(await reader.chainId()) !== chainId) throw new Error("Unexpected chain ID");
    const initial = header(await reader.block(block === undefined ? "latest" : "0x" + block.toString(16)));
    if (block !== undefined && initial.number !== block) throw new Error("Unexpected block height");
    const tag = "0x" + initial.number.toString(16);
    const code = hexData(await reader.code(target, tag), MAX_CODE_BYTES);
    const probe = { to: target, from: ZERO, data: OWNER_SELECTOR, gas: PROBE_GAS, value: "0x0" };
    let result: OwnerObservation;
    if (code === "0x") {
        result = { kind: "not-probed", reason: "empty-code" };
    } else {
        let response: unknown;
        let available = true;
        try { response = await reader.call(probe, tag); }
        catch { available = false; }
        result = available ? decodeOwner(response) : { kind: "call-unavailable" };
    }
    const final = header(await reader.block(tag));
    if (final.number !== initial.number || final.hash !== initial.hash || final.timestamp !== initial.timestamp) {
        throw new Error("Block changed during observation");
    }
    if (quantity(await reader.chainId()) !== chainId) throw new Error("Chain changed during observation");
    const observation: ContractObservation = {
        schema: "vigiver-evm-observation-v1",
        sourceId,
        chainId: chainId.toString(10),
        address: target,
        block: { number: initial.number.toString(10), hash: initial.hash, timestamp: initial.timestamp.toString(10) },
        consistency: "height-rechecked",
        trust: "rpc-observation",
        runtime: { code, bytes: (code.length - 2) / 2, sha256: await sha256(toBytes(code)) },
        ownerProbe: { from: ZERO, data: OWNER_SELECTOR, gas: PROBE_GAS, value: "0x0", result },
    };
    // Schema-specific deterministic serialization, not generic JSON canonicalization.
    const evidenceJson = JSON.stringify(observation);
    return { observation, evidenceJson, evidenceHash: await sha256(new TextEncoder().encode(evidenceJson)) };
}
