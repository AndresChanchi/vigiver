// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {observeContract} from "./contract-observation.ts";
import {observeAdministrativeProbes} from "./administrative-probes.ts";
const A="0x"+"ab".repeat(20),W="0x"+"0".repeat(24)+"cd".repeat(20),H={number:"0x20",hash:"0x"+"12".repeat(32),timestamp:"0x100"};
async function fixture(){const r={async chainId(){return "0x1";},async block(){return H;},async code(){return "0x6000";},async call(_t:any,_b:string):Promise<unknown>{return W;}};return {r,e:await observeContract(r,{chainId:1n,address:A,sourceId:"fixture"})};}
test("only fixed read-only probes reach the original address and block",async()=>{const {r,e}=await fixture();let calls:any[]=[];r.call=async(t,b)=>{calls.push([t,b]);return W;};const p=await observeAdministrativeProbes(r,e);assert.equal(p.length,6);assert.equal(new Set(calls.map(x=>x[0].data)).size,6);assert.ok(calls.every(([t,b])=>t.to===A&&t.from==="0x"+"0".repeat(40)&&t.gas==="0x30d40"&&t.value==="0x0"&&b==="0x20"));assert.ok(p.every(x=>x.kind==="address"));assert.deepEqual(calls.map(x=>x[0].data),["0xf851a440","0x5c60da1b","0x35d99f35","0x9fd0506d","0xbd102430","0x38a63183"]);});
test("retains distinctions without leaking provider diagnostics",async()=>{const {r,e}=await fixture();let i=0;r.call=async()=>{if(i++===0)throw Error("private");return [null,"0x","0x"+"0".repeat(64),"0x"+"ff".repeat(4097),W,"0xzz"][i-1];};const p=await observeAdministrativeProbes(r,e);assert.deepEqual(p.map(x=>x.kind),["unavailable","noncanonical","zero","invalid-response","address","invalid-response"]);assert.ok(!JSON.stringify(p).includes("private"));});
test("rechecks anchor and refuses mismatched chain",async()=>{const {r,e}=await fixture();r.chainId=async()=>"0x2";await assert.rejects(observeAdministrativeProbes(r,e),/chain mismatch/);});
