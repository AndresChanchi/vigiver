// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from "bun:test";
import assert from "node:assert/strict";
import {collectAuthorityGraph} from "./authority-graph.ts";
import {fixture,TARGET,OWNER,ADMIN,IMPL} from "../evm/authority-fixture.ts";
test("includes role and proxy-slot edges and observed endpoints",async()=>{const f=fixture({proxy:true});const g=await collectAuthorityGraph(f.reader,await f.target());assert.deepEqual(g.nodes.map(e=>e.observation.address),[TARGET,OWNER,ADMIN,IMPL]);assert.deepEqual(g.edges.map(e=>[e.kind,e.label,e.to]),[["role-getter-signal","owner",OWNER],["proxy-slot-signal","eip1967-implementation",IMPL],["proxy-slot-signal","eip1967-admin",ADMIN]]);assert.equal(g.executionAuthorized,false);assert.equal(g.permissionSemantics,"unverified");});
test("does not recursively expand administrative accounts",async()=>{const f=fixture({proxy:true});await collectAuthorityGraph(f.reader,await f.target());assert.ok(f.calls.filter(c=>c.method==="storage").every(c=>c.address===TARGET));});
test("represents self ownership without recursive traversal",async()=>{const f=fixture({owner:TARGET});const g=await collectAuthorityGraph(f.reader,await f.target());assert.equal(g.nodes.length,1);assert.equal(g.edges[0]!.to,TARGET);});
test("unavailable getters do not create authority edges",async()=>{const f=fixture({owner:null});const g=await collectAuthorityGraph(f.reader,await f.target());assert.equal(g.edges.length,0);assert.equal(g.permissionSemantics,"unverified");});
