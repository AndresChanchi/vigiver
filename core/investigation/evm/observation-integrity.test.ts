// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { observeContract } from "./contract-observation.ts";
import { verifyObservationEvidence } from "./observation-integrity.ts";
const address = "0x" + "11".repeat(20);
const raw = "0x" + "0".repeat(24) + "22".repeat(20);
async function fixture(code: unknown = "0x6001", response: unknown = raw, unavailable = false) {
    return observeContract({async chainId(){return "0x1";},async block(){return {number:"0x2",hash:"0x"+"aa".repeat(32),timestamp:"0x3"};},async code(){return code;},async call(){if(unavailable)throw Error();return response;}}, {chainId:1n,address,sourceId:"fixture",block:2n});
}
async function recommit(e: any) {
    e.evidenceJson = JSON.stringify(e.observation);
    e.evidenceHash = "0x" + Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(e.evidenceJson))).toString("hex");
    return e;
}
test("reconstructs canonical evidence with no network",async()=>{const e=await fixture();assert.deepEqual(await verifyObservationEvidence(e),e);});
test("preserves every owner probe outcome",async()=>{for(const e of [await fixture("0x"),await fixture("0x60","0x"),await fixture("0x60",null),await fixture("0x60",raw,true),await fixture("0x60","0x"+"00".repeat(32))]) assert.deepEqual(await verifyObservationEvidence(e),e);});
test("rejects evidence hash and duplicate object tampering",async()=>{const e=await fixture();await assert.rejects(verifyObservationEvidence({...e,evidenceHash:"0x"+"00".repeat(32)}));await assert.rejects(verifyObservationEvidence({...e,observation:{...e.observation,sourceId:"altered"}}));});
test("rejects recommitted inconsistent runtime metadata",async()=>{const e=await fixture();const bad=structuredClone(e) as any;bad.observation.runtime.sha256="0x"+"00".repeat(32);await assert.rejects(verifyObservationEvidence(await recommit(bad)));bad.observation.runtime.bytes=99;await assert.rejects(verifyObservationEvidence(await recommit(bad)));});
test("rejects recommitted forged owner decoding and probe parameters",async()=>{const e=structuredClone(await fixture()) as any;e.observation.ownerProbe.result.address=address;await assert.rejects(verifyObservationEvidence(await recommit(e)));e.observation.ownerProbe.gas="0x1";await assert.rejects(verifyObservationEvidence(await recommit(e)));});
test("rejects malformed quantities and extra claims",async()=>{const e=structuredClone(await fixture()) as any;e.observation.block.number="02";await assert.rejects(verifyObservationEvidence(await recommit(e)));const f=structuredClone(await fixture()) as any;f.observation.proof="verified";await assert.rejects(verifyObservationEvidence(await recommit(f)));});
test("rejects oversized input and unexpected envelope fields",async()=>{const e=await fixture();await assert.rejects(verifyObservationEvidence({...e,evidenceJson:"x".repeat(280001)}));await assert.rejects(verifyObservationEvidence({...e,verified:true}));});
