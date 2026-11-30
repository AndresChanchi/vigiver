// SPDX-License-Identifier: MIT OR Apache-2.0
import {existsSync,readFileSync,statSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHttpEvmStorageReader} from "../evm/http-evm-reader.ts";
import {ARBITRUM_SEPOLIA_RPC} from "./arbitrum-sepolia.ts";
import {collectArbitrumControlReview,serializeControlReview} from "./arbitrum-control-review.ts";
const original=fileURLToPath(new URL("../evidence/arbitrum-sepolia/public-contracts-v1.json",import.meta.url));
const evidence=fileURLToPath(new URL("../evidence/arbitrum-sepolia/control-review-v1.json",import.meta.url));
function read(path:string){if(!existsSync(path)||statSync(path).size>8*1024*1024)throw Error("Missing or oversized evidence");return readFileSync(path,"utf8");}
async function main(){
    const [mode,...args]=process.argv.slice(2);
    if(args.length||!["--capture","--verify"].includes(mode??""))throw Error("Usage: --capture | --verify");
    if(mode==="--capture"&&existsSync(evidence))throw Error("Evidence already exists; preserve it");
    const saved=mode==="--verify"?read(evidence):null;
    const report=await collectArbitrumControlReview(createHttpEvmStorageReader(ARBITRUM_SEPOLIA_RPC),JSON.parse(read(original)));
    const serialized=serializeControlReview(report);
    if(saved!==null&&saved!==serialized)throw Error("Control review reproduction mismatch; preserve evidence");
    if(mode==="--capture")writeFileSync(evidence,serialized,{flag:"wx"});
    console.error(`[PASS] ${mode==="--capture"?"Captured":"Reproduced"} three historical control reviews; no signatures or transactions`);
    process.stdout.write(serialized);
}
try{await main();}catch(error){console.error("[STOP]",error instanceof Error?error.message:"Control review failed");process.exitCode=1;}
