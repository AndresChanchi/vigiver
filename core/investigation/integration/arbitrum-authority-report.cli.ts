// SPDX-License-Identifier: MIT OR Apache-2.0
import {existsSync,statSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname} from "node:path";
import {ARBITRUM_SEPOLIA_CHAIN_ID,ARBITRUM_SEPOLIA_SOURCE,DEMO_TARGETS} from "./arbitrum-sepolia.ts";
import {isSnapshotProvider,SNAPSHOT_PROVIDERS} from "./arbitrum-control-snapshot.ts";
import {captureAuthorityReport,checkSavedAuthorityReport,reproduceAuthorityReport,serializeAuthorityReport} from "./authority-report.ts";
import {runBoundedRpcOperation} from "../evm/bounded-rpc-operation.ts";
async function main(){
    const [mode,id,provider="official",...rest]=process.argv.slice(2);
    if(rest.length||!isSnapshotProvider(provider)||!["--capture","--verify","--report","--inspect"].includes(mode??""))throw Error("Usage: --capture|--verify|--report ID [official|drpc|publicnode] | --inspect ADDRESS [provider]");
    const demo=DEMO_TARGETS.find(x=>x.id===id);
    if(mode!=="--inspect"&&!demo)throw Error("Unknown demo ID");
    const address=mode==="--inspect"?id:demo!.address;
    if(typeof address!=="string"||!/^0x[0-9a-fA-F]{40}$/.test(address))throw Error("Invalid target address");
    const req={chainId:ARBITRUM_SEPOLIA_CHAIN_ID,sourceId:ARBITRUM_SEPOLIA_SOURCE,address,provider};
    const path=demo?fileURLToPath(new URL(`../evidence/arbitrum-sepolia/authority-${demo.id}-v1.json`,import.meta.url)):null;
    let saved:string|null=null;
    if(mode==="--capture"&&existsSync(path!))throw Error("Saved authority report exists; preserve it");
    if(mode==="--report"||mode==="--verify"){
        if(!existsSync(path!)||statSync(path!).size>16*1024*1024)throw Error("Missing or oversized authority report");
        saved=readFileSync(path!,"utf8");
        const checked=await checkSavedAuthorityReport(JSON.parse(saved),req);
        if(saved!==serializeAuthorityReport(checked))throw Error("Saved report serialization mismatch");
        if(mode==="--report"){process.stdout.write(saved);return;}
    }
    const result=await runBoundedRpcOperation(SNAPSHOT_PROVIDERS[provider],provider,reader=>saved===null?captureAuthorityReport(reader,req):reproduceAuthorityReport(reader,req,saved),e=>console.error(JSON.stringify(e)));
    const raw=serializeAuthorityReport(result);
    if(new TextEncoder().encode(raw).byteLength>16*1024*1024)throw Error("Authority report exceeds evidence budget");
    if(mode==="--capture"){mkdirSync(dirname(path!),{recursive:true});writeFileSync(path!,raw,{flag:"wx"});}
    console.error(`[PASS] ${mode} ${id} at block ${result.report.review.graph.block.number}; no signatures or transactions`);
    process.stdout.write(raw);
}
try{await main();}catch(error){console.error("[STOP]",error instanceof Error?error.message:"Authority investigation failed");process.exitCode=1;}
