// SPDX-License-Identifier: MIT OR Apache-2.0
import {observeContract,type EvmReadPort,type ObservationEvidence} from "./contract-observation.ts";
import {verifyObservationEvidence} from "./observation-integrity.ts";
import {requireAnchor} from "./proxy-observation.ts";

export const MAX_ADMIN_ACCOUNTS = 8;
/** Observe unique account runtimes at the target's exact anchor. No recursive traversal. */
export async function collectAdministrativeAccounts(reader:EvmReadPort,targetInput:unknown,addresses:readonly string[]):Promise<readonly ObservationEvidence[]> {
    const target=await verifyObservationEvidence(targetInput), o=target.observation;
    if(!Array.isArray(addresses)||addresses.length>MAX_ADMIN_ACCOUNTS)throw Error("Administrative account budget exceeded");
    const unique=Array.from(new Set(Array.from(addresses,a=>{
        if(typeof a!=="string"||!/^0x[0-9a-fA-F]{40}$/.test(a)||/^0x0{40}$/i.test(a))throw Error("Invalid administrative account address");
        return a.toLowerCase();
    }))).sort();
    await requireAnchor(reader,o);
    const results:ObservationEvidence[]=[];
    for(const address of unique){
        const evidence=address===o.address?target:await observeContract(reader,{chainId:BigInt(o.chainId),sourceId:o.sourceId,address,block:BigInt(o.block.number)});
        if(JSON.stringify(evidence.observation.block)!==JSON.stringify(o.block))throw Error("Administrative account anchor mismatch");
        results.push(evidence);
    }
    await requireAnchor(reader,o);
    return results;
}
