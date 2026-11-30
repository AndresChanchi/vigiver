// SPDX-License-Identifier: MIT OR Apache-2.0
import {EvmReadError,type EvmStorageReadPort} from "./http-evm-reader.ts";

type Method="eth_chainId"|"eth_getBlockByNumber"|"eth_getCode"|"eth_call"|"eth_getStorageAt";
export interface RpcEvent {readonly event:"rpc";readonly provider:string;readonly sequence:number;readonly method:Method;readonly attempt:number;readonly elapsedMs:number;readonly outcome:string;readonly retry:boolean;readonly address?:string;readonly block?:string;readonly selector?:string;readonly slot?:string;readonly httpStatus?:number;readonly rpcCode?:number;readonly category?:string;}
const hex=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max&&/^0x[0-9a-f]+$/i.test(v)?v.toLowerCase():undefined;
const blockLabel=(v:string)=>v==="latest"?v:hex(v,66);
function transient(e:unknown):boolean {
    return e instanceof EvmReadError && (e.kind==="timeout"||e.kind==="transport"||(e.kind==="http-status"&&[429,502,503,504].includes(e.status??0)));
}
/** An explicit opt-in retry/telemetry decorator. Never changes provider, height or method. */
export function observeRpcReads(reader:EvmStorageReadPort,provider:string,emit:(event:RpcEvent)=>void,options:{readonly pause?:(ms:number)=>Promise<void>}={}):EvmStorageReadPort {
    if(!/^[a-z][a-z0-9-]{0,39}$/.test(provider))throw Error("Invalid public provider label");
    let sequence=0;
    const pause=options.pause??(ms=>new Promise<void>(resolve=>setTimeout(resolve,ms)));
    function publish(event:RpcEvent){try{emit(event);}catch{/* Observer failure must not trigger a new RPC call. */}}
    async function run(method:Method,context:Partial<Pick<RpcEvent,"address"|"block"|"selector"|"slot">>,action:()=>Promise<unknown>){
        const seq=++sequence;
        for(let attempt=1;attempt<=2;attempt++){
            const start=performance.now();
            try{const value=await action();publish({event:"rpc",provider,sequence:seq,method,...context,attempt,elapsedMs:Math.round(performance.now()-start),outcome:"result",retry:false});return value;}
            catch(error){
                const retry=attempt===1&&transient(error), e=error instanceof EvmReadError?error:undefined;
                publish({event:"rpc",provider,sequence:seq,method,...context,attempt,elapsedMs:Math.round(performance.now()-start),outcome:e?.kind??"unexpected-error",retry,httpStatus:e?.status,rpcCode:e?.rpcCode,category:e?.rpcCategory});
                if(!retry)throw error;
                await pause(250);
            }
        }
        throw Error("Read attempt limit reached");
    }
    return Object.freeze<EvmStorageReadPort>({
        chainId:()=>run("eth_chainId",{},()=>reader.chainId()),
        block:b=>run("eth_getBlockByNumber",{block:blockLabel(b)},()=>reader.block(b)),
        code:(a,b)=>run("eth_getCode",{address:hex(a,42),block:blockLabel(b)},()=>reader.code(a,b)),
        storage:(a,s,b)=>run("eth_getStorageAt",{address:hex(a,42),slot:hex(s,66),block:blockLabel(b)},()=>reader.storage(a,s,b)),
        call:(tx,b)=>run("eth_call",{address:hex(tx.to,42),selector:hex(tx.data,10),block:blockLabel(b)},()=>reader.call(tx,b)),
    });
}
