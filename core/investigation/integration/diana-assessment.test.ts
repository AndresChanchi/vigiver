// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assessDianaHistory } from "./diana-assessment.ts";
const bundle=JSON.parse(readFileSync(new URL("../evidence/diana/authorization-v1-observations.json",import.meta.url),"utf8"));
test("derives the four expected decisions from all seven committed observations",async()=>{const r=await assessDianaHistory(bundle);assert.deepEqual(r.findings.map(x=>[x.stage,x.finding.outcome]),[["target-deployed","transfer-path-conditional"],["controller-deployed","transfer-path-conditional"],["ownership-migrated","onward-transfer-unsupported"],["protected-executed","onward-transfer-unsupported"]]);assert.equal(r.observationHashes.length,7);assert.ok(r.findings.every(x=>!x.finding.executionAuthorized));assert.equal(r.scope,"historical-reference-only");});
test("reports deterministic decisions without claiming authenticated proof",async()=>{const a=await assessDianaHistory(bundle),b=await assessDianaHistory(bundle);assert.equal(JSON.stringify(a),JSON.stringify(b));assert.equal(a.trust,"rpc-observation");});
test("rejects partial, reordered or substituted records",async()=>{await assert.rejects(assessDianaHistory({...bundle,records:bundle.records.slice(0,-1)}));const b=structuredClone(bundle);[b.records[0],b.records[1]]=[b.records[1],b.records[0]];await assert.rejects(assessDianaHistory(b));b.records=structuredClone(bundle.records);b.records[1].evidence=b.records[0].evidence;await assert.rejects(assessDianaHistory(b));});
test("rejects tampering even in the controller-deployment observation not used by a finding",async()=>{const b=structuredClone(bundle);b.records[2].evidence.observation.runtime.bytes=0;await assert.rejects(assessDianaHistory(b));});
