// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {prepareProtectionReview} from "./protection-proposal.ts";
import {fixture} from "../evm/authority-fixture.ts";
test("role and slot signals produce investigation paths, not executable proposals",async()=>{const f=fixture({proxy:true});const r=await prepareProtectionReview(f.reader,await f.target());assert.deepEqual(r.proposal.paths,["role-transfer-review","upgrade-authority-review","replacement-or-migration-review"]);assert.equal(r.proposal.executionAuthorized,false);assert.equal(r.proposal.status,"investigation-required");assert.ok(r.exposure.every(e=>e.exposure==="not-established"));assert.equal(r.exposure.length,r.graph.nodes.length);});
test("unknown permissions never imply a feasible migration",async()=>{const f=fixture({owner:null});const r=await prepareProtectionReview(f.reader,await f.target());assert.deepEqual(r.proposal.paths,["replacement-or-migration-review"]);assert.equal(r.proposal.status,"investigation-required");});
test("requires chain-local enforcement and successor analysis",async()=>{const f=fixture();const r=await prepareProtectionReview(f.reader,await f.target());assert.ok(r.proposal.requiredChecks.includes("verify-chain-local-pqc-enforcement"));assert.ok(r.proposal.requiredChecks.includes("evaluate-state-asset-and-successor-migration"));});
