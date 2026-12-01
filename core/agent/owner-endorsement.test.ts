// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {prepareOwnerEndorsement} from './owner-endorsement.ts';
import {runReviewSession,referencePlanner,sha256Text,type EvidenceReader} from './review-session.ts';
const owner='3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8'; // public example; not an asserted owner
const id={network:'testnet',registry:'12802,0',tokenId:'42',owner,cardSha256:'0x'+'ab'.repeat(32)};
const objective={target:'usdc',goal:'review-administrative-protection'};
const reader:EvidenceReader=async target=>({target,commitment:'0x'+'12'.repeat(32),scope:'external-read-only',sourceMode:'saved',paths:['role-transfer-review','replacement-or-migration-review']});
const sample=()=>runReviewSession(objective,reader,referencePlanner);
test('canonical unsigned endorsement binds exact validated review and identity reference',async()=>{
    const review=await sample();const a=await prepareOwnerEndorsement(review,reader,id,'external-chat');
    assert.equal(a.payload.reviewSha256,review.reportSha256);assert.equal(a.payload.evidenceCommitment,review.report.evidence.commitment);
    assert.equal(a.payload.identity.tokenId,'42');assert.equal(a.payload.identity.registry.index,'12802');
    assert.equal(a.message,JSON.stringify(a.payload));assert.equal(a.messageSha256,await sha256Text(a.message));
    assert.equal(a.attribution,'not-established');assert.equal(a.executionAuthorized,false);
    assert.deepEqual(a,await prepareOwnerEndorsement(review,reader,id,'external-chat'));
});
test('identity, card and declared provenance change the exact message',async()=>{
    const review=await sample();const a=await prepareOwnerEndorsement(review,reader,id,'external-chat');
    for(const [ref,origin] of [[{...id,tokenId:'43'},'external-chat'],[{...id,cardSha256:'0x'+'cd'.repeat(32)},'external-chat'],[id,'connected-model']] as const){
        assert.notEqual((await prepareOwnerEndorsement(review,reader,ref,origin)).messageSha256,a.messageSha256);
    }
});
test('rejects mainnet, wrong registry, noncanonical token, malformed owner or hash',async()=>{
    const review=await sample();for(const ref of [{...id,network:'mainnet'},{...id,registry:'10082,0'},{...id,tokenId:'042'},{...id,tokenId:'18446744073709551616'},{...id,owner:'invalid'},{...id,cardSha256:'bad'},{...id,active:true}])await assert.rejects(prepareOwnerEndorsement(review,reader,ref,'external-chat'));
    await assert.rejects(prepareOwnerEndorsement(review,reader,id,'verified-model-authorship'));
});
test('rejects tampered report even if attacker recomputes hash',async()=>{
    const good=await sample();const report={...good.report,proposal:{...good.report.proposal,executionAuthorized:true}};
    await assert.rejects(prepareOwnerEndorsement({report,reportSha256:await sha256Text(JSON.stringify(report))},reader,id,'external-chat'),/reconstruction mismatch/);
    await assert.rejects(prepareOwnerEndorsement({...good,reportSha256:'0x'+'11'.repeat(32)},reader,id,'external-chat'),/reconstruction mismatch/);
});
test('rejects stale evidence and invalid path without establishing attribution',async()=>{
    const review=await sample();const changed:EvidenceReader=async target=>({...await reader(target) as object,commitment:'0x'+'34'.repeat(32)});
    await assert.rejects(prepareOwnerEndorsement(review,changed,id,'external-chat'),/reconstruction mismatch/);
    const report={...review.report,proposal:{...review.report.proposal,selectedPaths:['upgrade-authority-review']}};
    await assert.rejects(prepareOwnerEndorsement({report,reportSha256:await sha256Text(JSON.stringify(report))},reader,id,'external-chat'),/transition/);
});
