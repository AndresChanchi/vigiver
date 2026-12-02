// SPDX-License-Identifier: MIT OR Apache-2.0
// Actual saved-evidence reconstruction; no SDK or signing is simulated as real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {IDENTITY} from './identity.mjs';
import {prepareReviewEndorsement} from './endorsement.mjs';
import {prepareOwnerEndorsement} from '../owner-endorsement.ts';
import {savedEvidenceReader,endorsementEvidenceReader} from '../evidence-tools.ts';
import {readFileSync} from 'node:fs';
import {loadSavedReview} from '../saved-review-loader.ts';
import {runReviewSession,referencePlanner,sha256Text} from '../review-session.ts';
const identity={schema:'vigiver-concordium-current-identity-v1',source:'node-reported-finalized-state',network:IDENTITY.network,genesis:IDENTITY.genesis,module:IDENTITY.module,registry:{index:IDENTITY.registryIndex,subindex:IDENTITY.registrySubindex},tokenId:IDENTITY.tokenId,owner:IDENTITY.owner,cardSha256:IDENTITY.cardSha256,uri:IDENTITY.uri,status:'Active',block:'ab'.repeat(32)};
const reader=savedEvidenceReader(loadSavedReview);
const prepare=(review,origin='deterministic-reference')=>prepareReviewEndorsement({review,origin,identity,reader,prepare:prepareOwnerEndorsement});
const sample=()=>runReviewSession({target:'diana-reference',goal:'review-administrative-protection'},reader,referencePlanner);
test('real saved Diana review binds the exact canonical endorsement',async()=>{const review=await sample();const p=await prepare(review);const payload=JSON.parse(p.message);assert.equal(payload.identity.cardSha256,'0x'+IDENTITY.cardSha256);assert.equal(payload.reviewSha256,review.reportSha256);assert.equal(payload.evidenceCommitment,review.report.evidence.commitment);assert.equal(payload.executionAuthorized,false);assert.equal(p.messageSha256,await sha256Text(p.message));assert.equal(payload.declaredReviewOrigin,'deterministic-reference');});
test('modified review rejected even after recomputing commitment',async()=>{const review=await sample();review.report.proposal.executionAuthorized=true;review.reportSha256=await sha256Text(JSON.stringify(review.report));await assert.rejects(prepare(review),/reconstruction mismatch/);});

// Source selection is explicit and cannot silently fall back to another target.
test('endorsement evidence source separates published checkpoints and Foundry',async()=>{
    let loads=0;
    const load=async id=>{loads++;return loadSavedReview(id);};
    const saved=endorsementEvidenceReader(load);
    await assert.rejects(saved('diana-foundry'),/explicit fresh capture/);
    assert.equal(loads,0);
    assert.deepEqual(await saved('diana-reference'),await reader('diana-reference'));
    const recorded=endorsementEvidenceReader(load,'{}');
    await assert.rejects(recorded('diana-reference'),/Invalid Foundry evidence input/);
    await assert.rejects(recorded('diana-foundry'));
    assert.equal(loads,1);
});
const evidencePath=process.env.VIGIVER_FOUNDRY_EVIDENCE;
const reviewPath=process.env.VIGIVER_FOUNDRY_REVIEW;
test('captured Foundry review reconstructs and binds exact endorsement bytes', {skip:!evidencePath&&!reviewPath},async()=>{
    assert.ok(evidencePath&&reviewPath,'Both captured file paths are required');
    const raw=readFileSync(evidencePath,'utf8');
    const original=JSON.parse(readFileSync(reviewPath,'utf8'));
    const recorded=endorsementEvidenceReader(async()=>{throw Error('Unexpected saved loader');},raw);
    const p=await prepareReviewEndorsement({review:original,origin:'deterministic-reference',identity,reader:recorded,prepare:prepareOwnerEndorsement});
    const payload=JSON.parse(p.message);
    assert.equal(payload.target,'diana-foundry');
    assert.equal(payload.reviewSha256,original.reportSha256);
    assert.equal(payload.evidenceCommitment,JSON.parse(raw).reportSha256);
    assert.equal(payload.purpose,'review-endorsement-only');
    assert.equal(payload.executionAuthorized,false);
    assert.equal(p.messageSha256,await sha256Text(p.message));
    assert.deepEqual(await runReviewSession(original.report.objective,recorded,referencePlanner),original);
    const changed=JSON.parse(raw);
    changed.report.owner=changed.report.owner===changed.report.controller?changed.report.executor:changed.report.controller;
    changed.reportSha256=await sha256Text(JSON.stringify(changed.report));
    const invalid=endorsementEvidenceReader(loadSavedReview,JSON.stringify(changed));
    await assert.rejects(prepareReviewEndorsement({review:original,origin:'deterministic-reference',identity,reader:invalid,prepare:prepareOwnerEndorsement}));
    const changedReview=structuredClone(original);
    changedReview.report.proposal.executionAuthorized=true;
    changedReview.reportSha256=await sha256Text(JSON.stringify(changedReview.report));
    await assert.rejects(prepareReviewEndorsement({review:changedReview,origin:'deterministic-reference',identity,reader:recorded,prepare:prepareOwnerEndorsement}),/reconstruction mismatch/);
});
