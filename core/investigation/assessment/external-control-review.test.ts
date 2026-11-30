// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {observeContract} from "../evm/contract-observation.ts";
import {reviewExternalControl} from "./external-control-review.ts";
const A="0x"+"ab".repeat(20),W="0x"+"0".repeat(24)+"cd".repeat(20),Z="0x"+"0".repeat(64),H={number:"0x20",hash:"0x"+"12".repeat(32),timestamp:"0x100"};
async function fixture(){const r={async chainId(){return "0x1";},async block(){return H;},async code(){return "0x6000";},async call(){return W;},async storage():Promise<unknown>{return Z;}};return {r,e:await observeContract(r,{chainId:1n,address:A,sourceId:"fixture"})};}
test("zero slots never prove immutability or absence of authority",async()=>{const {r,e}=await fixture();const f=await reviewExternalControl(r,e);assert.equal(f.structure,"no-known-slot-signals");assert.equal(f.permissionSemantics,"unverified");assert.equal(f.executionAuthorized,false);assert.equal(f.mitigation,"requires-further-review");});
test("slot and role signals trigger review, never execution",async()=>{const {r,e}=await fixture();r.storage=async()=>W;const f=await reviewExternalControl(r,e);assert.equal(f.structure,"proxy-slot-signals");assert.ok(f.reviewPaths.includes("review-proxy-delegation-and-upgrade-authority"));assert.ok(f.reviewPaths.includes("review-role-control-and-transfer-mechanisms"));assert.equal(f.executionAuthorized,false);});
test("different reference addresses are ambiguous",async()=>{const {r,e}=await fixture();let i=0;r.storage=async()=>[W,Z,"0x"+"0".repeat(24)+"ef".repeat(20),Z,Z][i++];assert.equal((await reviewExternalControl(r,e)).structure,"ambiguous-reference-signals");});
test("unavailable slots do not become zero slots",async()=>{const {r,e}=await fixture();r.storage=async()=>{throw Error("unavailable");};assert.equal((await reviewExternalControl(r,e)).structure,"slot-evidence-incomplete");});
