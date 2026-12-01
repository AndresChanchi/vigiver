// SPDX-License-Identifier: MIT OR Apache-2.0
// Actual saved-evidence reconstruction; no SDK or signing is simulated as real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {IDENTITY} from './identity.mjs';
import {prepareReviewEndorsement} from './endorsement.mjs';
import {prepareOwnerEndorsement} from '../owner-endorsement.ts';
import {savedEvidenceReader} from '../evidence-tools.ts';
import {loadSavedReview} from '../saved-review-loader.ts';
import {runReviewSession,referencePlanner,sha256Text} from '../review-session.ts';
const identity={schema:'vigiver-concordium-current-identity-v1',source:'node-reported-finalized-state',network:IDENTITY.network,genesis:IDENTITY.genesis,module:IDENTITY.module,registry:{index:IDENTITY.registryIndex,subindex:IDENTITY.registrySubindex},tokenId:IDENTITY.tokenId,owner:IDENTITY.owner,cardSha256:IDENTITY.cardSha256,uri:IDENTITY.uri,status:'Active',block:'ab'.repeat(32)};
const reader=savedEvidenceReader(loadSavedReview);
const prepare=(review,origin='deterministic-reference')=>prepareReviewEndorsement({review,origin,identity,reader,prepare:prepareOwnerEndorsement});
const sample=()=>runReviewSession({target:'diana-reference',goal:'review-administrative-protection'},reader,referencePlanner);
test('real saved Diana review binds the exact canonical endorsement',async()=>{const review=await sample();const p=await prepare(review);const payload=JSON.parse(p.message);assert.equal(payload.identity.cardSha256,'0x'+IDENTITY.cardSha256);assert.equal(payload.reviewSha256,review.reportSha256);assert.equal(payload.evidenceCommitment,review.report.evidence.commitment);assert.equal(payload.executionAuthorized,false);assert.equal(p.messageSha256,await sha256Text(p.message));assert.equal(payload.declaredReviewOrigin,'deterministic-reference');});
test('modified review rejected even after recomputing commitment',async()=>{const review=await sample();review.report.proposal.executionAuthorized=true;review.reportSha256=await sha256Text(JSON.stringify(review.report));await assert.rejects(prepare(review),/reconstruction mismatch/);});
