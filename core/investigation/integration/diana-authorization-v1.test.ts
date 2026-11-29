// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { buildDianaPlan, collectDianaObservations, requireSameBundle, serializeDianaBundle } from "./diana-authorization-v1.ts";
import type { EvmReadPort } from "../evm/contract-observation.ts";

const addr = (x: string) => "0x" + x.repeat(20);
const hash = (x: string) => "0x" + x.repeat(32);
const TARGET = addr("11"), CONTROLLER = addr("22"), OWNER = addr("33"), AUTHORITY = addr("44");
const T_HASH = hash("aa"), C_HASH = hash("bb"), KEY = hash("cc");
const block = (n: number) => ({blockNumber: String(n), blockHash: hash(n.toString(16).padStart(2,"0"))});
function fixture() {
    return {
        manifest: {schema:"vigiver-deployment-manifest-v1",protocol:"vigiver-authorization-v1",network:{evmChainId:9800,nativeChainId:"qorechain-diana",environment:"testnet"},contracts:{
            controlledAdministrativeTarget:{...block(10),address:TARGET,runtimeKeccak256:T_HASH,initialState:{owner:OWNER}},
            protectedAuthorizationController:{...block(20),address:CONTROLLER,runtimeKeccak256:C_HASH,configuration:{authority:AUTHORITY,target:TARGET,targetCodeHash:T_HASH},initialState:{admittedKeySha256:KEY}}
        }},
        migration:{migration:{...block(30),result:"PASS",network:"qorechain-diana",ownershipMigrated:true,runtimeVerified:true,target:TARGET,previousOwner:OWNER,newOwner:CONTROLLER,parameter:"10",applicationNonce:"0",policyEpoch:"1",revoked:false}},
        execution:{execution:{...block(40),blockTimestamp:"140",result:"PASS",network:"qorechain-diana",runtimeVerified:true,allTransitionEventsVerified:true,target:TARGET,controller:CONTROLLER,owner:CONTROLLER,executor:OWNER,authority:AUTHORITY,authorityKeyHash:KEY,previousParameter:"10",parameter:"11",previousNonce:"0",applicationNonce:"1",policyEpoch:"1",revoked:false}}
    };
}
function plan(f = fixture()) { return buildDianaPlan(f.manifest,f.migration,f.execution); }
const keccakFixture = (code: string) => code === "0x6001" ? T_HASH : C_HASH;
function reader(): EvmReadPort {
    return {
        async chainId(){return "0x2648";},
        async block(tag){const n=Number(BigInt(tag));return {number:tag,hash:block(n).blockHash,timestamp:"0x"+(100+n).toString(16)};},
        async code(address){return address===TARGET?"0x6001":"0x6002";},
        async call(tx,tag){if(tx.to===CONTROLLER)throw new Error("fixture revert");return "0x"+"0".repeat(24)+(BigInt(tag)<30n?OWNER:CONTROLLER).slice(2);},
    };
}

test("builds seven ordered probes at four historical anchors",()=>{
    const p=plan();assert.deepEqual(p.map(x=>[x.stage,x.role,x.height,x.expectedOwner]),[
        ["target-deployed","target",10n,OWNER], ["controller-deployed","target",20n,OWNER], ["controller-deployed","controller",20n,null],
        ["ownership-migrated","target",30n,CONTROLLER],["ownership-migrated","controller",30n,null],
        ["protected-executed","target",40n,CONTROLLER],["protected-executed","controller",40n,null]
    ]);
});
test("rejects wrong network, mismatched role and unverified checkpoint",()=>{
    let f=fixture();f.manifest.network.evmChainId=1;assert.throws(()=>plan(f),/network/);
    f=fixture();f.execution.execution.owner=OWNER;assert.throws(()=>plan(f),/identity/);
    f=fixture();f.migration.migration.ownershipMigrated=false;assert.throws(()=>plan(f),/verification/);
    f=fixture();f.execution.execution.authorityKeyHash=hash("dd");assert.throws(()=>plan(f),/key/);
});
test("rejects unordered anchors and malformed hashes or quantities",()=>{
    let f=fixture();f.execution.execution.blockNumber="30";assert.throws(()=>plan(f),/ordered/);
    f=fixture();f.execution.execution.blockNumber="040";assert.throws(()=>plan(f),/quantity/);
    f=fixture();f.migration.migration.blockHash="0x12";assert.throws(()=>plan(f),/hex/);
});
test("collects deterministic evidence through the actual observation module",async()=>{
    const a=await collectDianaObservations(reader(),plan(),keccakFixture);
    const b=await collectDianaObservations(reader(),plan(),keccakFixture);
    assert.equal(a.records.length,7);assert.equal(a.trust,"rpc-observation");assert.deepEqual(a,b);
    for(const record of a.records){
        assert.equal(record.evidence.observation.runtime.bytes,2);
        assert.equal(record.evidence.observation.trust,"rpc-observation");
        assert.equal(record.evidence.evidenceJson,JSON.stringify(record.evidence.observation));
        assert.notEqual(record.evidence.observation.runtime.sha256,record.runtimeKeccak256);
    }
    assert.equal(a.records[2]!.evidence.observation.ownerProbe.result.kind,"call-unavailable");
    requireSameBundle(serializeDianaBundle(a),b);
});
test("fails if provider presents a consistent but different historical block",async()=>{
    const r=reader();const base=r.block;r.block=async tag=>({...await base(tag) as object,hash:hash("dd")});
    await assert.rejects(collectDianaObservations(r,plan(),keccakFixture),/Historical block mismatch/);
});
test("fails if checkpoint timestamp changes",async()=>{
    const p=plan().map(x=>x.stage==="protected-executed"?{...x,expectedTimestamp:"999"}:x);
    await assert.rejects(collectDianaObservations(reader(),p,keccakFixture),/timestamp mismatch/);
});
test("rejects empty runtime and incorrect Keccak commitment",async()=>{
    const r=reader();r.code=async()=>"0x";
    await assert.rejects(collectDianaObservations(r,plan(),keccakFixture),/Missing runtime/);
    await assert.rejects(collectDianaObservations(reader(),plan(),()=>hash("ee")),/Runtime commitment mismatch/);
});
test("rejects wrong or unavailable target owner observations",async()=>{
    const r=reader();r.call=async()=>"0x"+"0".repeat(24)+AUTHORITY.slice(2);
    await assert.rejects(collectDianaObservations(r,plan(),keccakFixture),/owner observation mismatch/);
    r.call=async()=>{throw new Error("unavailable");};
    await assert.rejects(collectDianaObservations(r,plan(),keccakFixture),/owner observation mismatch/);
});
test("preserves controller probe outcomes without interpreting them as authority",async()=>{
    const r=reader();const base=r.call;r.call=async(tx,tag)=>tx.to===CONTROLLER?"0x":base(tx,tag);
    const a=await collectDianaObservations(r,plan(),keccakFixture);
    assert.equal(a.records[2]!.expectedOwner,null);assert.equal(a.records[2]!.evidence.observation.ownerProbe.result.kind,"noncanonical-return");
    const b=await collectDianaObservations(reader(),plan(),keccakFixture);
    assert.throws(()=>requireSameBundle(serializeDianaBundle(a),b),/bundle differs/);
});
test("does not accept a partial plan or altered saved evidence",async()=>{
    await assert.rejects(collectDianaObservations(reader(),plan().slice(0,-1),keccakFixture),/Incomplete historical plan/);
    const a=await collectDianaObservations(reader(),plan(),keccakFixture);
    assert.throws(()=>requireSameBundle(serializeDianaBundle(a).replace("rpc-observation","proof"),a),/bundle differs/);
});
