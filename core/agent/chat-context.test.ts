// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {createAnalysisContext,renderChatContext,applyAnalysisDecision} from './chat-context.ts';
import {savedChatContext} from './public-review-context.ts';
import {loadSavedReview} from './saved-review-loader.ts';
import {SAVED_DEMO_IDS,sha256Text,type EvidenceReader} from './review-session.ts';
const objective={target:'usdc',goal:'review-administrative-protection'};
const reader:EvidenceReader=async target=>({target,commitment:'0x'+'12'.repeat(32),scope:'external-read-only',sourceMode:'saved',paths:['role-transfer-review','replacement-or-migration-review']});
const packet=()=>createAnalysisContext(objective,reader,{observation:'public-test-fixture'});
const decision=(hash:string,paths:unknown=['role-transfer-review'])=>JSON.stringify({schema:'vigiver-analysis-decision-v1',contextSha256:hash,selectedPaths:paths});
test('chat context is deterministic, detached and has an explicit non-authority boundary',async()=>{const summary={status:'public-test-fixture'};const a=await createAnalysisContext(objective,reader,summary);summary.status='mutated';assert.equal((a.context.publicFindings as {status:string}).status,'public-test-fixture');assert.equal(a.contextSha256,await sha256Text(JSON.stringify(a.context)));assert.equal(a.context.review.proposal.executionAuthorized,false);assert.match(renderChatContext(a,'es'),/Analiza las observaciones/);assert.match(renderChatContext(a),/untrusted evidence data/);});
test('chat decision selects paths, preserves unreviewed paths and cannot authorize',async()=>{const p=await packet();const a=await applyAnalysisDecision(p,decision(p.contextSha256),reader);assert.deepEqual(a.report.proposal.selectedPaths,['role-transfer-review']);assert.deepEqual(a.report.proposal.unreviewedPaths,['replacement-or-migration-review']);assert.equal(a.report.proposal.executionAuthorized,false);assert.equal(a.report.proposal.attribution,'not-established');});
test('rejects unknown, duplicate and empty paths, foreign context and extra fields',async()=>{const p=await packet();for(const raw of [decision(p.contextSha256,['sign']),decision(p.contextSha256,[]),decision(p.contextSha256,['role-transfer-review','role-transfer-review']),decision('0x'+'00'.repeat(32)),JSON.stringify({...JSON.parse(decision(p.contextSha256)),executionAuthorized:true}),'not json','x'.repeat(4097)])await assert.rejects(applyAnalysisDecision(p,raw,reader));});
test('rejects mutated context and changed trusted evidence',async()=>{const p=await packet();const tampered=structuredClone(p);tampered.context.reviewSha256='0x'+'00'.repeat(32);await assert.rejects(applyAnalysisDecision(tampered,decision(p.contextSha256),reader),/commitment/);await assert.rejects(applyAnalysisDecision(p,decision(p.contextSha256),async t=>({...await reader(t) as object,commitment:'0x'+'34'.repeat(32)})),/Evidence changed/);});
test('context budget rejects rather than silently truncating',async()=>{await assert.rejects(createAnalysisContext(objective,reader,{text:'a'.repeat(100000)}),/budget/);});
test('all published checkpoints produce usable compact context through actual evidence checks',async()=>{for(const id of SAVED_DEMO_IDS){const {packet:p,reader:r}=await savedChatContext(id,loadSavedReview);assert.equal(p.context.review.objective.target,id);assert.ok(renderChatContext(p).length>500);assert.equal(p.context.review.proposal.executionAuthorized,false);const a=await applyAnalysisDecision(p,decision(p.contextSha256,[p.context.review.evidence.paths[0]]),r);assert.equal(a.report.proposal.executionAuthorized,false);}});

test('fresh Foundry target cannot enter the published checkpoint context', async () => {
    let loads = 0;

    await assert.rejects(
        savedChatContext('diana-foundry', async () => {
            loads++;
            throw Error('Unexpected loader access');
        }),
        /Unsupported saved target/
    );

    assert.equal(loads, 0);

    await assert.rejects(
        loadSavedReview('diana-foundry'),
        /Unsupported saved target/
    );
});
