// SPDX-License-Identifier: MIT OR Apache-2.0
// CLI-only filesystem boundary; browser clients inject their own saved loader.
import {readFileSync,statSync} from 'node:fs';
import {isSavedDemoId,type DemoId} from './review-session.ts';
export async function loadSavedReview(target:DemoId):Promise<string>{
    if(!isSavedDemoId(target))throw Error('Unsupported saved target');
    const url=new URL(target==='diana-reference'?'../investigation/evidence/diana/authorization-v1-observations.json':`../investigation/evidence/arbitrum-sepolia/authority-${target}-v1.json`,import.meta.url);
    if(statSync(url).size>16*1024*1024)throw Error('Saved evidence exceeds budget');
    return readFileSync(url,'utf8');
}
