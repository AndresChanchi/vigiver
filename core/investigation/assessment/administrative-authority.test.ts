// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { observeContract, type ObservationEvidence } from "../evm/contract-observation.ts";
import { assessAdministrativeAuthority, DIANA_REFERENCE as R } from "./administrative-authority.ts";
const bundle = JSON.parse(readFileSync(new URL("../evidence/diana/authorization-v1-observations.json",import.meta.url),"utf8"));
const records = bundle.records.map((r:any)=>r.evidence) as ObservationEvidence[];
const old = records[0]!, migrated = records[3]!, controller = records[4]!;
async function variant(e:ObservationEvidence, overrides:{chainId?:bigint,address?:string,code?:string,raw?:unknown,sourceId?:string}={}) {
    const o=e.observation,p=o.ownerProbe.result;
    return observeContract({async chainId(){return "0x"+(overrides.chainId??BigInt(o.chainId)).toString(16);},async block(){return {number:"0x"+BigInt(o.block.number).toString(16),hash:o.block.hash,timestamp:"0x"+BigInt(o.block.timestamp).toString(16)};},async code(){return overrides.code??o.runtime.code;},async call(){return overrides.raw??("raw" in p?p.raw:null);}}, {chainId:overrides.chainId??BigInt(o.chainId),address:overrides.address??o.address,sourceId:overrides.sourceId??o.sourceId,block:BigInt(o.block.number)});
}
test("recognizes the historical original owner without inferring key type",async()=>{const f=await assessAdministrativeAuthority(old);assert.equal(f.kind,"owner-address-observed");assert.equal(f.ownerProbeAddress,"0x09e5bbaa835e19646957f4d08abe73ea7f5ba26a");assert.equal(f.recognizedTarget,true);});
test("requires controller runtime at the same historical anchor",async()=>{assert.equal((await assessAdministrativeAuthority(migrated)).kind,"controller-unconfirmed");const f=await assessAdministrativeAuthority(migrated,controller);assert.equal(f.kind,"reference-controller-observed");assert.equal(f.ownerProbeAddress,R.controller);assert.deepEqual(f.evidenceHashes,[migrated.evidenceHash,controller.evidenceHash]);});
test("rejects stale, unrelated or differently sourced controller evidence",async()=>{await assert.rejects(assessAdministrativeAuthority(migrated,records[2]));await assert.rejects(assessAdministrativeAuthority(migrated,await variant(controller,{address:R.target})));await assert.rejects(assessAdministrativeAuthority(migrated,await variant(controller,{sourceId:"other"})));});
test("does not infer authority from owner() on unknown code or other chains",async()=>{for(const e of [await variant(old,{code:"0x6001"}),await variant(old,{chainId:421614n}),await variant(old,{address:R.controller})]) {const f=await assessAdministrativeAuthority(e);assert.equal(f.kind,"unrecognized-runtime");assert.equal(f.recognizedTarget,false);assert.notEqual(f.ownerProbeAddress,null);}});
test("handles empty runtime and zero or noncanonical owner responses",async()=>{assert.equal((await assessAdministrativeAuthority(await variant(old,{code:"0x"}))).kind,"empty-runtime");for(const raw of ["0x","0x"+"00".repeat(32)]) assert.equal((await assessAdministrativeAuthority(await variant(old,{raw}))).kind,"owner-unresolved");});
test("does not recognize an altered controller runtime or interpret its owner probe",async()=>{assert.equal((await assessAdministrativeAuthority(migrated,await variant(controller,{code:"0x60"}))).kind,"controller-unconfirmed");assert.equal((await assessAdministrativeAuthority(migrated,await variant(controller,{raw:"0x"+"0".repeat(24)+R.target.slice(2)}))).kind,"reference-controller-observed");});
test("rejects tampered observations before assessment",async()=>{await assert.rejects(assessAdministrativeAuthority({...old,evidenceHash:"0x"+"00".repeat(32)}));});
