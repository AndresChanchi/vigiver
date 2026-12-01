// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {IDENTITY,verifyAgentRecord,verifyCardBytes,sha256,readIdentity,fetchCard} from './identity.mjs';
function native(){
    const r=Object.assign(Object.create(null),{token_id:'3f06000000000000',owner_account:IDENTITY.owner,agent_wallet:{Some:[IDENTITY.owner]},agent_uri:{Some:[IDENTITY.uri]},metadata_hash:{Some:[IDENTITY.cardSha256.match(/../g).map(x=>BigInt('0x'+x))]},external_reference:{None:[]},on_chain_metadata:[],registered_at:IDENTITY.registrationTime,status:{Active:[]},revoked_at:{None:[]},revocation_reason:{None:[]}});
    return {Some:[r]};
}
test('native anchored identity validates',()=>{const r=verifyAgentRecord(native());assert.equal(r.status,'Active');assert.equal(r.cardSha256,IDENTITY.cardSha256);});
test('identity mutations fail closed',()=>{
    for(const mutate of [r=>r.token_id='0000000000000000',r=>r.owner_account='wrong',r=>r.agent_wallet={None:[]},r=>r.agent_uri={Some:['https://example.org']},r=>r.metadata_hash.Some[0][0]=0n,r=>r.metadata_hash.Some[0][0]='172',r=>r.metadata_hash.Some[0][0]=256n,r=>r.status={Revoked:[]},r=>r.revoked_at={Some:['today']},r=>r.external_reference={Some:[{}]},r=>r.on_chain_metadata=[{}],r=>r.registered_at='wrong',r=>r.extra=true]){const v=native();mutate(v.Some[0]);assert.throws(()=>verifyAgentRecord(v));}
    assert.throws(()=>verifyAgentRecord({None:[]}));
});
test('Web Crypto SHA-256 reference vector',async()=>assert.equal(await sha256(new TextEncoder().encode('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
test('wrong card content rejects',async()=>{await assert.rejects(verifyCardBytes(new Uint8Array(3407)),/SHA-256/);await assert.rejects(verifyCardBytes(new Uint8Array(1)),/length/);});
test('wrong genesis rejects before registry query',async()=>{const client={getConsensusStatus:async()=>({genesisBlock:'wrong'}),getInstanceInfo:()=>{throw new Error('should not run');}};await assert.rejects(readIdentity({client,sdk:{BlockHash:{toHexString:x=>x}}}),/genesis/);});
test('card transport rejects oversized response and wrong destination',async()=>{
    const mock=(url,n)=>async()=>({ok:true,url,body:new ReadableStream({start(c){c.enqueue(new Uint8Array(n));c.close();}})});
    await assert.rejects(fetchCard(mock(IDENTITY.uri,3408)),/oversized/);
    await assert.rejects(fetchCard(mock('https://example.org',1)),/HTTP response/);
});
// The exact card in Git is tested on the real checkout, separately from synthetic tests.
if(process.env.VIGIVER_TEST_COMMITTED_CARD==='1')test('committed card bytes and badge match',async()=>{const b=await readFile(new URL('./agent-card.json',import.meta.url));assert.equal(await verifyCardBytes(b),'Vigiver');const changed=Uint8Array.from(b);changed[0]^=1;await assert.rejects(verifyCardBytes(changed));});
