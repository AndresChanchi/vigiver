// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EvmReadPort } from "./contract-observation.ts";

export type EvmReadErrorKind =
    | "invalid-request" | "timeout" | "transport" | "http-status"
    | "response-too-large" | "invalid-json" | "invalid-envelope" | "rpc-error";

export type RpcErrorCategory = "historical-state-unavailable-hint" | "rate-or-resource-limit" | "method-unavailable" | "invalid-parameters" | "call-execution-error" | "unclassified-rpc-error";
function classifyRpcError(code:number,message:string):RpcErrorCategory {
    const m=message.slice(0,4096).toLowerCase();
    if(/missing trie node|historical.state|state.*(pruned|unavailable|not available)|archive|old state|state history|no state available/.test(m))return "historical-state-unavailable-hint";
    if(code===-32005||/rate.limit|too many requests|quota/.test(m))return "rate-or-resource-limit";
    if(code===-32601)return "method-unavailable";
    if(code===-32602)return "invalid-parameters";
    if(code===3||/execution reverted|invalid opcode|out of gas/.test(m))return "call-execution-error";
    return "unclassified-rpc-error";
}
/** Diagnostics deliberately exclude endpoint URLs, provider messages and data. */
export class EvmReadError extends Error {
    declare readonly kind: EvmReadErrorKind;
    declare readonly status?: number;
    declare readonly rpcCode?: number;
    declare readonly rpcCategory?: RpcErrorCategory;

    constructor(
        kind: EvmReadErrorKind,
        status?: number,
        rpcCode?: number,
        rpcCategory?: RpcErrorCategory
    ) {
        super(`EVM read failed: ${kind}`);
        this.kind = kind;
        this.status = status;
        this.rpcCode = rpcCode;
        this.rpcCategory = rpcCategory;
        this.name = "EvmReadError";
    }
}

type FetchPort = (url: string, init: RequestInit) => Promise<Response>;
export interface HttpEvmReaderOptions {
    readonly timeoutMs?: number;
    readonly maxResponseBytes?: number;
    readonly allowLocalHttp?: boolean;
    readonly fetch?: FetchPort;
}

type ReadMethod = "eth_chainId" | "eth_getBlockByNumber" | "eth_getCode" | "eth_call" | "eth_getStorageAt";
export interface EvmStorageReadPort extends EvmReadPort {
    storage(address: string, slot: string, block: string): Promise<unknown>;
}
const MAX_GAS = 200000n;
const MAX_CALL_BYTES = 4096;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function invalid(): never { throw new EvmReadError("invalid-request"); }
function integer(value: number, max: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > max) invalid();
    return value;
}
function endpoint(input: string, allowLocalHttp: boolean): string {
    let url: URL;
    try { url = new URL(input); } catch { return invalid(); }
    if (url.username || url.password || url.search || url.hash) invalid();
    const local = ["127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(allowLocalHttp && local && url.protocol === "http:")) invalid();
    return url.href;
}
function address(value: string): string {
    if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) invalid();
    return value.toLowerCase();
}
function quantity(value: string): string {
    if (typeof value !== "string" || value.length > 66 || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(value)) invalid();
    return value;
}
function record(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function cancelBody(response: Response): void {
    if (response.body) void response.body.cancel().catch(() => {});
}

async function readBody(response: Response, limit: number, signal: AbortSignal): Promise<string> {
    const declared = response.headers.get("content-length");
    if (declared !== null && /^\d+$/.test(declared) && Number(declared) > limit) {
        cancelBody(response);
        throw new EvmReadError("response-too-large");
    }
    if (!response.body) throw new EvmReadError("invalid-json");
    const reader = response.body.getReader();
    const abort = () => { void reader.cancel().catch(() => {}); };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    const body = new Uint8Array(limit);
    let total = 0;
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (signal.aborted) throw new EvmReadError("timeout");
            if (done) break;
            if (value.byteLength > limit - total) throw new EvmReadError("response-too-large");
            body.set(value, total);
            total += value.byteLength;
        }
        try { return new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, total)); }
        catch { throw new EvmReadError("invalid-json"); }
    } finally {
        signal.removeEventListener("abort", abort);
        // Do not wait for a provider-controlled cancellation promise.
        void reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}

function resultOf(text: string): unknown {
    let envelope: unknown;
    try { envelope = JSON.parse(text); } catch { throw new EvmReadError("invalid-json"); }
    if (!record(envelope) || envelope.jsonrpc !== "2.0" || envelope.id !== 1 ||
        Object.hasOwn(envelope, "result") === Object.hasOwn(envelope, "error")) {
        throw new EvmReadError("invalid-envelope");
    }
    if (Object.hasOwn(envelope, "error")) {
        const error = envelope.error;
        if (!record(error) || !Number.isSafeInteger(error.code) || typeof error.message !== "string") {
            throw new EvmReadError("invalid-envelope");
        }
        throw new EvmReadError("rpc-error", undefined, error.code as number, classifyRpcError(error.code as number,error.message));
    }
    // Representation/semantic checks belong to the observation collector.
    return envelope.result;
}

/** A narrow transport; endpoint selection belongs to trusted configuration. */
export function createHttpEvmReader(url: string, options: HttpEvmReaderOptions = {}): EvmReadPort {
    return buildReader(url, options, false);
}
export function createHttpEvmStorageReader(url: string, options: HttpEvmReaderOptions = {}): EvmStorageReadPort {
    return buildReader(url, options, true) as EvmStorageReadPort;
}
function buildReader(url: string, options: HttpEvmReaderOptions, storage: boolean): EvmReadPort {
    const destination = endpoint(url, options.allowLocalHttp === true);
    const timeoutMs = integer(options.timeoutMs ?? 15000, 60000);
    const maxBytes = integer(options.maxResponseBytes ?? 512 * 1024, MAX_BODY_BYTES);
    const fetcher = options.fetch ?? ((url, init) => fetch(url, init));

    async function request(method: ReadMethod, params: unknown[]): Promise<unknown> {
        const abort = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                reject(new EvmReadError("timeout"));
                abort.abort();
            }, timeoutMs);
        });
        const operation = async () => {
            try {
                const response = await fetcher(destination, {
                    method: "POST", redirect: "error", credentials: "omit", cache: "no-store",
                    referrerPolicy: "no-referrer",
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
                    signal: abort.signal,
                });
                if (abort.signal.aborted) { cancelBody(response); throw new EvmReadError("timeout"); }
                if (!response.ok || response.redirected) {
                    cancelBody(response);
                    throw new EvmReadError("http-status", response.status);
                }
                return resultOf(await readBody(response, maxBytes, abort.signal));
            } catch (error) {
                if (abort.signal.aborted) throw new EvmReadError("timeout");
                if (error instanceof EvmReadError) throw error;
                throw new EvmReadError("transport");
            }
        };
        try { return await Promise.race([operation(), timeout]); }
        finally { if (timer !== undefined) clearTimeout(timer); }
    }

    return Object.freeze<EvmReadPort>({
        ...(storage ? { async storage(target: string, slot: string, block: string) {
            return request("eth_getStorageAt", [address(target), quantity(slot), quantity(block)]);
        } } : {}),
        async chainId() { return request("eth_chainId", []); },
        async block(reference) {
            return request("eth_getBlockByNumber", [reference === "latest" ? reference : quantity(reference), false]);
        },
        async code(target, block) { return request("eth_getCode", [address(target), quantity(block)]); },
        async call(transaction, block) {
            if (!record(transaction) || Object.keys(transaction).length !== 5 ||
                !["to", "from", "data", "gas", "value"].every(key => Object.hasOwn(transaction, key))) invalid();
            const { to, from, data, gas, value } = transaction;
            if (typeof data !== "string" || data.length > 2 + MAX_CALL_BYTES * 2 ||
                !/^0x(?:[0-9a-fA-F]{2})*$/.test(data) || value !== "0x0" ||
                BigInt(quantity(gas)) === 0n || BigInt(gas) > MAX_GAS) invalid();
            return request("eth_call", [{ to: address(to), from: address(from), data: data.toLowerCase(), gas, value }, quantity(block)]);
        },
    });
}
