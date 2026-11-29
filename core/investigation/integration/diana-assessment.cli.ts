// SPDX-License-Identifier: MIT OR Apache-2.0
import { readFileSync } from "node:fs";
import { assessDianaHistory } from "./diana-assessment.ts";
async function main() {
    if(process.argv.length!==2) throw new Error("Expected no arguments");
    const raw=readFileSync(new URL("../evidence/diana/authorization-v1-observations.json",import.meta.url),"utf8");
    console.log(JSON.stringify(await assessDianaHistory(JSON.parse(raw)),null,2));
}
main().catch(()=>{console.error("[STOP] Historical assessment failed; preserve the evidence and inspect locally.");process.exitCode=1;});
