// SPDX-License-Identifier: MIT OR Apache-2.0
// Validate the official SDK's native decoded values, not a guessed binary layout.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export const observation=JSON.parse(readFileSync(new URL('./fixtures/agent-view-1599.json',import.meta.url),'utf8'));
const SCHEMA_SHA256='652dfa6ce2ad6541cc2fd868c24c55f9c5ac009c3970dff39375ffe30dd0aed8';
const OBSERVED_SHA256='4d1ed3cad3e8385c618f51fa2f74e07e88d5c4a4b010b61d917f5729d07af2a8';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const own=(o,k)=>Object.hasOwn(o,k);
function require(ok,label){if(!ok)throw new Error('Unexpected AgentView '+label);}
function object(v){return v!==null && typeof v==='object' && !Array.isArray(v);}
function variant(v,name,count){
    require(object(v) && Object.keys(v).length===1 && own(v,name) &&
        Array.isArray(v[name]) && v[name].length===count,'variant '+name);
    return v[name];
}
function optional(v){
    if(object(v) && own(v,'None')){variant(v,'None',0);return null;}
    const [value]=variant(v,'Some',1);
    require(value!==null && value!==undefined,'Some payload');
    return value;
}
const fields=['agent_uri','agent_wallet','external_reference','metadata_hash',
    'on_chain_metadata','owner_account','registered_at','revocation_reason',
    'revoked_at','status','token_id'];
export function verifyAgentView(decoded,expected){
    const [r]=variant(decoded,'Some',1);
    require(object(r) && Object.keys(r).length===fields.length && fields.every(k=>own(r,k)),'fields');
    require(r.token_id==='3f06000000000000','token id');
    require(r.owner_account===expected.owner,'owner');
    require(variant(r.status,'Active',0).length===0,'status');
    const uri=optional(r.agent_uri);
    require(uri===expected.uri,'URI');
    const hashBytes=optional(r.metadata_hash);
    require(Array.isArray(hashBytes) && hashBytes.length===32 &&
        hashBytes.every(v=>typeof v==='bigint' && v>=0n && v<=255n),'metadata hash bytes');
    const hash=Buffer.from(hashBytes.map(Number)).toString('hex');
    require(hash===expected.hash,'metadata hash');
    require(optional(r.external_reference)===null,'external reference');
    require(optional(r.agent_wallet)===expected.owner,'agent wallet');
    require(Array.isArray(r.on_chain_metadata) && r.on_chain_metadata.length===0,'on-chain metadata (review any new entries)');
    require(optional(r.revoked_at)===null && optional(r.revocation_reason)===null,'revocation');
    require(typeof r.registered_at==='string' && Number.isFinite(Date.parse(r.registered_at)),'registration time');
    return {tokenId:'1599',uri,metadataHash:hash,status:'Active',registeredAt:r.registered_at,agentWallet:expected.owner};
}
export function validateSchema(schema){
    require(schema?.type==='versioned' && schema.buffer instanceof ArrayBuffer,'versioned module schema');
    const bytes=Buffer.from(schema.buffer);
    require(bytes.length===11501 && sha256(bytes)===SCHEMA_SHA256,'module schema commitment');
    return schema.buffer;
}
export function observedBytes(){
    const bytes=Buffer.from(observation.returnValueHex,'hex');
    require(bytes.length===125 && sha256(bytes)===OBSERVED_SHA256 &&
        observation.returnValueSha256===OBSERVED_SHA256 && observation.moduleSchemaSha256===SCHEMA_SHA256,'regression fixture commitment');
    return bytes;
}
// For this restricted record (empty on-chain metadata, no external reference or
// revocation), a present URI adds its four-byte size and UTF-8 bytes. This is
// only a framing guard against trailing bytes; the SDK decodes every field.
export function validateFrame(raw,uri){
    const bytes=Buffer.from(raw);
    require(bytes.length===125+(uri===null?0:4+Buffer.byteLength(uri,'utf8')),'return length');
    return bytes;
}
// The recorded JSON was printed with a bigint-to-decimal-string replacer.
// Restore ONLY the schema's known u8 array; keep all other values unchanged.
// SDK 11.1.1 returns null-prototype records (including enum variants).
function sdkRecord(value){
    if(Array.isArray(value))return value.map(sdkRecord);
    if(object(value))return Object.assign(Object.create(null),
        Object.fromEntries(Object.entries(value).map(([k,v])=>[k,sdkRecord(v)])));
    return value;
}
export function nativeObservedFixture(){
    const value=sdkRecord(observation.decoded);
    const [record]=variant(value,'Some',1);
    const bytes=optional(record.metadata_hash);
    require(Array.isArray(bytes) && bytes.length===32 && bytes.every(v=>
        typeof v==='string' && /^(0|[1-9][0-9]{0,2})$/.test(v) && Number(v)<=255),
        'recorded metadata hash bytes');
    record.metadata_hash.Some[0]=bytes.map(v=>BigInt(v));
    return value;
}
export function verifyObservedFixture(decode,expected){
    const raw=observedBytes();
    const decoded=decode(raw);
    assert.deepEqual(decoded,nativeObservedFixture(),'SDK decode differs from recorded observation');
    return verifyAgentView(decoded,{...expected,uri:null,hash:expected.hash});
}
