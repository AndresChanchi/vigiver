// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {collectAdministrativeAccounts} from "./administrative-accounts.ts";
import {fixture,TARGET,OWNER,ADMIN,BLOCK} from "./authority-fixture.ts";
test("deduplicates and sorts administrative accounts at the exact anchor",async()=>{const f=fixture();const t=await f.target();f.calls.length=0;const a=await collectAdministrativeAccounts(f.reader,t,[ADMIN,OWNER,OWNER.toUpperCase().replace("0X","0x")]);assert.deepEqual(a.map(x=>x.observation.address),[OWNER,ADMIN]);assert.equal(a[0]!.observation.runtime.bytes,0);assert.ok(f.calls.filter(x=>x.block!==undefined).every(x=>x.block===BLOCK.number));assert.equal(f.calls.filter(x=>x.method==="code").length,2);});
test("reuses target evidence for self reference",async()=>{const f=fixture();const t=await f.target();f.calls.length=0;assert.deepEqual(await collectAdministrativeAccounts(f.reader,t,[TARGET]),[t]);assert.equal(f.calls.filter(x=>x.method==="code").length,0);});
test("rejects invalid and over-budget addresses before network",async()=>{const f=fixture();const t=await f.target();f.calls.length=0;for(const a of [["0x12"],["0x"+"00".repeat(20)],Array(9).fill(OWNER)])await assert.rejects(collectAdministrativeAccounts(f.reader,t,a),/Invalid|budget/);assert.equal(f.calls.length,0);});
test("rejects changed anchors and unavailable account code",async()=>{const f=fixture();const t=await f.target();await assert.rejects(collectAdministrativeAccounts({...f.reader,block:async()=>({...BLOCK,hash:"0x"+"cd".repeat(32)})},t,[OWNER]),/anchor/);await assert.rejects(collectAdministrativeAccounts({...f.reader,code:async()=>{throw Error("unavailable");}},t,[OWNER]),/unavailable/);});
test("does not accept altered target evidence",async()=>{const f=fixture();const t=await f.target();await assert.rejects(collectAdministrativeAccounts(f.reader,{...t,evidenceHash:"0x"+"ff".repeat(32)},[OWNER]),/integrity/);});
