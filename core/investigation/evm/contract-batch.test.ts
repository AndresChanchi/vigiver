// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { collectContractBatch, verifyContractBatch, serializeContractBatch } from "./contract-batch.ts";
import type { EvmReadPort } from "./contract-observation.ts";
const a = "0x"+"11".repeat(20), b = "0x"+"22".repeat(20), owner = "0x"+"00".repeat(12)+"33".repeat(20);
const request = {chainId:421614n,sourceId:"fixture",addresses:[a,b]};
function fixture(change=false, chain="0x66eee") {
    const tags:string[]=[]; let blocks=0;
    const reader:EvmReadPort={async chainId(){return chain;},async block(tag){tags.push(tag);blocks++;return {number:"0x2",hash:"0x"+(change&&blocks>2?"bb":"aa").repeat(32),timestamp:"0x3"};},async code(address){return address===a?"0x6001":"0x";},async call(){return owner;}};
    return {reader,tags};
}
test("resolves latest once, pins every following query and derives conservative findings",async()=>{const f=fixture();const r=await collectContractBatch(f.reader,request);assert.deepEqual(f.tags,["latest","0x2","0x2","0x2"]);assert.equal(r.observations.length,2);assert.equal(r.findings[0]!.authority.kind,"unrecognized-runtime");assert.equal(r.findings[1]!.authority.kind,"empty-runtime");assert.ok(r.findings.every(x=>x.outcome==="unsupported-target"&&!x.executionAuthorized));});
test("supports explicit heights, mixed case addresses and another EVM chain",async()=>{const f=fixture(false,"0x1");const r=await collectContractBatch(f.reader,{...request,chainId:1n,block:2n,addresses:["0x"+"AB".repeat(20)]});assert.deepEqual(f.tags,["0x2","0x2"]);assert.equal(r.observations[0]!.observation.address,"0x"+"ab".repeat(20));});
test("rejects invalid or excessive targets before RPC",async()=>{const f=fixture();for(const list of [[],[a,a],[a,"bad"],Array.from({length:9},(_,i)=>"0x"+String(i).repeat(40))]) await assert.rejects(collectContractBatch(f.reader,{...request,addresses:list}));assert.deepEqual(f.tags,[]);});
test("rejects wrong chain and consistent per-target but mismatched batch anchor",async()=>{await assert.rejects(collectContractBatch(fixture(false,"0x1").reader,request));await assert.rejects(collectContractBatch(fixture(true).reader,request),/Batch anchor mismatch/);});
test("reconstructs a saved batch exactly",async()=>{const r=await collectContractBatch(fixture().reader,request);assert.deepEqual(await verifyContractBatch(JSON.parse(serializeContractBatch(r))),r);});
test("rejects changed findings, evidence and duplicate observations",async()=>{const r=await collectContractBatch(fixture().reader,request);await assert.rejects(verifyContractBatch({...r,findings:[{...r.findings[0],executionAuthorized:true},r.findings[1]]}));await assert.rejects(verifyContractBatch({...r,observations:[r.observations[0],r.observations[0]]}));await assert.rejects(verifyContractBatch({...r,observations:[{...r.observations[0],evidenceHash:"0x"+"00".repeat(32)},r.observations[1]]}));});
test("rejects mixing valid observations from distinct block anchors",async()=>{const r=await collectContractBatch(fixture().reader,request);const f=fixture();const altered:EvmReadPort={...f.reader,async block(){return {number:"0x2",hash:"0x"+"bb".repeat(32),timestamp:"0x3"};}};const s=await collectContractBatch(altered,request);await assert.rejects(verifyContractBatch({...r,observations:[r.observations[0],s.observations[1]]}),/Batch anchor mismatch/);});
