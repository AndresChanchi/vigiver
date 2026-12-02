// SPDX-License-Identifier: MIT OR Apache-2.0
// Local operator only. No transaction construction or broadcast.
import * as CCD from '@concordium/web-sdk';
import {deserializeReceiveReturnValue} from '@concordium/web-sdk/schema';
import {ConcordiumGRPCNodeClient,credentials} from '@concordium/web-sdk/nodejs';
import {isIP} from 'node:net';
import {readFileSync,lstatSync,writeFileSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {readIdentity,IDENTITY} from '../../core/agent/concordium/identity.mjs';
import {prepareReviewEndorsement,createSignedEndorsement,verifySignedEndorsement} from '../../core/agent/concordium/endorsement.mjs';
import {prepareOwnerEndorsement} from '../../core/agent/owner-endorsement.ts';
import {endorsementEvidenceReader} from '../../core/agent/evidence-tools.ts';
import {loadSavedReview} from '../../core/agent/saved-review-loader.ts';
import {readPolicy} from './read-policy.mjs';
const check=(ok,label)=>{if(!ok)throw Error(label);};
const hostname='grpc.testnet.concordium.com';
const ip=process.env.VIGIVER_CONCORDIUM_RPC_IP;
check(process.release.name==='node'&&!process.versions.bun&&process.version==='v26.14.0','Expected native Node.js 26.14.0');
check(ip===undefined||isIP(ip)===4,'Invalid explicit IPv4');
const options={'grpc.enable_retries':0,'grpc.service_config_disable_resolution':1};
if(ip){options['grpc.ssl_target_name_override']=hostname;options['grpc.default_authority']=hostname;}
const client=new ConcordiumGRPCNodeClient(ip??hostname,20000,credentials.createSsl(),{timeout:15000,clientOptions:options});
const readCurrent=()=>readIdentity({client,sdk:CCD,deserialize:deserializeReceiveReturnValue,read:readPolicy()});
const deps=reader=>({readCurrent,client,sdk:CCD,read:readPolicy(),reader,prepare:prepareOwnerEndorsement});
function loadRaw(file){
    const s=lstatSync(file);
    check(s.isFile()&&s.size>0&&s.size<=128*1024,'Expected bounded regular JSON file');
    const bytes=readFileSync(file);
    check(bytes.length>0&&bytes.length<=128*1024,'JSON file exceeds budget');
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
function load(file){return JSON.parse(loadRaw(file));}
function checkSource(review,foundryRaw){
    const target=review?.report?.objective?.target;
    check((target==='diana-foundry')===(foundryRaw!==undefined),'Foundry evidence must be explicitly supplied for Foundry reviews only');
}
function unlock(){
    const path=join(homedir(),'.local/share/vigiver/keystore/concordium-testnet-owner.gpg');
    const s=lstatSync(path);check(s.isFile()&&(s.mode&0o077)===0,'Missing or insecure keystore');
    const p=spawnSync('gpg',['--no-symkey-cache','--decrypt',path],{stdio:['ignore','pipe','inherit'],maxBuffer:128*1024});
    check(p.status===0&&p.stdout?.length>0,'Keystore unlock failed');
    let raw;try{raw=p.stdout.toString('utf8').trim();}finally{p.stdout.fill(0);}
    if(/^[0-9a-fA-F]{64}$/.test(raw))return CCD.buildAccountSigner(raw);
    const wallet=CCD.parseWallet(raw);check(wallet.value.address===IDENTITY.owner,'Wrong wallet owner');return CCD.buildAccountSigner(wallet);
}
async function main(){
    const args=process.argv.slice(2);
    let evidenceFile;
    if(args[0]==='--foundry-evidence'){
        args.shift();evidenceFile=args.shift();
        check(evidenceFile&&!evidenceFile.startsWith('--'),'Expected Foundry evidence path');
    }
    const [mode,file,origin,out,...extra]=args;
    check(extra.length===0&&file&&((mode==='--verify'&&origin===undefined&&out===undefined)||(mode==='--sign'&&origin&&out)),'Usage: [--foundry-evidence EVIDENCE_JSON] --verify BUNDLE | --sign REVIEW_JSON ORIGIN NEW_BUNDLE');
    const foundryRaw=evidenceFile===undefined?undefined:loadRaw(evidenceFile);
    const reader=endorsementEvidenceReader(loadSavedReview,foundryRaw);
    if(mode==='--verify'){
        const bundle=load(file);
        checkSource(bundle?.review,foundryRaw);
        const verified=await verifySignedEndorsement(bundle,deps(reader));
        console.log(JSON.stringify(verified,null,2));console.log('[PASS] Current owner endorsement verified; no transaction or key access.');return;
    }
    check(process.stdin.isTTY&&process.stdout.isTTY,'Interactive terminal required');
    check(!existsSync(out),'Output exists; preserve original evidence');
    const input=load(file);
    // The two-field review envelope is the only signed review data. CLI model
    // metadata is not evidence of provenance; origin is explicitly declared.
    const review={report:input.report,reportSha256:input.reportSha256};
    checkSource(review,foundryRaw);
    const identity=await readCurrent();
    const prepared=await prepareReviewEndorsement({review,origin,identity,reader,prepare:prepareOwnerEndorsement});
    console.log(JSON.stringify(prepared.review,null,2));console.log('Exact message:',prepared.message);console.log('Message SHA-256:',prepared.messageSha256);
    const rl=createInterface({input:process.stdin,output:process.stdout});
    let answer;try{answer=await rl.question('Type ENDORSE 1599 to sign this public review (no transaction): ');}finally{rl.close();}
    check(answer==='ENDORSE 1599','Cancelled');
    const signer=unlock();
    const signature=await CCD.signMessage(CCD.AccountAddress.fromBase58(identity.owner),prepared.message,signer);
    const bundle=createSignedEndorsement(prepared,signature);
    const verified=await verifySignedEndorsement(bundle,deps(reader));
    writeFileSync(out,JSON.stringify(bundle,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log(JSON.stringify(verified,null,2));console.log('[PASS] Public review endorsed and verified; one message signature, zero transactions.');
}
try{await main();}catch(e){console.error('[STOP]',e?.code??'LOCAL',e?.message);process.exitCode=1;}
