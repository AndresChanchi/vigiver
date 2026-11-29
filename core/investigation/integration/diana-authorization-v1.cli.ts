// SPDX-License-Identifier: MIT OR Apache-2.0
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHttpEvmReader, EvmReadError } from "../evm/http-evm-reader.ts";
import { buildDianaPlan, collectDianaObservations, DIANA_RPC, requireSameBundle, serializeDianaBundle } from "./diana-authorization-v1.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const output = resolve(root, "core/investigation/evidence/diana/authorization-v1-observations.json");
const load = (path: string): unknown => JSON.parse(readFileSync(resolve(root, path), "utf8"));

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    if (args.length !== 1 || !["--capture", "--verify"].includes(args[0]!)) throw new Error("Usage: bun core/investigation/integration/diana-authorization-v1.cli.ts --capture|--verify");
    const capture = args[0] === "--capture";
    if (capture && existsSync(output)) throw new Error("Evidence already exists; use --verify");
    if (!capture && !existsSync(output)) throw new Error("Evidence missing; use --capture first");
    // Read before network access, and never overwrite a prior capture.
    const saved = capture ? null : readFileSync(output, "utf8");
    const plan = buildDianaPlan(
        load("contracts/deployments/diana/authorization-v1.json"),
        load("contracts/evidence/diana/authorization-v1/vigiver-ownership-migration.json"),
        load("contracts/evidence/diana/authorization-v1/protected-execution.json"),
    );
    const reader = createHttpEvmReader(DIANA_RPC);
    const bundle = await collectDianaObservations(reader, plan, code => {
        try { return execFileSync("cast", ["keccak", code], { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); }
        catch { throw new Error("Foundry runtime Keccak calculation failed"); }
    });
    if (saved !== null) requireSameBundle(saved, bundle);
    else {
        mkdirSync(dirname(output), { recursive: true });
        writeFileSync(output, serializeDianaBundle(bundle), { encoding: "utf8", flag: "wx" });
    }
    for (const record of bundle.records) {
        const { observation, evidenceHash } = record.evidence;
        console.log(`[PASS] ${record.stage}/${record.role} height=${observation.block.number} codeBytes=${observation.runtime.bytes} ownerProbe=${observation.ownerProbe.result.kind} evidence=${evidenceHash}`);
    }
    console.log(`[PASS] ${capture ? "Captured" : "Reproduced"} ${bundle.records.length} historical RPC observations`);
    console.log(`Evidence: ${output}`);
    console.log("Signatures requested: 0\nTransactions broadcast: 0");
}

main().catch(error => {
    const message = error instanceof EvmReadError ? error.kind : error instanceof Error ? error.message : "Unknown failure";
    console.error(`[STOP] ${message}`);
    process.exitCode = 1;
});
