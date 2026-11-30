// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import * as transport from "./http-evm-reader.ts";
const A="0x"+"ab".repeat(20), URL="https://rpc.example/";
function factory(){const f=transport.createHttpEvmStorageReader;if(typeof f!=="function")throw new Error("RED: storage reader missing");return f;}
function response(value:unknown){return new Response(JSON.stringify({jsonrpc:"2.0",id:1,result:value}));}
test("storage is opt-in and retains the original four-method port",()=>{assert.deepEqual(Object.keys(transport.createHttpEvmReader(URL)).sort(),["block","call","chainId","code"]);const r=factory()(URL);assert.deepEqual(Object.keys(r).sort(),["block","call","chainId","code","storage"]);assert.ok(Object.isFrozen(r));});
test("storage maps exact address slot and height to eth_getStorageAt",async()=>{let sent:unknown;const r=factory()(URL,{fetch:async(_,init)=>{sent=JSON.parse(String(init.body));return response("0x"+"00".repeat(32));}});assert.equal(await r.storage(A.toUpperCase().replace("0X","0x"),"0x1234","0x20"),"0x"+"00".repeat(32));assert.deepEqual(sent,{jsonrpc:"2.0",id:1,method:"eth_getStorageAt",params:[A,"0x1234","0x20"]});});
test("rejects invalid slots heights and addresses before fetch",async()=>{let count=0;const r=factory()(URL,{fetch:async()=>{count++;return response(null);}});for(const [a,s,b] of [[A,"0x00","0x20"],[A,"0x"+"f".repeat(65),"0x20"],[A,"0x0","latest"],["0x12","0x0","0x20"]])await assert.rejects(r.storage(a!,s!,b!),{kind:"invalid-request"});assert.equal(count,0);});
test("preserves malformed results and sanitizes RPC failures",async()=>{assert.equal(await factory()(URL,{fetch:async()=>response("0x1")}).storage(A,"0x0","0x20"),"0x1");const r=factory()(URL,{fetch:async()=>new Response(JSON.stringify({jsonrpc:"2.0",id:1,error:{code:-32000,message:"private endpoint"}}))});await assert.rejects(r.storage(A,"0x0","0x20"),{message:"EVM read failed: rpc-error"});});
