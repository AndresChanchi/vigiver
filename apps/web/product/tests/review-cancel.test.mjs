// SPDX-License-Identifier: MIT OR Apache-2.0
import {test,expect} from 'bun:test';
import {reviewExternal} from '../src/review.ts';
import {freshEvidenceReader} from '../../../../core/agent/evidence-tools.ts';

test('pre-cancelled review stops before evidence or model access',async()=>{
 const controller=new AbortController();controller.abort();
 await expect(reviewExternal('usdc','saved',null,controller.signal)).rejects.toThrow();
});
test('cancelling a fresh read aborts active transport and retains no report',async()=>{
 const original=globalThis.fetch,controller=new AbortController();let retained=0,calls=0,notify;
 const started=new Promise(resolve=>{notify=resolve;});
 try{
  globalThis.fetch=async (_url,init)=>{calls++;const signal=init.signal;notify();return new Promise((_,reject)=>{if(signal.aborted)reject(signal.reason);else signal.addEventListener('abort',()=>reject(signal.reason),{once:true});});};
  const running=freshEvidenceReader(()=>{retained++;},()=>{},controller.signal)('usdc');
  const result=running.then(()=>false,()=>true);
  await started;controller.abort();
  expect(await result).toBe(true);expect(calls).toBe(1);expect(retained).toBe(0);
 }finally{controller.abort();globalThis.fetch=original;}
});
