// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import {observeContract} from "./contract-observation.ts";
import {observeProxy} from "./proxy-observation.ts";
const A="0x"+"ab".repeat(20),B="0x"+"cd".repeat(20),W="0x"+"0".repeat(24)+B.slice(2),Z="0x"+"0".repeat(64);
const H={number:"0x20",hash:"0x"+"12".repeat(32),timestamp:"0x100"};
function reader(){return {async chainId(){return "0x1";},async block(){return H;},async code(){return "0x6000";},async call(){return W;},async storage(_a:string,_s:string,_b:string):Promise<unknown>{return Z;}};}
async function fixture(){const r=reader();return {r,e:await observeContract(r,{chainId:1n,address:A,sourceId:"fixture"})};}
test("reads all five slots at exact historical height",async()=>{const {r,e}=await fixture();const calls:string[][]=[];r.storage=async(a,s,b)=>{calls.push([a,s,b]);return Z;};const p=await observeProxy(r,e);assert.equal(p.slots.length,5);assert.equal(new Set(calls.map(x=>x[1])).size,5);assert.ok(calls.every(x=>x[0]===A&&x[2]==="0x20"));assert.ok(p.slots.every(x=>x.kind==="zero"));assert.equal(p.references.length,0);});
test("legacy and standard references are observed once, admin is not followed",async()=>{const {r,e}=await fixture();let i=0;r.storage=async()=>[W,"0x"+"0".repeat(24)+"ef".repeat(20),Z,W,Z][i++];const p=await observeProxy(r,e);assert.equal(p.references.length,1);assert.equal(p.references[0]!.observation.address,B);assert.equal(p.slots[3]!.name,"zeppelinos-implementation");});
test("keeps zero malformed unavailable and noncanonical distinct",async()=>{const {r,e}=await fixture();let i=0;r.storage=async()=>{i++;if(i===3)throw Error("private");return [Z,"0x1",null,"0x"+"ff".repeat(32),Z][i-1];};const p=await observeProxy(r,e);assert.deepEqual(p.slots.map(s=>s.kind),["zero","invalid-response","unavailable","noncanonical","zero"]);assert.ok(!JSON.stringify(p).includes("private"));});
test("fails if anchor changes before or after reads",async()=>{const {r,e}=await fixture();let i=0;r.block=async()=>++i===1?H:{...H,hash:"0x"+"99".repeat(32)};await assert.rejects(observeProxy(r,e),/anchor mismatch/);});
test("rejects tampered original evidence",async()=>{const {r,e}=await fixture();await assert.rejects(observeProxy(r,{...e,evidenceHash:"0x"+"00".repeat(32)}),/integrity/);});
