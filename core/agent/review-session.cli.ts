// SPDX-License-Identifier: MIT OR Apache-2.0
import {existsSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {DEMO_IDS,referencePlanner,runReviewSession,type DemoId} from './review-session.ts';
import {freshEvidenceReader,savedEvidenceReader} from './evidence-tools.ts';
async function main(){
    const [mode,id,file,...rest]=process.argv.slice(2);
    if(rest.length||!DEMO_IDS.includes(id as DemoId)||!['--saved','--fresh'].includes(mode??'')||(mode==='--saved'&&(file!==undefined||id==='diana-foundry'))||(mode==='--fresh'&&(!file||id==='diana-reference')))throw Error('Usage: --saved ID | --fresh EXTERNAL_OR_FOUNDRY_ID NEW_EVIDENCE_FILE');
    if(mode==='--fresh'&&existsSync(file!))throw Error('Output already exists; preserve saved evidence');
    const load=async(target:DemoId)=>{
        const url=new URL(target==='diana-reference'?'../investigation/evidence/diana/authorization-v1-observations.json':`../investigation/evidence/arbitrum-sepolia/authority-${target}-v1.json`,import.meta.url);
        if(statSync(url).size>16*1024*1024)throw Error('Saved file exceeds budget');
        return readFileSync(url,'utf8');
    };
    const reader=mode==='--saved'?savedEvidenceReader(load):freshEvidenceReader(raw=>writeFileSync(file!,raw,{flag:'wx'}),event=>console.error(JSON.stringify(event)));
    const result=await runReviewSession({target:id,goal:'review-administrative-protection'},reader,referencePlanner);
    process.stdout.write(JSON.stringify(result,null,2)+'\n');
}
try{await main();}catch(error){console.error('[STOP]',error instanceof Error?error.message:'Review failed');process.exitCode=1;}
