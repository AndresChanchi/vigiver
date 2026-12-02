// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {captureFoundryState,checkFoundryEvidence,type Release} from '../investigation/integration/diana-foundry-state.ts';
import {runBoundedRpcOperation} from '../investigation/evm/bounded-rpc-operation.ts';
import {runReviewSession,referencePlanner,sha256Text,type EvidenceReader} from '../agent/review-session.ts';
import {prepareOwnershipMigration} from './ownership-migration.ts';
const h=(c:string)=>'0x'+c.repeat(64), a=(c:string)=>'0x'+c.repeat(40);
const w=(n:number)=>n.toString(16).padStart(64,'0'), word=(n:number)=>'0x'+w(n);
const addr=(v:string)=>'0x'+v.slice(2).padStart(64,'0');
const sha=(b:Uint8Array)=>'0x'+createHash('sha256').update(b).digest('hex');
const key=Buffer.alloc(2592,7), keyHash=sha(key);
const rawKey='0x'+[1,1,128,1,2592].map(w).join('')+key.toString('hex');
const names=['i_authority()', 'i_target()', 'i_targetCodeHash()', 's_admittedKeyHash()', 's_policyEpoch()', 's_nextNonce()', 's_revoked()', 'controlState()', 's_previouslyAdmittedKeys(bytes32)', 'targetState()', 'owner()', 'parameter()', 'pqcKeyStatus(address)'] as const;
const release:Release={target:a('1'),controller:a('2'),authority:a('3'),executor:a('4'),targetRuntimeSha256:sha(Buffer.from('6001','hex')),controllerRuntimeSha256:sha(Buffer.from('6002','hex')),targetCodeHash:h('5'),keyHash,manifestSha256:h('6'),selectors:Object.fromEntries(names.map((n,i)=>[n,'0x'+(i+1).toString(16).padStart(8,'0')])) as Release['selectors']};
const objective={target:'diana-foundry',goal:'review-administrative-protection'} as const;
const encode=(v:unknown)=>JSON.stringify(v);
const transferData='0xf2fde38b'+release.controller.slice(2).padStart(64,'0');
function fixture(o:{owner?:string;parameter?:number;epoch?:number;nonce?:number;key?:string;height?:number;hash?:string;afterHash?:string;afterChain?:string;simulation?:string;failSimulation?:boolean;chain?:string;runtime?:string}={}){
    const tag='0x'+(o.height??16).toString(16);
    const block={number:tag,hash:o.hash??h('7'),timestamp:'0x'+((o.height??16)+16).toString(16)};
    let simulations=0,reads=0;
    const responses:Record<string,string>={'owner()':addr(o.owner??release.executor),'parameter()':word(o.parameter??10),'i_authority()':addr(release.authority),'i_target()':addr(release.target),'i_targetCodeHash()':release.targetCodeHash,'s_admittedKeyHash()':keyHash,'s_policyEpoch()':word(o.epoch??1),'s_nextNonce()':word(o.nonce??0),'s_revoked()':word(0),'controlState()':h('8'),'s_previouslyAdmittedKeys(bytes32)':word(1),'targetState()':h('9'),'pqcKeyStatus(address)':o.key??rawKey};
    const reader={chainId:async()=>{reads++;return simulations?o.afterChain??'0x2648':o.chain??'0x2648';},block:async(t:string)=>{reads++;assert.ok(t==='latest'||t===tag);return {...block,hash:simulations?o.afterHash??block.hash:block.hash};},code:async(v:string,t:string)=>{reads++;assert.equal(t,tag);return o.runtime??(v===release.target?'0x6001':'0x6002');},call:async(tx:{to:string;from:string;data:string;gas:string;value:string},t:string)=>{reads++;assert.equal(t,tag);assert.equal(tx.gas,'0x30d40');assert.equal(tx.value,'0x0');if(tx.data===transferData){simulations++;assert.deepEqual(tx,{from:release.executor,to:release.target,data:transferData,value:'0x0',gas:'0x30d40'});if(o.failSimulation)throw Error('simulated rejection');return o.simulation??'0x';}const name=names.find(n=>release.selectors[n]===tx.data.slice(0,10));assert.ok(name);return responses[name];}};
    return {reader,get simulations(){return simulations;},get reads(){return reads;}};
}
async function input(o:Parameters<typeof fixture>[0]={}){
    const e=await captureFoundryState(fixture(o).reader,release), raw=encode(e);
    // Fixture adapter uses the actual evidence validator and the same strict session boundary.
    const load:EvidenceReader=async target=>{assert.equal(target,'diana-foundry');const checked=await checkFoundryEvidence(JSON.parse(raw),release);return {target,commitment:checked.reportSha256,scope:'controlled-testnet',sourceMode:'fresh',paths:[checked.report.finding]};};
    const review=await runReviewSession(objective,load,referencePlanner);
    return {raw,review,load,e};
}
test('prepares only the exact reviewed transfer on a newer unchanged anchor',async()=>{
    const {raw,review,load,e}=await input();const f=fixture({height:17,hash:h('a')});
    const p=await prepareOwnershipMigration(f.reader,release,raw,encode(review),load);
    assert.equal(f.simulations,1);assert.equal(p.plan.reviewSha256,review.reportSha256);assert.equal(p.plan.reviewEvidenceSha256,e.reportSha256);assert.equal(p.plan.currentEvidenceSha256,p.currentEvidence.reportSha256);
    assert.equal(p.plan.block.number,'17');assert.equal(p.plan.transaction.data,transferData);assert.equal(p.plan.expectedPostconditions.owner,release.controller);assert.equal(p.plan.expectedPostconditions.parameter,'10');assert.equal(p.plan.expectedPostconditions.nextNonce,'0');assert.equal(p.plan.executionAuthorized,false);assert.equal(p.plan.nativeAdmissionVerified,false);assert.equal(p.plan.transactionsBroadcast,0);assert.equal(p.planSha256,await sha256Text(encode(p.plan)));
});
test('tampered review or mismatched evidence is rejected before RPC',async()=>{
    const {raw,review,load,e}=await input();const f=fixture();
    const changed=structuredClone(review);(changed.report.proposal as {executionAuthorized:boolean}).executionAuthorized=true;changed.reportSha256=await sha256Text(encode(changed.report));
    await assert.rejects(prepareOwnershipMigration(f.reader,release,raw,encode(changed),load),/reconstruction mismatch/);
    const changedEvidence=structuredClone(e);changedEvidence.report.parameter='99';changedEvidence.reportSha256=await sha256Text(encode(changedEvidence.report));
    await assert.rejects(prepareOwnershipMigration(f.reader,release,encode(changedEvidence),encode(review),load));
    const foreign=await input({height:17,hash:h('a')});await assert.rejects(prepareOwnershipMigration(f.reader,release,foreign.raw,encode(review),load),/not bound/);assert.equal(f.reads,0);
});
test('already migrated and noninitial reviewed states cannot prepare a migration',async()=>{
    for(const o of [{owner:release.controller},{parameter:11},{epoch:2},{nonce:1}]){const {raw,review,load}=await input(o);const f=fixture();await assert.rejects(prepareOwnershipMigration(f.reader,release,raw,encode(review),load));assert.equal(f.reads,0);}
});
test('changes in live owner, parameter, policy, keys, network or runtime prevent simulation',async()=>{
    const {raw,review,load}=await input();for(const o of [{owner:release.controller},{parameter:11},{epoch:2},{nonce:1},{key:'0x'},{chain:'0x1'},{runtime:'0x60'},{height:15},{hash:h('a')}]){const f=fixture(o);await assert.rejects(prepareOwnershipMigration(f.reader,release,raw,encode(review),load));assert.equal(f.simulations,0);}
});
test('simulation failures, unexpected output and changed anchor or network never produce a plan',async()=>{
    const {raw,review,load}=await input();for(const o of [{failSimulation:true},{simulation:'0x00'},{afterHash:h('a')},{afterChain:'0x1'}]){const f=fixture(o);await assert.rejects(prepareOwnershipMigration(f.reader,release,raw,encode(review),load));assert.equal(f.simulations,1);}
});
test('actual bounded HTTP transport carries only read requests and exact simulation',async()=>{
    const {raw,review,load}=await input();const f=fixture({height:17,hash:h('a')});const methods:string[]=[];
    const result=await runBoundedRpcOperation('https://evm-testnet.qore.host','diana-official',port=>prepareOwnershipMigration(port,release,raw,encode(review),load),()=>{}, {maxRequests:60,fetch:async(_url,init)=>{
        const {method,params}=JSON.parse(String(init?.body));methods.push(method);let result:unknown;
        switch(method){case 'eth_chainId':result=await f.reader.chainId();break;case 'eth_getBlockByNumber':result=await f.reader.block(params[0]);break;case 'eth_getCode':result=await f.reader.code(params[0],params[1]);break;case 'eth_call':result=await f.reader.call(params[0],params[1]);break;default:throw Error('Unexpected transport method');}
        return Response.json({jsonrpc:'2.0',id:1,result});
    }});
    assert.equal(methods.length,22);assert.equal(f.simulations,1);assert.equal(result.plan.executionAuthorized,false);assert.deepEqual(await checkFoundryEvidence(result.currentEvidence,release),result.currentEvidence);
});
