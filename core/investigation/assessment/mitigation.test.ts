// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { observeContract } from "../evm/contract-observation.ts";
import { assessMitigation } from "./mitigation.ts";
const bundle=JSON.parse(readFileSync(new URL("../evidence/diana/authorization-v1-observations.json",import.meta.url),"utf8"));
const e=(n:number)=>bundle.records[n].evidence;
test("original owner has only a conditional transfer path",async()=>{const r=await assessMitigation(e(0));assert.equal(r.outcome,"transfer-path-conditional");assert.equal(r.executionAuthorized,false);assert.ok(r.requiredChecks.includes("review-irreversible-v1-ownership-transfer"));assert.ok(r.requiredChecks.includes("establish-owner-execution-capability"));});
test("controller ownership does not imply successor migration is possible",async()=>{const r=await assessMitigation(e(3),e(4));assert.equal(r.outcome,"onward-transfer-unsupported");assert.equal(r.executionAuthorized,false);assert.deepEqual(r.requiredChecks,[]);});
test("without matching controller evidence the outcome is unresolved",async()=>{assert.equal((await assessMitigation(e(3))).outcome,"insufficient-evidence");});
test("unknown external targets have no supported proposal",async()=>{const obs=await observeContract({async chainId(){return "0x66eee";},async block(){return {number:"0x1",hash:"0x"+"11".repeat(32),timestamp:"0x2"};},async code(){return "0x6001";},async call(){return "0x"+"0".repeat(24)+"22".repeat(20);}}, {chainId:421614n,address:"0x"+"33".repeat(20),sourceId:"fixture"});const r=await assessMitigation(obs);assert.equal(r.outcome,"unsupported-target");assert.equal(r.executionAuthorized,false);});
test("does not accept a precomputed claim as observation",async()=>{await assert.rejects(assessMitigation({kind:"owner-address-observed",recognizedTarget:true}));});
test("historical findings are deterministic and never authorize execution",async()=>{const a=await assessMitigation(e(5),e(6));const b=await assessMitigation(e(5),e(6));assert.deepEqual(a,b);assert.equal(a.outcome,"onward-transfer-unsupported");assert.equal(a.executionAuthorized,false);});
