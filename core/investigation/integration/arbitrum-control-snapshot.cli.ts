// SPDX-License-Identifier: MIT OR Apache-2.0
import {existsSync,readFileSync,statSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHttpEvmStorageReader,EvmReadError} from "../evm/http-evm-reader.ts";
import {observeRpcReads,type RpcEvent} from "../evm/rpc-observability.ts";
import {captureRepeatedControlSnapshot,isSnapshotProvider,SNAPSHOT_PROVIDERS,reproduceControlSnapshot,serializeControlSnapshot} from "./arbitrum-control-snapshot.ts";
const evidence=fileURLToPath(new URL("../evidence/arbitrum-sepolia/control-review-recent-v1.json",import.meta.url));
async function main(){
    const [mode,provider="official",...args]=process.argv.slice(2);
    if(args.length||!isSnapshotProvider(provider)||!["--capture","--verify"].includes(mode??""))throw Error("Usage: --capture | --verify [official|drpc|publicnode]");
    if(mode==="--capture"&&existsSync(evidence))throw Error("Snapshot already exists; preserve it");
    if(mode==="--verify"&&(!existsSync(evidence)||statSync(evidence).size>8*1024*1024))throw Error("Missing or oversized snapshot");
    const saved=mode==="--verify"?readFileSync(evidence,"utf8"):null;
    const counts:Record<string,number>=Object.create(null);let attempts=0,retries=0,outcome="failed";const start=performance.now();
    // No body cloning or raw provider messages. All attempts, including caught probe failures, are recorded.
    const emit=(event:RpcEvent)=>{attempts++;if(event.retry)retries++;counts[event.outcome]=(counts[event.outcome]??0)+1;console.error(JSON.stringify(event));};
    const reader=observeRpcReads(createHttpEvmStorageReader(SNAPSHOT_PROVIDERS[provider]),provider,emit);
    try{
        const snapshot=saved===null?await captureRepeatedControlSnapshot(reader,provider):await reproduceControlSnapshot(reader,provider,saved);
        const serialized=serializeControlSnapshot(snapshot);
        if(saved===null)writeFileSync(evidence,serialized,{flag:"wx"});
        outcome="passed";
        console.error(`[PASS] ${mode==="--capture"?"Captured and reproduced":"Reproduced"} snapshot at ${snapshot.block.number}; no signatures or transactions`);
        process.stdout.write(serialized);
    }finally{console.error(JSON.stringify({event:"summary",provider,mode,outcome,attempts,retries,counts,elapsedMs:Math.round(performance.now()-start),signatures:0,transactions:0}));}
}
try{await main();}catch(error){console.error("[STOP]",error instanceof EvmReadError?error.message:error instanceof Error?error.message:"Snapshot failed");process.exitCode=1;}
