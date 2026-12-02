// SPDX-License-Identifier: MIT OR Apache-2.0
// Invoked by publisher.py; password from stdin only, not CLI arguments or environment.
import { readFileSync, writeFileSync, renameSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { openWallet, createUploader } from './signer.mjs';
import { matchesItemId } from './item-id.mjs';
let phase='runtime';
class CheckError extends Error {}
function check(ok,label){if(!ok)throw new CheckError(label);}
const save=(file,value,first=false)=>{if(first)writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});else{writeFileSync(file+'.tmp',JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});renameSync(file+'.tmp',file);}};
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'};
async function run(){
 check(!process.versions.bun&&process.release.name==='node'&&process.versions.node==='26.14.0','Native Node.js 26.14.0 required; use mise');
 phase='validation';
 const [folder,meta,user,keyfile,journal,cap]=process.argv.slice(2);
 check(folder&&meta&&/^0x[0-9a-f]{40}$/.test(user)&&keyfile&&journal&&/^\d+$/.test(cap),'arguments');
 const record=JSON.parse(readFileSync(meta,'utf8'));
 check(record.schema==='vigiver-static-build-v1'&&/^[0-9a-f]{40}$/.test(record.sourceRevision),'build record');
 const files=record.files.map(f=>{check(/^(?:index\.html|assets\/[A-Za-z0-9_.-]+\.(?:js|css|svg))$/.test(f.path),'path');const p=join(folder,f.path);check(lstatSync(p).isFile(),'file');const bytes=readFileSync(p);check(bytes.length===f.bytes&&createHash('sha256').update(bytes).digest('hex')===f.sha256,'build hash');return {...f,bytes};});
 check(files.some(f=>f.path==='index.html')&&new Set(files.map(f=>f.path)).size===files.length,'file set');
 const secret=readFileSync(0);let wallet;
 phase='keystore';
 try {wallet=await openWallet(readFileSync(keyfile,'utf8'),secret);} finally {secret.fill(0);}
 check(wallet.address.toLowerCase()===user,'keystore address');
 phase='SDK setup';
 const irys=await createUploader(wallet);
 phase='SDK quote and credit';
 // Price every payload with the same tags used for signing. A reserve is held by the outer operator.
 const tagsFor=f=>[{name:'Content-Type',value:mime[f.path.split('.').pop()]},{name:'App-Name',value:'Vigiver'},{name:'Source-Revision',value:record.sourceRevision}];
 const tagsManifest=[{name:'Type',value:'manifest'},{name:'Content-Type',value:'application/x.irys-manifest+json'},{name:'App-Name',value:'Vigiver'},{name:'Source-Revision',value:record.sourceRevision}];
 const template=paths=>({manifest:'irys/paths',version:'0.1.0',paths:Object.fromEntries(paths.map(([path,id])=>[path,{id}])),index:{path:'index.html'}});
 const sample=Buffer.from(JSON.stringify(template(files.map(f=>[f.path,'A'.repeat(44)]))));
 let quote=0n;
 for(const f of files)quote+=BigInt((await irys.getPrice(f.bytes.length+2048)).toFixed(0));
 quote+=BigInt((await irys.getPrice(sample.length+2048)).toFixed(0));
 const reserve=(quote*125n+99n)/100n;
 check(reserve<=BigInt(cap)&&BigInt((await irys.getLoadedBalance()).toFixed(0))>=quote,'SDK quote or balance');
 const state={schema:'vigiver-irys-upload-v1',state:'uploading',sourceRevision:record.sourceRevision,publisher:user,items:{},manifestId:null};
 phase='local signing';
 const prepared=[];
 for(const f of files){
    phase='construct '+f.path;
    const tx=irys.createTransaction(f.bytes,{tags:tagsFor(f)});
    phase='sign '+f.path;
    await tx.sign();
    phase='validate ID '+f.path;
    check(matchesItemId(tx.id,tx.rawSignature),'data item ID mismatch');
    phase='verify signature '+f.path;
    check(await tx.isValid(),'local data item verification');
    prepared.push({path:f.path,tx});
 }
 const payload=Buffer.from(JSON.stringify(template(prepared.map(({path,tx})=>[path,tx.id]))));
 phase='construct manifest';
 const manifestTx=irys.createTransaction(payload,{tags:tagsManifest});
 phase='sign manifest';
 await manifestTx.sign();
 phase='validate manifest ID';
 check(matchesItemId(manifestTx.id,manifestTx.rawSignature),'manifest ID mismatch');
 phase='verify manifest signature';
 check(await manifestTx.isValid(),'local manifest verification');
 // Quote the actual signed data-item sizes before creating the journal or transmitting.
 phase='signed item quote';
 let signedQuote=0n;
 for(const {tx} of [...prepared,{tx:manifestTx}]) signedQuote+=BigInt((await irys.getPrice(tx.size)).toFixed(0));
 check(signedQuote<=BigInt(cap)&&signedQuote<=BigInt((await irys.getLoadedBalance()).toFixed(0)),'signed item price or balance');
 console.log('[PASS] Locally verified',prepared.length+1,'signed data items; estimated charge wei:',signedQuote.toString());
 phase='journal creation';save(journal,state,true);
 for(const {path,tx} of prepared){
    phase='upload '+path;state.pending=path;state.pendingId=tx.id;save(journal,state);
    const receipt=await tx.upload();check(receipt.id===tx.id,'upload receipt ID mismatch');
    state.items[path]={id:tx.id};delete state.pending;delete state.pendingId;save(journal,state);console.log('[UPLOADED]',path,tx.id);
 }
 phase='upload manifest';state.pending='manifest';state.pendingId=manifestTx.id;save(journal,state);
 const receipt=await manifestTx.upload();check(receipt.id===manifestTx.id,'manifest receipt ID mismatch');
 state.manifestId=manifestTx.id;state.state='uploaded';delete state.pending;delete state.pendingId;save(journal,state);console.log('[PASS] Manifest',manifestTx.id);
}
// Do not print exceptions from the wallet or SDK; they can include sensitive context.
run().catch(e=>{const status=e?.response?.status;console.error('[STOP] SDK phase:',phase,Number.isInteger(status)?`HTTP ${status}`:'',e instanceof CheckError?e.message:'');console.error('If a journal exists, preserve it; do not repeat an ambiguous upload.');process.exitCode=1;});
