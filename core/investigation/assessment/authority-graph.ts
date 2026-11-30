// SPDX-License-Identifier: MIT OR Apache-2.0
import type {ObservationEvidence} from "../evm/contract-observation.ts";
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {verifyObservationEvidence} from "../evm/observation-integrity.ts";
import {collectAdministrativeAccounts} from "../evm/administrative-accounts.ts";
import {requireAnchor} from "../evm/proxy-observation.ts";
import {reviewExternalControl} from "./external-control-review.ts";
export interface AuthorityEdge {readonly from:string;readonly to:string;readonly kind:"role-getter-signal"|"proxy-slot-signal";readonly label:string;}
/** Depth one, max twelve distinct nodes (target + 3 implementation/beacon references + 8 accounts).
 * All edges are signals; no path establishes effective authority or transitive control. */
export async function collectAuthorityGraph(reader:EvmStorageReadPort,targetInput:unknown){
    const target=await verifyObservationEvidence(targetInput),o=target.observation;
    const review=await reviewExternalControl(reader,target);
    const edges:AuthorityEdge[]=[];
    for(const role of review.roleAddresses)edges.push({from:o.address,to:role.address,kind:"role-getter-signal",label:role.role});
    for(const slot of review.proxy.slots)if(slot.kind==="address"&&slot.address!==null)edges.push({from:o.address,to:slot.address,kind:"proxy-slot-signal",label:slot.name});
    const accounts=Array.from(new Set([...review.roleAddresses.map(r=>r.address),...review.proxy.slots.filter(s=>s.kind==="address"&&s.name.endsWith("admin")).map(s=>s.address!)]));
    const observations=await collectAdministrativeAccounts(reader,target,accounts);
    const byAddress=new Map<string,ObservationEvidence>();
    for(const e of [target,...review.proxy.references,...observations]){
        const a=e.observation.address,old=byAddress.get(a);
        if(old&&old.evidenceHash!==e.evidenceHash)throw Error("Conflicting graph node observation");
        byAddress.set(a,e);
    }
    if(byAddress.size>12||edges.some(e=>!byAddress.has(e.to)))throw Error("Incomplete or over-budget authority graph");
    await requireAnchor(reader,o);
    return {schema:"vigiver-authority-graph-v1" as const,trust:"rpc-observation" as const,scope:"one-hop-signals-only" as const,target:o.address,block:o.block,chainId:o.chainId,sourceId:o.sourceId,review,nodes:[...byAddress.values()].sort((a,b)=>a.observation.address<b.observation.address?-1:a.observation.address>b.observation.address?1:0),edges,permissionSemantics:"unverified" as const,executionAuthorized:false as const};
}
export type AuthorityGraph=Awaited<ReturnType<typeof collectAuthorityGraph>>;
