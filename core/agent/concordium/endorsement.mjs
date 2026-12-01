// SPDX-License-Identifier: MIT OR Apache-2.0
// Portable endorsement boundary. Trusted adapters supply review reconstruction,
// current identity and SDK; an imported bundle never supplies those adapters.
import {IDENTITY} from './identity.mjs';
const schema='vigiver-signed-owner-endorsement-v1';
const origins=['external-chat','connected-model','deterministic-reference'];
const check=(ok,label)=>{if(!ok)throw Error('Endorsement rejected: '+label);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const fields=(v,ks)=>object(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
function signatureOf(value){
    check(object(value),'signature map');
    const keyIndex=k=>/^(0|[1-9][0-9]{0,2})$/.test(k)&&Number(k)<=255;
    const credentials=Object.keys(value);
    check(credentials.length>0&&credentials.length<=256&&credentials.every(keyIndex),'credential indexes');
    const result={};
    for(const c of credentials){
        const keys=value[c];check(object(keys),'key map');
        const indexes=Object.keys(keys);
        check(indexes.length>0&&indexes.length<=256&&indexes.every(keyIndex),'key indexes');
        result[c]={};
        for(const k of indexes){check(typeof keys[k]==='string'&&/^[0-9a-f]{128}$/.test(keys[k]),'signature bytes');result[c][k]=keys[k];}
    }
    return result;
}
function currentIdentity(v){
    check(v?.schema==='vigiver-concordium-current-identity-v1'&&v.source==='node-reported-finalized-state'&&v.network===IDENTITY.network&&v.genesis===IDENTITY.genesis&&v.module===IDENTITY.module&&v.registry?.index===IDENTITY.registryIndex&&v.registry?.subindex===IDENTITY.registrySubindex&&v.tokenId===IDENTITY.tokenId&&v.owner===IDENTITY.owner&&v.cardSha256===IDENTITY.cardSha256&&v.uri===IDENTITY.uri&&v.status==='Active'&&/^[0-9a-f]{64}$/.test(v.block),'current identity');
    return {network:v.network,registry:`${v.registry.index},${v.registry.subindex}`,tokenId:v.tokenId,owner:v.owner,cardSha256:'0x'+v.cardSha256};
}
export async function prepareReviewEndorsement({review,origin,identity,reader,prepare}){
    check(origins.includes(origin),'declared origin');
    const detached=JSON.parse(JSON.stringify(review));
    const prepared=await prepare(detached,reader,currentIdentity(identity),origin);
    check(prepared.payload?.purpose==='review-endorsement-only'&&prepared.executionAuthorized===false&&prepared.payload.executionAuthorized===false,'purpose');
    return {review:detached,origin,message:prepared.message,messageSha256:prepared.messageSha256};
}
export function createSignedEndorsement(prepared,signature){
    return {schema,review:prepared.review,declaredReviewOrigin:prepared.origin,message:prepared.message,messageSha256:prepared.messageSha256,signature:signatureOf(signature)};
}
// readCurrent must perform a NEW registry/card read for each verification.
// The account read is pinned to that exact finalized block, not latest.
export async function verifySignedEndorsement(input,{readCurrent,client,sdk,read=(_name,op)=>op(),reader,prepare}){
    check(fields(input,['schema','review','declaredReviewOrigin','message','messageSha256','signature'])&&input.schema===schema,'bundle schema');
    const bundle=JSON.parse(JSON.stringify(input));
    const signature=signatureOf(bundle.signature);
    const identity=await readCurrent();
    const expected=await prepareReviewEndorsement({review:bundle.review,origin:bundle.declaredReviewOrigin,identity,reader,prepare});
    check(bundle.message===expected.message&&bundle.messageSha256===expected.messageSha256,'exact reconstructed message');
    const address=sdk.AccountAddress.fromBase58(identity.owner);
    const block=sdk.BlockHash.fromHexString(identity.block);
    const account=await read('getAccountInfo',()=>client.getAccountInfo(address,block));
    check(sdk.AccountAddress.toBase58(account.accountAddress)===identity.owner,'account address');
    check(await sdk.verifyMessageSignature(expected.message,signature,account)===true,'account credentials/signature');
    return {schema:'vigiver-verified-owner-endorsement-v1',attribution:'operator-endorsed',proposalSignatureVerified:true,executionAuthorized:false,declaredReviewOrigin:expected.origin,modelAuthorshipVerified:false,reviewSha256:bundle.review.reportSha256,messageSha256:expected.messageSha256,owner:identity.owner,tokenId:identity.tokenId,cardSha256:identity.cardSha256,block:identity.block,observedAt:identity.observedAt,source:'node-reported-finalized-state',limitations:'Current credential verification; does not establish signing time, model authorship or execution permission.'};
}
