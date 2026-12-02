// SPDX-License-Identifier: MIT OR Apache-2.0
import {captureFoundryState,checkFoundryEvidence,type Release,type FoundryInvestigation} from '../investigation/integration/diana-foundry-state.ts';
import type {EvmReadPort} from '../investigation/evm/contract-observation.ts';
import {runReviewSession,referencePlanner,sha256Text,type EvidenceReader} from '../agent/review-session.ts';

// Controlled Authorization v1 only. No wallet, signing or broadcast port.
const TRANSFER_SELECTOR = '0xf2fde38b'; // transferOwnership(address), checked against Cast in the CLI acceptance gate.
const GAS = '0x30d40'; // Existing read transport limit; not a transaction gas estimate.
const OBJECTIVE = {target:'diana-foundry',goal:'review-administrative-protection'} as const;
function require(ok:unknown,message:string):asserts ok {if(!ok)throw Error('Ownership migration: '+message);}
function withoutAnchor(report:FoundryInvestigation['report']){
    const {block,...state}=report;
    return JSON.stringify(state);
}
function atMost(raw:string,limit:number){require(typeof raw==='string'&&new TextEncoder().encode(raw).length<=limit,'input exceeds budget');return JSON.parse(raw) as unknown;}

/** The evidence adapter is trusted application code, never an imported claim.
 * Recorded review integrity is not consensus authentication or owner approval.
 * Simulate only the exact known v1 transfer, from the observed current owner. */
export async function prepareOwnershipMigration(reader:EvmReadPort, release:Release, evidenceRaw:string, reviewRaw:string, recordedReader:EvidenceReader){
    const recorded=await checkFoundryEvidence(atMost(evidenceRaw,131072),release);
    const original=atMost(reviewRaw,65536);
    const rebuilt=await runReviewSession(OBJECTIVE,recordedReader,referencePlanner);
    require(JSON.stringify(original)===JSON.stringify(rebuilt),'review reconstruction mismatch');
    require(rebuilt.report.evidence.commitment===recorded.reportSha256&&rebuilt.report.proposal.selectedPaths.length===1&&rebuilt.report.proposal.selectedPaths[0]==='ownership-migration-review','review is not bound to migration evidence');
    require(recorded.report.finding==='ownership-migration-review'&&recorded.report.owner===release.executor&&recorded.report.targetState===null,'not an unmigrated target');
    // Scope intentionally limited to the pristine, reviewed MVP deployment.
    require(recorded.report.policyEpoch==='1'&&recorded.report.nextNonce==='0'&&recorded.report.parameter==='10','not the initial MVP state');
    const current=await captureFoundryState(reader,release);
    const r=current.report, old=recorded.report;
    require(BigInt(r.block.number)>=BigInt(old.block.number)&&BigInt(r.block.timestamp)>=BigInt(old.block.timestamp),'older observation');
    require(r.block.number!==old.block.number||JSON.stringify(r.block)===JSON.stringify(old.block),'review anchor changed');
    require(withoutAnchor(r)===withoutAnchor(old),'reviewed state changed; collect and review new evidence');
    const tag='0x'+BigInt(r.block.number).toString(16);
    const transaction={from:r.owner,to:r.target,data:TRANSFER_SELECTOR+r.controller.slice(2).padStart(64,'0'),value:'0x0',gas:GAS};
    const result=await reader.call(transaction,tag);
    require(result==='0x','unexpected transfer simulation return');
    const block=await reader.block(tag) as {number?:unknown;hash?:unknown;timestamp?:unknown}|null;
    require(block?.number===tag&&block.hash===r.block.hash&&block.timestamp==='0x'+BigInt(r.block.timestamp).toString(16),'simulation anchor changed');
    require(await reader.chainId()==='0x2648','simulation chain changed');
    const plan={schema:'vigiver-ownership-migration-plan-v1',network:'qorechain-diana',chainId:'9800',manifestSha256:r.manifestSha256,reviewSha256:rebuilt.reportSha256,reviewEvidenceSha256:recorded.reportSha256,currentEvidenceSha256:current.reportSha256,block:r.block,
        operation:'transferOwnership(address)',transaction,simulation:{method:'eth_call',result,trust:'rpc-observation',gasIsReadBudget:true},
        expectedPostconditions:{owner:r.controller,parameter:r.parameter,policyEpoch:r.policyEpoch,nextNonce:r.nextNonce,revoked:false,admittedKeyHash:r.admittedKeyHash,controlState:r.controlState},
        irreversibleWithinV1:true,attribution:'not-established-by-this-plan',nativeAdmissionVerified:false,executionAuthorized:false,transactionsBroadcast:0};
    return {plan,planSha256:await sha256Text(JSON.stringify(plan)),currentEvidence:current};
}
