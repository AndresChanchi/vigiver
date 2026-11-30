// SPDX-License-Identifier: MIT OR Apache-2.0
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHttpEvmReader } from "../evm/http-evm-reader.ts";
import { collectContractBatch, serializeContractBatch } from "../evm/contract-batch.ts";
import { ARBITRUM_SEPOLIA_CHAIN_ID, ARBITRUM_SEPOLIA_RPC, ARBITRUM_SEPOLIA_SOURCE, collectArbitrumDemo, verifyArbitrumDemo, serializeArbitrumDemo } from "./arbitrum-sepolia.ts";

const file = fileURLToPath(new URL("../evidence/arbitrum-sepolia/public-contracts-v1.json",import.meta.url));
function saved(): string {
    if (!existsSync(file) || statSync(file).size > 4*1024*1024) throw new Error("Missing or oversized saved demo");
    return readFileSync(file,"utf8");
}
async function main() {
    const [mode,...args] = process.argv.slice(2);
    if (mode === "--inspect" && args.length >= 1 && args.length <= 8) {
        const result = await collectContractBatch(createHttpEvmReader(ARBITRUM_SEPOLIA_RPC),{chainId:ARBITRUM_SEPOLIA_CHAIN_ID,sourceId:ARBITRUM_SEPOLIA_SOURCE,addresses:args});
        process.stdout.write(serializeContractBatch(result)); return;
    }
    if (args.length || !["--capture","--verify","--report"].includes(mode ?? "")) throw new Error("Usage: --capture | --verify | --report | --inspect ADDRESS [ADDRESS ...]");
    if (mode === "--capture") {
        if (existsSync(file)) throw new Error("Saved demo already exists; do not overwrite");
        const report = await collectArbitrumDemo(createHttpEvmReader(ARBITRUM_SEPOLIA_RPC));
        mkdirSync(dirname(file),{recursive:true});
        writeFileSync(file,serializeArbitrumDemo(report),{flag:"wx"});
        console.error("[PASS] Captured 3 external observations; no signatures or transactions");
        return;
    }
    const raw = saved();
    const report = await verifyArbitrumDemo(JSON.parse(raw));
    if (raw !== serializeArbitrumDemo(report)) throw new Error("Saved demo bytes differ from canonical serialization");
    if (mode === "--report") {process.stdout.write(raw);return;}
    const observed = await collectArbitrumDemo(createHttpEvmReader(ARBITRUM_SEPOLIA_RPC),BigInt(report.batch.observations[0]!.observation.block.number));
    if (serializeArbitrumDemo(observed) !== raw) throw new Error("Historical reproduction mismatch; preserve saved evidence");
    console.error("[PASS] Reproduced 3 external observations; no signatures or transactions");
}
try {await main();} catch(error) {console.error("[STOP]", error instanceof Error ? error.message : "Investigation failed");process.exitCode=1;}
