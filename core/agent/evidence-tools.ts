// SPDX-License-Identifier: MIT OR Apache-2.0
import {checkSavedAuthorityReport,serializeAuthorityReport,captureAuthorityReport} from '../investigation/integration/authority-report.ts';
import {assessDianaHistory} from '../investigation/integration/diana-assessment.ts';
import {ARBITRUM_SEPOLIA_CHAIN_ID,ARBITRUM_SEPOLIA_SOURCE,DEMO_TARGETS} from '../investigation/integration/arbitrum-sepolia.ts';
import {SNAPSHOT_PROVIDERS} from '../investigation/integration/arbitrum-control-snapshot.ts';
import {runBoundedRpcOperation} from '../investigation/evm/bounded-rpc-operation.ts';
import {sha256Text,type DemoId,type Evidence,type EvidenceReader} from './review-session.ts';
const checkpoint = Object.freeze({
    usdc:'0x6a94118985afa96d368a06edb3de06da4f76197728244b030be670578a7e0ec0',
    weth:'0x2a97bd8a7cceb6fb54d7407b4afc4152a8a53c59fa99448c646a72b48a9465ae',
    'uniswap-v3-factory':'0x7bc346a9953055a0c588597f110a57b4021397eeb527fcae8de026901cca9e30',
});
export type SavedLoader = (id: DemoId) => Promise<string>;
function request(id: DemoId){
    const demo=DEMO_TARGETS.find(x=>x.id===id);
    if(!demo)throw Error('Unknown external target');
    return {chainId:ARBITRUM_SEPOLIA_CHAIN_ID,sourceId:ARBITRUM_SEPOLIA_SOURCE,address:demo.address,provider:'official'};
}
/** Only the exact published checkpoint reports are accepted as saved demo evidence. */
export function savedEvidenceReader(load:SavedLoader):EvidenceReader {
    return async (target):Promise<Evidence>=>{
        const raw=await load(target);
        if(typeof raw!=='string'||new TextEncoder().encode(raw).length>16*1024*1024)throw Error('Saved evidence exceeds budget');
        const parsed:unknown=JSON.parse(raw);
        if(target==='diana-reference'){
            const result=await assessDianaHistory(parsed);
            return {target,commitment:await sha256Text(JSON.stringify(result)),scope:'historical-reference',sourceMode:'saved',paths:['reference-history-review']};
        }
        const checked=await checkSavedAuthorityReport(parsed,request(target));
        if(checked.reportSha256!==checkpoint[target]||serializeAuthorityReport(checked)!==raw)throw Error('Published checkpoint commitment mismatch');
        return {target,commitment:checked.reportSha256,scope:'external-read-only',sourceMode:'saved',paths:checked.report.review.proposal.paths};
    };
}
/** Explicit fresh external capture. The caller retains the full report; no silent fallback. */
export function freshEvidenceReader(retain:(report:string)=>void,emit:(event:unknown)=>void):EvidenceReader {
    return async (target):Promise<Evidence>=>{
        const req=request(target);
        const result=await runBoundedRpcOperation(SNAPSHOT_PROVIDERS.official,'official',reader=>captureAuthorityReport(reader,req),emit);
        const raw=serializeAuthorityReport(result);
        if(new TextEncoder().encode(raw).length>16*1024*1024)throw Error('Fresh evidence exceeds budget');
        retain(raw);
        return {target,commitment:result.reportSha256,scope:'external-read-only',sourceMode:'fresh',paths:result.report.review.proposal.paths};
    };
}
