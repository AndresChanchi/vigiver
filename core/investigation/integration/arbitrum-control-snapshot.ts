// SPDX-License-Identifier: MIT OR Apache-2.0
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {reviewExternalControl} from "../assessment/external-control-review.ts";
import {ARBITRUM_SEPOLIA_RPC,collectArbitrumDemo} from "./arbitrum-sepolia.ts";
export const SNAPSHOT_PROVIDERS=Object.freeze({official:ARBITRUM_SEPOLIA_RPC,drpc:"https://arbitrum-sepolia.drpc.org",publicnode:"https://arbitrum-sepolia-rpc.publicnode.com"});
export type SnapshotProvider=keyof typeof SNAPSHOT_PROVIDERS;
export function isSnapshotProvider(value:unknown):value is SnapshotProvider{return typeof value==="string"&&Object.hasOwn(SNAPSHOT_PROVIDERS,value);}
function parseAnchor(value:unknown){
    if(typeof value!=="object"||value===null||Array.isArray(value))throw Error("Invalid recent block header");
    const b=value as Record<string,unknown>;
    function quantity(v:unknown){if(typeof v!=="string"||v.length>66||!/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(v))throw Error("Invalid recent block quantity");return BigInt(v).toString();}
    if(typeof b.hash!=="string"||!/^0x[0-9a-fA-F]{64}$/.test(b.hash))throw Error("Invalid recent block hash");
    return {number:quantity(b.number),hash:b.hash.toLowerCase(),timestamp:quantity(b.timestamp)};
}
type Anchor=ReturnType<typeof parseAnchor>;
async function allOrThrow<T>(promises:readonly Promise<T>[]):Promise<T[]>{
    const results=await Promise.allSettled(promises);const out:T[]=[];
    for(const result of results){if(result.status==="rejected")throw result.reason;out.push(result.value);}return out;
}
/** A new independent capture; never substitutes fresh data into the old historical record. */
export async function collectControlSnapshot(reader:EvmStorageReadPort,provider:SnapshotProvider,anchor:Anchor){
    if(!isSnapshotProvider(provider))throw Error("Unknown configured provider");
    const demo=await collectArbitrumDemo(reader,BigInt(anchor.number));
    if(JSON.stringify(demo.batch.observations[0]!.observation.block)!==JSON.stringify(anchor))throw Error("Snapshot anchor mismatch");
    // Three independent targets, bounded by the fixed demo catalogue.
    const findings=await allOrThrow(demo.batch.observations.map(e=>reviewExternalControl(reader,e)));
    if(findings.some(f=>f.proxy.slots.some(s=>s.kind==="unavailable"||s.kind==="invalid-response")))throw Error("Snapshot storage evidence incomplete");
    return {schema:"vigiver-arbitrum-control-snapshot-v1" as const,scope:"external-read-only-new-anchor" as const,trust:"rpc-observation" as const,provider,block:anchor,demo,findings};
}
export type ControlSnapshot=Awaited<ReturnType<typeof collectControlSnapshot>>;
export function serializeControlSnapshot(snapshot:ControlSnapshot){return JSON.stringify(snapshot,null,2)+"\n";}
/** Resolve latest once; two independently issued collections at the same anchor.
 * Parallel repetition narrows the window of state-retention failure, not a proof of finality. */
export async function captureRepeatedControlSnapshot(reader:EvmStorageReadPort,provider:SnapshotProvider){
    if(!isSnapshotProvider(provider))throw Error("Unknown configured provider");
    if(await reader.chainId()!=="0x66eee")throw Error("Unexpected snapshot chain ID");
    const anchor=parseAnchor(await reader.block("latest"));
    const [first,second]=await allOrThrow([collectControlSnapshot(reader,provider,anchor),collectControlSnapshot(reader,provider,anchor)]);
    if(serializeControlSnapshot(first!)!==serializeControlSnapshot(second!))throw Error("Same-anchor snapshot reproduction mismatch");
    return first!;
}
/** Replay only the saved anchor; no fallback to latest or different provider. */
export async function reproduceControlSnapshot(reader:EvmStorageReadPort,provider:SnapshotProvider,saved:string){
    const input=JSON.parse(saved);
    if(input?.schema!=="vigiver-arbitrum-control-snapshot-v1"||input.provider!==provider||typeof input.block?.number!=="string"||input.block.number.length>78||! /^(0|[1-9][0-9]*)$/.test(input.block.number)||BigInt(input.block.number)>=1n<<256n)throw Error("Invalid snapshot identity");
    const anchor=parseAnchor({number:"0x"+BigInt(input.block.number).toString(16),hash:input.block.hash,timestamp:typeof input.block.timestamp==="string"&&/^(0|[1-9][0-9]{0,77})$/.test(input.block.timestamp)?"0x"+BigInt(input.block.timestamp).toString(16):null});
    const observed=await collectControlSnapshot(reader,provider,anchor);
    if(serializeControlSnapshot(observed)!==saved)throw Error("Saved snapshot reproduction mismatch; preserve evidence");
    return observed;
}
