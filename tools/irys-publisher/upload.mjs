// SPDX-License-Identifier: MIT OR Apache-2.0
// Invoked by publisher.py; password from stdin only, not CLI arguments or environment.
import { readFileSync, writeFileSync, renameSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { Wallet } from '@ethersproject/wallet';
import { Uploader } from '@irys/upload';
import { Arbitrum } from '@irys/upload-ethereum';
const NODE='https://devnet.irys.xyz', RPC='https://sepolia-rollup.arbitrum.io/rpc';
const idPattern=/^[A-Za-z0-9_-]{43}$/;
function check(ok,label){if(!ok)throw Error(label);}
const save=(file,value,first=false)=>{if(first)writeFileSync(file,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});else{writeFileSync(file+'.tmp',JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});renameSync(file+'.tmp',file);}};
const mime={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'};
async function run(){
 const [folder,meta,user,keyfile,journal,cap]=process.argv.slice(2);
 check(folder&&meta&&/^0x[0-9a-f]{40}$/.test(user)&&keyfile&&journal&&/^\d+$/.test(cap),'arguments');
 const record=JSON.parse(readFileSync(meta,'utf8'));
 check(record.schema==='vigiver-static-build-v1'&&/^[0-9a-f]{40}$/.test(record.sourceRevision),'build record');
 const files=record.files.map(f=>{check(/^(?:index\.html|assets\/[A-Za-z0-9_.-]+\.(?:js|css|svg))$/.test(f.path),'path');const p=join(folder,f.path);check(lstatSync(p).isFile(),'file');const bytes=readFileSync(p);check(bytes.length===f.bytes&&createHash('sha256').update(bytes).digest('hex')===f.sha256,'build hash');return {...f,bytes};});
 check(files.some(f=>f.path==='index.html')&&new Set(files.map(f=>f.path)).size===files.length,'file set');
 const secret=readFileSync(0);let wallet;
 try {wallet=await Wallet.fromEncryptedJson(readFileSync(keyfile,'utf8'),secret);} finally {secret.fill(0);}
 check(wallet.address.toLowerCase()===user,'keystore address');
 const irys=await Uploader(Arbitrum).withWallet(wallet.privateKey).withRpc(RPC).bundlerUrl(NODE).timeout(60000);
 check(irys.address.toLowerCase()===user&&irys.token==='arbitrum'&&new URL(irys.url).origin===NODE,'SDK configuration');
 // Price every payload with the same tags used for signing. A reserve is held by the outer operator.
 const tagsFor=f=>[{name:'Content-Type',value:mime[f.path.split('.').pop()]},{name:'App-Name',value:'Vigiver'},{name:'Source-Revision',value:record.sourceRevision}];
 const tagsManifest=[{name:'Type',value:'manifest'},{name:'Content-Type',value:'application/x.irys-manifest+json'},{name:'App-Name',value:'Vigiver'},{name:'Source-Revision',value:record.sourceRevision}];
 const template=paths=>({manifest:'irys/paths',version:'0.1.0',paths:Object.fromEntries(paths.map(([path,id])=>[path,{id}])),index:{path:'index.html'}});
 const sample=Buffer.from(JSON.stringify(template(files.map(f=>[f.path,'A'.repeat(43)]))));
 let quote=0n;
 for(const f of files)quote+=BigInt((await irys.getPrice(f.bytes.length+2048)).toFixed(0));
 quote+=BigInt((await irys.getPrice(sample.length+2048)).toFixed(0));
 const reserve=(quote*125n+99n)/100n;
 check(reserve<=BigInt(cap)&&BigInt((await irys.getLoadedBalance()).toFixed(0))>=reserve,'SDK quote or balance');
 const state={schema:'vigiver-irys-upload-v1',state:'uploading',sourceRevision:record.sourceRevision,publisher:user,items:{},manifestId:null};save(journal,state,true);
 for(const f of files){state.pending=f.path;save(journal,state);const receipt=await irys.upload(f.bytes,{tags:tagsFor(f)});check(idPattern.test(receipt.id),'upload receipt ID');state.items[f.path]={id:receipt.id};delete state.pending;save(journal,state);console.log('[UPLOADED]',f.path,receipt.id);}
 const payload=Buffer.from(JSON.stringify(template(Object.entries(state.items).map(([path,r])=>[path,r.id]))));
 state.pending='manifest';save(journal,state);const receipt=await irys.upload(payload,{tags:tagsManifest});check(idPattern.test(receipt.id),'manifest receipt ID');state.manifestId=receipt.id;state.state='uploaded';delete state.pending;save(journal,state);console.log('[PASS] Manifest',receipt.id);
}
// Do not print exceptions from the wallet or SDK; they can include sensitive context.
run().catch(()=>{console.error('[STOP] SDK upload did not complete. Preserve the journal; do not repeat automatically.');process.exitCode=1;});
