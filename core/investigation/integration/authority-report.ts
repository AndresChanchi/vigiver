// SPDX-License-Identifier: MIT OR Apache-2.0
import {observeContract,type ObservationEvidence} from "../evm/contract-observation.ts";
import {verifyObservationEvidence} from "../evm/observation-integrity.ts";
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {prepareProtectionReview,type ProtectionReview} from "../assessment/protection-proposal.ts";
export interface AuthorityReportRequest {readonly chainId:bigint;readonly address:string;readonly sourceId:string;readonly provider:string;readonly block?:bigint;}
function validateRequest(r:AuthorityReportRequest){
    if(typeof r.provider!=="string"||!/^[a-z][a-z0-9-]{0,39}$/.test(r.provider))throw Error("Invalid public provider label");
    if(typeof r.address!=="string"||!/^0x[0-9a-fA-F]{40}$/.test(r.address)||typeof r.sourceId!=="string"||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(r.sourceId)||typeof r.chainId!=="bigint"||r.chainId<=0n||r.chainId>=1n<<256n||(r.block!==undefined&&(typeof r.block!=="bigint"||r.block<0n||r.block>=1n<<256n)))throw Error("Invalid authority report request");
}
function wrap(provider:string,review:ProtectionReview){return {schema:"vigiver-authority-report-v1" as const,scope:"external-read-only" as const,trust:"rpc-observation" as const,provider,review};}
export type AuthorityReport=ReturnType<typeof wrap>;
export async function commitAuthorityReport(report:AuthorityReport){const bytes=new TextEncoder().encode(JSON.stringify(report));const hash=await crypto.subtle.digest("SHA-256",bytes);return {report,reportSha256:"0x"+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")};}
export const serializeAuthorityReport=(value:Awaited<ReturnType<typeof commitAuthorityReport>>)=>JSON.stringify(value,null,2)+"\n";
async function review(reader:EvmStorageReadPort,r:AuthorityReportRequest,e:ObservationEvidence){
    if(e.observation.runtime.bytes===0)throw Error("Target runtime empty; contract review unavailable");
    const result=await prepareProtectionReview(reader,e);
    if(result.graph.review.proxy.slots.some(s=>s.kind==="unavailable"||s.kind==="invalid-response"))throw Error("Authority report storage evidence incomplete");
    return wrap(r.provider,result);
}
/** Resolve latest exactly once, then repeat the full target and graph at the same anchor.
 * Both collections settle before success or failure. No mixing providers or anchor substitution. */
export async function captureAuthorityReport(reader:EvmStorageReadPort,r:AuthorityReportRequest){
    validateRequest(r);
    const target=await observeContract(reader,r);
    const pinned={...r,block:BigInt(target.observation.block.number)};
    const results=await Promise.allSettled([review(reader,r,target),(async()=>review(reader,r,await observeContract(reader,pinned)))()]);
    if(results[0].status==="rejected")throw results[0].reason;
    if(results[1].status==="rejected")throw results[1].reason;
    if(JSON.stringify(results[0].value)!==JSON.stringify(results[1].value))throw Error("Same-anchor authority report mismatch");
    return commitAuthorityReport(results[0].value);
}
/** Validate saved commitments and the identity of its canonical node observations.
 * Not source authentication or offline semantic replay of role/slot queries. */
export async function checkSavedAuthorityReport(input:unknown,r:AuthorityReportRequest){
    validateRequest(r);
    if(typeof input!=="object"||input===null||Array.isArray(input))throw Error("Invalid saved authority report");
    const value=input as Awaited<ReturnType<typeof commitAuthorityReport>>;
    const report=value.report,g=report?.review?.graph;
    if(report?.schema!=="vigiver-authority-report-v1"||report.scope!=="external-read-only"||report.trust!=="rpc-observation"||report.provider!==r.provider||g?.schema!=="vigiver-authority-graph-v1"||g.chainId!==r.chainId.toString()||g.sourceId!==r.sourceId||g.target!==r.address.toLowerCase()||!Array.isArray(g.nodes)||g.nodes.length<1||g.nodes.length>12||g.executionAuthorized!==false||report.review.proposal?.executionAuthorized!==false)throw Error("Saved report identity mismatch");
    const rebuilt=await commitAuthorityReport(report);
    if(JSON.stringify(value)!==JSON.stringify(rebuilt))throw Error("Saved report commitment mismatch");
    const seen=new Set<string>();
    for(const n of g.nodes){const e=await verifyObservationEvidence(n),o=e.observation;if(o.chainId!==g.chainId||o.sourceId!==g.sourceId||JSON.stringify(o.block)!==JSON.stringify(g.block)||seen.has(o.address))throw Error("Saved graph node context mismatch");seen.add(o.address);}
    if(!seen.has(g.target))throw Error("Saved graph target missing");
    if(r.block!==undefined&&g.block.number!==r.block.toString())throw Error("Saved report block mismatch");
    return rebuilt;
}
export async function reproduceAuthorityReport(reader:EvmStorageReadPort,r:AuthorityReportRequest,saved:string){
    const previous=await checkSavedAuthorityReport(JSON.parse(saved),r);
    if(saved!==serializeAuthorityReport(previous))throw Error("Saved report serialization mismatch");
    const observed=await captureAuthorityReport(reader,{...r,block:BigInt(previous.report.review.graph.block.number)});
    if(serializeAuthorityReport(observed)!==saved)throw Error("Historical authority report mismatch; preserve saved evidence");
    return observed;
}
