// SPDX-License-Identifier: MIT OR Apache-2.0
import {createHttpEvmStorageReader,EvmReadError,type EvmStorageReadPort} from "./http-evm-reader.ts";
import {observeRpcReads,type RpcEvent} from "./rpc-observability.ts";
export class RpcOperationBudgetError extends Error {
    declare readonly kind: "deadline" | "request-budget";

    constructor(kind: "deadline" | "request-budget") {
        super(`RPC operation stopped: ${kind}`);
        this.kind = kind;
        this.name = "RpcOperationBudgetError";
    }
}
export interface RpcOperationSummary {readonly event:"operation-summary";readonly provider:string;readonly requests:number;readonly attempts:number;readonly retries:number;readonly elapsedMs:number;readonly outcome:"passed"|"failed";readonly budgetFailure:"deadline"|"request-budget"|null;}
/** Bound actual fetch attempts, including retries; cancellation is operation-scoped.
 * The callback must await all its work. This is not a generic sandbox for arbitrary callbacks. */
export async function runBoundedRpcOperation<T>(url:string,provider:string,run:(reader:EvmStorageReadPort)=>Promise<T>,emit:(event:RpcEvent|RpcOperationSummary)=>void,options:{readonly maxRequests?:number;readonly deadlineMs?:number;readonly fetch?:typeof fetch;readonly pause?:(ms:number)=>Promise<void>}={}):Promise<T>{
    const maxRequests=options.maxRequests??400,deadlineMs=options.deadlineMs??120000;
    if(!Number.isSafeInteger(maxRequests)||maxRequests<1||maxRequests>400||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>120000)throw Error("Invalid RPC operation budget");
    if(!/^[a-z][a-z0-9-]{0,39}$/.test(provider))throw Error("Invalid public provider label");
    const start=performance.now(),controller=new AbortController();
    let requests=0,attempts=0,retries=0,budgetFailure:RpcOperationSummary["budgetFailure"]=null,outcome:RpcOperationSummary["outcome"]="failed";
    const stop=(kind:NonNullable<RpcOperationSummary["budgetFailure"]>)=>{budgetFailure??=kind;controller.abort();};
    const publish=(event:RpcEvent|RpcOperationSummary)=>{try{emit(event);}catch{/* Local diagnostics cannot authorize work or trigger retries. */}};
    const checkDeadline=()=>{if(performance.now()-start>=deadlineMs)stop("deadline");};
    const timer=setTimeout(()=>stop("deadline"),deadlineMs);
    try{
        const base=createHttpEvmStorageReader(url,{fetch:async(input,init)=>{
            checkDeadline();
            if(budgetFailure===null&&requests>=maxRequests)stop("request-budget");
            // Invalid-request is deliberately non-retryable in the existing decorator.
            // The operation summary and final error retain the actual budget failure.
            if(budgetFailure!==null)throw new EvmReadError("invalid-request");
            requests++;
            const signal=init.signal?AbortSignal.any([init.signal,controller.signal]):controller.signal;
            return (options.fetch??fetch)(input,{...init,signal});
        }});
        const reader=observeRpcReads(base,provider,e=>{attempts++;if(e.retry)retries++;publish(e);},{pause:options.pause});
        let result:T;
        try{result=await run(reader);}catch(error){checkDeadline();if(budgetFailure!==null)throw new RpcOperationBudgetError(budgetFailure);throw error;}
        checkDeadline();if(budgetFailure!==null)throw new RpcOperationBudgetError(budgetFailure);
        outcome="passed";return result;
    }finally{
        clearTimeout(timer);controller.abort();
        publish({event:"operation-summary",provider,requests,attempts,retries,elapsedMs:Math.round(performance.now()-start),outcome,budgetFailure});
    }
}
