// SPDX-License-Identifier: MIT OR Apache-2.0
import { observeContract, type EvmReadPort, type ContractObservation, type ObservationEvidence } from "./contract-observation.ts";
import { verifyObservationEvidence } from "./observation-integrity.ts";
import type { EvmStorageReadPort } from "./http-evm-reader.ts";
export const PROXY_SLOTS = Object.freeze([
    ["eip1967-implementation","0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"],
    ["eip1967-admin","0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103"],
    ["eip1967-beacon","0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50"],
    ["zeppelinos-implementation","0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3"],
    ["zeppelinos-admin","0x10d6a54a4754c8869d6886b5f5d7fbfa5b4522237ea5c60d11bc4e7a1ff9390b"],
] as const);
type SlotKind="zero"|"address"|"noncanonical"|"invalid-response"|"unavailable";
export interface SlotObservation { readonly name:string;readonly slot:string;readonly kind:SlotKind;readonly raw:string|null;readonly address:string|null; }
export interface ProxyObservation {readonly schema:"vigiver-proxy-observation-v1";readonly targetEvidenceHash:string;readonly slots:readonly SlotObservation[];readonly references:readonly ObservationEvidence[];}
const tag=(n:string)=>"0x"+BigInt(n).toString(16);
export async function requireAnchor(reader:EvmReadPort,o:ContractObservation):Promise<void>{
    if(await reader.chainId()!==tag(o.chainId))throw new Error("Extended observation chain mismatch");
    const h=await reader.block(tag(o.block.number));
    if(typeof h!=="object"||h===null||Array.isArray(h))throw new Error("Extended observation anchor mismatch");
    const b=h as Record<string,unknown>;
    if(b.number!==tag(o.block.number)||b.timestamp!==tag(o.block.timestamp)||typeof b.hash!=="string"||b.hash.toLowerCase()!==o.block.hash)throw new Error("Extended observation anchor mismatch");
}
function word(value:unknown):Pick<SlotObservation,"kind"|"raw"|"address"> {
    if(typeof value!=="string"||!/^0x[0-9a-fA-F]{64}$/.test(value))return {kind:"invalid-response",raw:null,address:null};
    const raw=value.toLowerCase();
    if(/^0x0{64}$/.test(raw))return {kind:"zero",raw,address:null};
    if(!/^0x0{24}[0-9a-f]{40}$/.test(raw))return {kind:"noncanonical",raw,address:null};
    return {kind:"address",raw,address:"0x"+raw.slice(26)};
}
/** Slot values are hints, not proof that runtime reads them or delegates. No recursive traversal. */
export async function observeProxy(reader:EvmStorageReadPort,input:unknown):Promise<ProxyObservation>{
    const target=await verifyObservationEvidence(input),o=target.observation;
    await requireAnchor(reader,o);
    const slots:SlotObservation[]=[];const references:ObservationEvidence[]=[];
    for(const [name,slot] of PROXY_SLOTS){
        let value:unknown;try{value=await reader.storage(o.address,slot,tag(o.block.number));}catch{slots.push({name,slot,kind:"unavailable",raw:null,address:null});continue;}
        slots.push({name,slot,...word(value)});
    }
    const candidates=new Set(slots.filter(s=>s.address!==null&&!s.name.endsWith("admin")).map(s=>s.address!));
    for(const address of candidates){
        if(address===o.address)continue;
        const ref=await observeContract(reader,{chainId:BigInt(o.chainId),sourceId:o.sourceId,address,block:BigInt(o.block.number)});
        if(JSON.stringify(ref.observation.block)!==JSON.stringify(o.block))throw new Error("Referenced runtime anchor mismatch");
        references.push(ref);
    }
    await requireAnchor(reader,o);
    return {schema:"vigiver-proxy-observation-v1",targetEvidenceHash:target.evidenceHash,slots,references};
}
