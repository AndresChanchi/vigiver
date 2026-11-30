// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {collectArbitrumDemo} from "./arbitrum-sepolia.ts";
import {collectArbitrumControlReview,serializeControlReview} from "./arbitrum-control-review.ts";
const H={number:"0x20",hash:"0x"+"12".repeat(32),timestamp:"0x100"};
function reader(){return {async chainId(){return "0x66eee";},async block(){return H;},async code(){return "0x6000";},async call(){return "0x";},async storage(){return "0x"+"0".repeat(64);}};}
test("reproduces original batch then derives three deterministic reviews",async()=>{const r=reader();const saved=await collectArbitrumDemo(r);const a=await collectArbitrumControlReview(r,saved),b=await collectArbitrumControlReview(r,saved);assert.equal(a.findings.length,3);assert.ok(a.findings.every(x=>!x.executionAuthorized));assert.equal(serializeControlReview(a),serializeControlReview(b));});
test("rejects altered original before extended reads",async()=>{const r=reader();const saved=await collectArbitrumDemo(r);let calls=0;r.storage=async()=>{calls++;return "0x"+"0".repeat(64);};await assert.rejects(collectArbitrumControlReview(r,{...saved,network:"other"}),/mismatch/);assert.equal(calls,0);});
test("rejects incomplete historical storage instead of recording a passing demo",async()=>{const r=reader();const saved=await collectArbitrumDemo(r);r.storage=async()=>{throw Error("archive unavailable");};await assert.rejects(collectArbitrumControlReview(r,saved),/storage evidence incomplete/);});
test("rejects historical runtime mismatch before extended reads",async()=>{const r=reader();const saved=await collectArbitrumDemo(r);let calls=0;r.code=async()=>"0x6001";r.storage=async()=>{calls++;return "0x"+"0".repeat(64);};await assert.rejects(collectArbitrumControlReview(r,saved),/reproduction mismatch/);assert.equal(calls,0);});
