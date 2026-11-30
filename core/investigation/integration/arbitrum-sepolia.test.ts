// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { collectArbitrumDemo, verifyArbitrumDemo, serializeArbitrumDemo, DEMO_TARGETS } from "./arbitrum-sepolia.ts";
import { collectContractBatch } from "../evm/contract-batch.ts";
import type { EvmReadPort } from "../evm/contract-observation.ts";
function fixture(empty=false,chain="0x66eee") {
    const seen:string[]=[];
    const reader:EvmReadPort={async chainId(){return chain;},async block(){return {number:"0x10",hash:"0x"+"aa".repeat(32),timestamp:"0x20"};},async code(address){seen.push(address);return empty?"0x":"0x6000";},async call(){return "0x"+"00".repeat(12)+"ab".repeat(20);}};
    return {reader,seen};
}
test("collects three documented external addresses and never authorizes execution",async()=>{const f=fixture();const r=await collectArbitrumDemo(f.reader);assert.deepEqual(f.seen,DEMO_TARGETS.map(x=>x.address));assert.equal(r.scope,"external-read-only");assert.equal(r.batch.findings.length,3);assert.ok(r.batch.findings.every(x=>x.outcome==="unsupported-target"&&!x.executionAuthorized));});
test("rejects missing runtime and wrong chain",async()=>{await assert.rejects(collectArbitrumDemo(fixture(true).reader),/Unexpected or missing/);await assert.rejects(collectArbitrumDemo(fixture(false,"0x1").reader));});
test("reconstructs offline and reproduces exact fixture at explicit height",async()=>{const r=await collectArbitrumDemo(fixture().reader);const s=serializeArbitrumDemo(r);assert.equal(serializeArbitrumDemo(await verifyArbitrumDemo(JSON.parse(s))),s);assert.equal(serializeArbitrumDemo(await collectArbitrumDemo(fixture().reader,16n)),s);});
test("rejects altered catalogue, labels and execution claims",async()=>{const r=await collectArbitrumDemo(fixture().reader);await assert.rejects(verifyArbitrumDemo({...r,targets:[...r.targets].reverse()}));await assert.rejects(verifyArbitrumDemo({...r,scope:"authorized"}));await assert.rejects(verifyArbitrumDemo({...r,batch:{...r.batch,findings:r.batch.findings.map(x=>({...x,executionAuthorized:true}))}}));});
test("rejects internally consistent observations of other addresses or sources",async()=>{const f=fixture();const r=await collectArbitrumDemo(f.reader);const addresses=DEMO_TARGETS.map(x=>x.address);for(const request of [{chainId:421614n,sourceId:"another-source",addresses},{chainId:421614n,sourceId:"arbitrum-sepolia-public-evm",addresses:[...addresses].reverse()}]){const batch=await collectContractBatch(f.reader,request);await assert.rejects(verifyArbitrumDemo({...r,batch}),/Unexpected or missing/);}});
