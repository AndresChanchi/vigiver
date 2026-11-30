// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {assessCryptographicExposure} from "./cryptographic-exposure.ts";
import {fixture,TARGET,IMPL} from "../evm/authority-fixture.ts";
test("never infers classical or PQ exposure from empty or unknown runtime",async()=>{for(const code of ["0x","0x6000"]){const e=await assessCryptographicExposure(await fixture({codes:{[TARGET]:code}}).target());assert.equal(e.exposure,"not-established");assert.equal(e.postQuantumProtection,"not-established");}});
test("delegation and clone signals require reference policy review",async()=>{for(const code of ["0xef0100"+IMPL.slice(2),"0x363d3d373d3d3d363d73"+IMPL.slice(2)+"5af43d82803e903d91602b57fd5bf3"]){const e=await assessCryptographicExposure(await fixture({codes:{[TARGET]:code}}).target());assert.ok(e.requiredEvidence.includes("verify-chain-support-and-referenced-runtime-and-policy"));assert.equal(e.exposure,"not-established");}});
test("does not accept a caller-supplied mechanism or modified evidence",async()=>{const t=await fixture().target();await assert.rejects(assessCryptographicExposure({...t,mechanism:{pattern:"safe"}}),/integrity/);});
