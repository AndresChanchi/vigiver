// SPDX-License-Identifier: MIT OR Apache-2.0
import {existsSync,lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {prepareOwnershipMigration} from './ownership-migration.ts';
import {recordedFoundryEvidenceReader} from '../agent/evidence-tools.ts';
import {runBoundedRpcOperation} from '../investigation/evm/bounded-rpc-operation.ts';
import {DIANA_RPC} from '../investigation/integration/diana-foundry-state.ts';
import {FOUNDRY_RELEASE} from '../investigation/integration/diana-foundry-release.ts';
function load(path:string,limit:number){const s=lstatSync(path);if(!s.isFile()||s.size<1||s.size>limit)throw Error('Expected bounded regular input file');const b=readFileSync(path);if(b.length>limit)throw Error('Input exceeds budget');return new TextDecoder('utf-8',{fatal:true}).decode(b);}
async function main(){
    const [mode,evidenceFile,reviewFile,out,...rest]=process.argv.slice(2);
    if(mode!=='--prepare'||!evidenceFile||!reviewFile||!out||rest.length||existsSync(out))throw Error('Usage: --prepare EVIDENCE REVIEW NEW_PLAN (new output only)');
    const raw=load(evidenceFile,131072), review=load(reviewFile,65536);
    // Cast is the independent ABI encoding reference, not a signing mechanism.
    const expected=execFileSync('cast',['calldata','transferOwnership(address)',FOUNDRY_RELEASE.controller],{encoding:'utf8',timeout:10000,maxBuffer:4096}).trim().toLowerCase();
    if(expected!=='0xf2fde38b'+FOUNDRY_RELEASE.controller.slice(2).padStart(64,'0'))throw Error('Cast calldata mismatch');
    const result=await runBoundedRpcOperation(DIANA_RPC,'diana-official',port=>prepareOwnershipMigration(port,FOUNDRY_RELEASE,raw,review,recordedFoundryEvidenceReader(raw)),event=>console.error(JSON.stringify(event)),{maxRequests:60,deadlineMs:120000});
    if(result.plan.transaction.data!==expected)throw Error('Simulated calldata differs from Cast');
    writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log(JSON.stringify({plan:result.plan,planSha256:result.planSha256},null,2));
    console.log('[PASS] Ownership transfer simulated only. No signing or broadcast.');
}
try{await main();}catch(e){console.error('[STOP]',e instanceof Error?e.message:'Migration preparation failed');process.exitCode=1;}
