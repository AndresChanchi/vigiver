// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EvmReadPort } from "./contract-observation.ts";
import {verifyObservationEvidence} from "./observation-integrity.ts";
import {requireAnchor} from "./proxy-observation.ts";
// Fixed selectors for zero-argument getters; no arbitrary calldata.
export const ROLE_GETTERS=Object.freeze([
    ["admin","0xf851a440"],["implementation","0x5c60da1b"],
    ["masterMinter","0x35d99f35"],["pauser","0x9fd0506d"],
    ["blacklister","0xbd102430"],["rescuer","0x38a63183"],
] as const);
export interface RoleProbe {readonly name:string;readonly selector:string;readonly kind:"address"|"zero"|"noncanonical"|"invalid-response"|"unavailable";readonly raw:string|null;readonly address:string|null;}
export async function observeAdministrativeProbes(reader:EvmReadPort,input:unknown):Promise<readonly RoleProbe[]>{
    const {observation:o}=await verifyObservationEvidence(input);
    await requireAnchor(reader,o);
    const probes:RoleProbe[]=[];
    for(const [name,selector] of ROLE_GETTERS){
        let value:unknown;
        try{value=await reader.call({to:o.address,from:"0x"+"0".repeat(40),data:selector,gas:"0x30d40",value:"0x0"},"0x"+BigInt(o.block.number).toString(16));}
        catch{probes.push({name,selector,kind:"unavailable",raw:null,address:null});continue;}
        if(typeof value!=="string"||value.length>8194||!/^0x(?:[0-9a-fA-F]{2})*$/.test(value)){probes.push({name,selector,kind:"invalid-response",raw:null,address:null});continue;}
        const raw=value.toLowerCase();
        if(!/^0x0{24}[0-9a-f]{40}$/.test(raw)){probes.push({name,selector,kind:"noncanonical",raw,address:null});continue;}
        const zero=/^0x0{64}$/.test(raw);
        probes.push({name,selector,kind:zero?"zero":"address",raw,address:zero?null:"0x"+raw.slice(26)});
    }
    await requireAnchor(reader,o);
    return probes;
}
