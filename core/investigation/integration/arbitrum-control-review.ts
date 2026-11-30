// SPDX-License-Identifier: MIT OR Apache-2.0
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {collectArbitrumDemo,verifyArbitrumDemo,serializeArbitrumDemo} from "./arbitrum-sepolia.ts";
import {reviewExternalControl} from "../assessment/external-control-review.ts";
export async function collectArbitrumControlReview(reader:EvmStorageReadPort,original:unknown){
    const saved=await verifyArbitrumDemo(original);
    const live=await collectArbitrumDemo(reader,BigInt(saved.batch.observations[0]!.observation.block.number));
    if(serializeArbitrumDemo(live)!==serializeArbitrumDemo(saved))throw new Error("Original Arbitrum observation reproduction mismatch");
    const findings=[];
    for(const target of live.batch.observations){
        const finding=await reviewExternalControl(reader,target);
        if(finding.proxy.slots.some(s=>s.kind==="unavailable"||s.kind==="invalid-response"))throw new Error("Historical storage evidence incomplete");
        findings.push(finding);
    }
    return {schema:"vigiver-arbitrum-control-review-v1" as const,scope:"historical-external-read-only" as const,trust:"rpc-observation" as const,block:live.batch.observations[0]!.observation.block,findings};
}
export function serializeControlReview(report:Awaited<ReturnType<typeof collectArbitrumControlReview>>):string{return JSON.stringify(report,null,2)+"\n";}
