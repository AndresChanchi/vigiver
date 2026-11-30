// SPDX-License-Identifier: MIT OR Apache-2.0
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {collectAuthorityGraph} from "./authority-graph.ts";
import {assessCryptographicExposure} from "./cryptographic-exposure.ts";
export type ReviewPath="role-transfer-review"|"upgrade-authority-review"|"replacement-or-migration-review";
/** Freshly derive a non-executable investigation plan; never consume agent-supplied graph conclusions. */
export async function prepareProtectionReview(reader:EvmStorageReadPort,target:unknown){
    const graph=await collectAuthorityGraph(reader,target);
    const exposure=[];
    for(const node of graph.nodes)exposure.push(await assessCryptographicExposure(node));
    const paths:ReviewPath[]=[];
    if(graph.edges.some(e=>e.kind==="role-getter-signal"))paths.push("role-transfer-review");
    if(graph.edges.some(e=>e.kind==="proxy-slot-signal"))paths.push("upgrade-authority-review");
    paths.push("replacement-or-migration-review");
    return {schema:"vigiver-protection-review-v1" as const,scope:"external-read-only" as const,trust:"rpc-observation" as const,graph,exposure,proposal:{status:"investigation-required" as const,paths,requiredChecks:["verify-deployed-source-and-permission-semantics","establish-all-authorities-and-bypasses","verify-chain-local-pqc-enforcement","evaluate-state-asset-and-successor-migration","simulate-and-review-exact-operation","obtain-explicit-user-authorization-and-verify-postconditions"],executionAuthorized:false as const}};
}
export type ProtectionReview=Awaited<ReturnType<typeof prepareProtectionReview>>;
