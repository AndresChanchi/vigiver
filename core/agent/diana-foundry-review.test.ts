// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {runReviewSession,referencePlanner} from './review-session.ts';
const objective={target:'diana-foundry',goal:'review-administrative-protection'};
const evidence={target:'diana-foundry',commitment:'0x'+'12'.repeat(32),scope:'controlled-testnet',sourceMode:'fresh',paths:['ownership-migration-review']};
test('Foundry evidence can produce only a bounded controlled review',async()=>{
    const r=await runReviewSession(objective,async()=>evidence,referencePlanner);
    assert.equal(r.report.proposal.status,'controlled-testnet-review');assert.equal(r.report.proposal.executionAuthorized,false);assert.equal(r.report.proposal.evidenceCommitment,evidence.commitment);
    assert.deepEqual(r.report.tools,['inspect-evidence','ownership-migration-review','finish']);
});
test('Foundry paths reject historic, external, saved or unauthorized selections',async()=>{
    for(const v of [{...evidence,scope:'historical-reference'},{...evidence,sourceMode:'saved'},{...evidence,paths:['reference-history-review']},{...evidence,paths:['ownership-migration-review','protected-operation-review']}])await assert.rejects(runReviewSession(objective,async()=>v,referencePlanner));
    await assert.rejects(runReviewSession(objective,async()=>evidence,async v=>({tool:v.evidence?'protected-operation-review':'inspect-evidence'})));
    await assert.rejects(runReviewSession({...objective,target:'usdc'},async()=>({...evidence,target:'usdc',scope:'external-read-only',paths:['ownership-migration-review','replacement-or-migration-review']}),referencePlanner));
});
