// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyAgentView,validateSchema,observedBytes,validateFrame,observation,nativeObservedFixture,verifyObservedFixture} from './agent-view.mjs';
import {readPolicy} from './read-policy.mjs';
const expected={owner:'3a9ZtfSFSGiHYBQG23ZWrNLi6kqpjcJjr49Kbj63utjthDSsLa',uri:null,hash:'b19b4bcb0de1f77653335f5b6668d110785ebb95bb9d74187e1e0a0d9bde9616'};
const decoded=()=>nativeObservedFixture();
test('observed 125-byte fixture matches recorded SHA-256',()=>{
    const bytes=observedBytes();assert.equal(bytes.length,125);assert.equal(bytes[0],1);assert.equal(bytes[1],8);
    assert.deepEqual(validateFrame(bytes,null),bytes);
});
test('fixture restores SDK null-prototype variants and bigint bytes only',()=>{
    const value=decoded();const r=value.Some[0];
    for(const obj of [value,r,r.metadata_hash,r.agent_uri,r.status])assert.equal(Object.getPrototypeOf(obj),null);
    assert.equal(r.metadata_hash.Some[0][0],177n);
    assert.equal(typeof r.token_id,'string');assert.equal(typeof r.registered_at,'string');
    assert.equal(observation.decoded.Some[0].metadata_hash.Some[0][0],'177');
    assert.throws(()=>verifyAgentView(observation.decoded,expected));
});
test('official decoded native record validates',()=>assert.equal(verifyAgentView(decoded(),expected).metadataHash,expected.hash));
test('anchored URI and new hash must match exactly',()=>{
    const value=decoded();const r=value.Some[0];const uri='https://example.org/card.json';const hash='ac'.repeat(32);
    r.agent_uri={Some:[uri]};r.metadata_hash={Some:[Array(32).fill(172n)]};
    assert.equal(verifyAgentView(value,{...expected,uri,hash}).uri,uri);
    assert.throws(()=>verifyAgentView(value,expected));
    assert.throws(()=>verifyAgentView(value,{...expected,uri,hash:'ad'.repeat(32)}));
});
test('wrong identity, malformed variants, metadata and revocation reject',()=>{
    for(const mutate of [v=>{v.Some[0].token_id='4006000000000000'},v=>{v.Some[0].owner_account='wrong'},
        v=>{v.Some[0].agent_wallet={None:[]}},v=>{v.Some[0].status={Revoked:[]}},v=>{v.Some[0].external_reference={Some:[{}]}},
        v=>{v.Some[0].on_chain_metadata=[{}]},v=>{v.Some[0].revoked_at={Some:['2026-12-01T20:00:00Z']}},
        v=>{v.Some[0].metadata_hash.Some[0][0]=256n},v=>{v.Some[0].metadata_hash.Some[0][0]=-1n},
        v=>{v.Some[0].metadata_hash.Some[0][0]='177'},v=>{v.Some[0].metadata_hash.Some[0][0]=177},
        v=>{v.Some[0].metadata_hash.Some[0][0]='0177'},v=>{v.Some[0].metadata_hash.Some[0].pop()},
        v=>{v.Some[0].metadata_hash.Some[0][0]=0n},v=>{v.Some[0].agent_uri={None:[0]}},v=>{v.Some[0].agent_uri={Some:[null]}},
        v=>{v.Some[0].agent_uri={None:[],Some:[]}},v=>{delete v.Some[0].status},v=>{v.Some[0].extra=1}]){
        const v=decoded();mutate(v);assert.throws(()=>verifyAgentView(v,expected));
    }
    for(const v of [{None:[]},{Some:[]},{Some:[{},{}]},null]) assert.throws(()=>verifyAgentView(v,expected));
});
test('truncated and trailing raw bytes rejected by framing guard',()=>{
    const b=observedBytes();for(let n=0;n<b.length;n++)assert.throws(()=>validateFrame(b.subarray(0,n),null));
    assert.throws(()=>validateFrame(Buffer.concat([b,Buffer.from([0])]),null));
    const uri='https://example.org/card.json';
    assert.equal(validateFrame(Buffer.alloc(125+4+Buffer.byteLength(uri)),uri).length,125+4+Buffer.byteLength(uri));
});
test('missing, unversioned and mutated schema rejected',()=>{
    for(const schema of [undefined,{type:'unversioned',buffer:new ArrayBuffer(11501)},{type:'versioned',buffer:new ArrayBuffer(11501)},{type:'versioned',buffer:new ArrayBuffer(1)}])assert.throws(()=>validateSchema(schema));
});
test('regression harness compares actual decoder input and output (injected test double)',()=>{
    let count=0;const decoder=raw=>{count++;assert.deepEqual(raw,observedBytes());return decoded();};
    assert.equal(verifyObservedFixture(decoder,expected).status,'Active');assert.equal(count,1);
    assert.throws(()=>verifyObservedFixture(()=>({None:[]}),expected));
    assert.throws(()=>verifyObservedFixture(()=>observation.decoded,expected));
    const changed=decoded();changed.Some[0].metadata_hash.Some[0][0]=0n;
    assert.throws(()=>verifyObservedFixture(()=>changed,expected));
    const changedTime=decoded();changedTime.Some[0].registered_at='2026-12-01T18:11:14.311+00:00';
    assert.throws(()=>verifyObservedFixture(()=>changedTime,expected));
});
function policy(budgetMs=120000){let now=0;const delays=[];return {delays,read:readPolicy({budgetMs,clock:()=>now,pause:async d=>{delays.push(d);now+=d;},random:()=>0,log:()=>{}})};}
const rpcError=code=>Object.assign(new Error(code),{code});
test('transient read retries with bounded backoff',async()=>{
    const {read,delays}=policy();let attempts=0;
    assert.equal(await read('query',async()=>{if(++attempts<3)throw rpcError('UNAVAILABLE');return 42;}),42);
    assert.deepEqual(delays,[250,500]);
});
test('three total attempts at most',async()=>{
    const {read}=policy();let attempts=0;
    await assert.rejects(read('query',async()=>{attempts++;throw rpcError('DEADLINE_EXCEEDED');}));assert.equal(attempts,3);
});
test('permanent error and budget do not retry',async()=>{
    for(const [budget,code] of [[120000,'INVALID_ARGUMENT'],[15000,'UNAVAILABLE']]){
        const {read,delays}=policy(budget);let attempts=0;
        await assert.rejects(read('query',async()=>{attempts++;throw rpcError(code);}));assert.equal(attempts,1);assert.deepEqual(delays,[]);
    }
});
