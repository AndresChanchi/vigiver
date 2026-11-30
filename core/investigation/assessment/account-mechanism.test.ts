// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {identifyAccountMechanism} from "./account-mechanism.ts";
import {fixture,TARGET,IMPL} from "../evm/authority-fixture.ts";
const code7702="0xef0100"+IMPL.slice(2),clone="0x363d3d373d3d3d363d73"+IMPL.slice(2)+"5af43d82803e903d91602b57fd5bf3";
async function classify(code:string){return identifyAccountMechanism(await fixture({codes:{[TARGET]:code}}).target());}
test("empty code does not establish account or key type",async()=>{const m=await classify("0x");assert.equal(m.pattern,"empty-runtime");assert.equal(m.authorizationPolicy,"unverified");});
test("recognizes exact EIP-7702 format without inferring activation",async()=>{const m=await classify(code7702);assert.equal(m.pattern,"eip7702-format");assert.equal(m.referenceAddress,IMPL);assert.equal(m.authorizationPolicy,"unverified");});
test("recognizes exact canonical ERC-1167 runtime",async()=>{const m=await classify(clone);assert.equal(m.pattern,"erc1167-format");assert.equal(m.referenceAddress,IMPL);});
test("rejects appended bytes, alternate prefix and truncated formats",async()=>{for(const c of [code7702+"00",code7702.slice(0,-2),code7702.replace("ef0100","ef0101"),clone+"00",clone.slice(0,-2),"0x6000"])assert.equal((await classify(c)).pattern,"unrecognized-runtime");});
