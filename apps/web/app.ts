// SPDX-License-Identifier: MIT OR Apache-2.0
import {DEMO_IDS,referencePlanner,runReviewSession,type DemoId} from '../../core/agent/review-session.ts';
import {freshEvidenceReader,savedEvidenceReader} from '../../core/agent/evidence-tools.ts';
function get<T extends HTMLElement>(id:string):T {const value=document.getElementById(id);if(!value)throw Error('Missing UI element');return value as T;}
const form=get<HTMLFormElement>('review'), target=get<HTMLSelectElement>('target'), mode=get<HTMLSelectElement>('mode'), start=get<HTMLButtonElement>('start'), status=get('status'), result=get('result'), exportButton=get<HTMLButtonElement>('export');
let exported:string|null=null;
const labels:Record<string,string>={
 'role-transfer-review':'Review how administrative roles can be transferred.',
 'upgrade-authority-review':'Review who can change the implementation and how.',
 'replacement-or-migration-review':'Review a safe replacement or migration path.',
 'reference-history-review':'Review the historical protected reference and its limits.',
 'verify-runtime-and-permission-semantics':'Verify the deployed code and effective permissions.',
 'establish-authorities-and-bypasses':'Identify all authorities and alternative privileged paths.',
 'verify-chain-local-pqc-enforcement':'Establish whether protection can be enforced on this network.',
 'evaluate-safe-migration':'Evaluate a safe migration of control and state.',
 'simulate-and-obtain-user-authorization':'Simulate the exact operation and obtain explicit approval.',
 'verify-postconditions':'Verify the resulting state after an authorized operation.',
 'refresh-current-state':'Refresh current network state.',
 'verify-current-authority-and-key':'Verify the current authority and registered key.',
 'select-disposable-controlled-target':'Use a controlled target for a new demonstration.',
 'review-exact-operation':'Review the exact operation and expected effects.'};
function list(id:string,values:readonly string[]){const parent=get(id);parent.replaceChildren(...values.map(value=>{const li=document.createElement('li');li.textContent=labels[value]??value;return li;}));}
async function readSaved(id:DemoId):Promise<string>{
 const name=id==='diana-reference'?'diana-reference.json':`authority-${id}-v1.json`;
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch(new URL(`evidence/${name}`,location.href),{signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if(!response.ok||!response.body)throw Error('Saved evidence unavailable');
  const reader=response.body.getReader();const limit=16*1024*1024;let size=0;const chunks:Uint8Array[]=[];
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('Evidence size limit');chunks.push(value);}}finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 }finally{clearTimeout(timer);}
}
function syncMode(){const fresh=mode.querySelector<HTMLOptionElement>('option[value="fresh"]')!;fresh.disabled=target.value==='diana-reference';if(fresh.disabled)mode.value='saved';}
target.addEventListener('change',syncMode);syncMode();
form.addEventListener('submit',async event=>{
 event.preventDefault();if(start.disabled)return;start.disabled=true;target.disabled=true;mode.disabled=true;result.hidden=true;exported=null;
 try{
  const id=target.value as DemoId;if(!DEMO_IDS.includes(id))throw Error('Unknown target');const fresh=mode.value==='fresh';if(fresh&&id==='diana-reference')throw Error('Fresh reference inspection is not available here');
  status.textContent=fresh?'Collecting and repeating a new RPC observation…':'Checking published evidence commitments…';
  let raw:string|null=null;
  const reader=fresh?freshEvidenceReader(value=>{raw=value;},()=>{}):savedEvidenceReader(async selected=>{raw=await readSaved(selected);return raw;});
  const review=await runReviewSession({target:id,goal:'review-administrative-protection'},reader,referencePlanner);
  if(raw===null)throw Error('Missing retained evidence');
  exported=JSON.stringify({review,evidence:JSON.parse(raw)},null,2)+'\n';
  get('scope').textContent=fresh?'Fresh read-only RPC observation':'Saved historical evidence';
  get('finding').textContent=id==='diana-reference'?'Historical reference evidence is consistent. A new operation requires fresh checks and explicit authorization.':'Control signals were observed. Effective permissions and post-quantum protection remain unverified; no safe intervention is established.';
  list('paths',review.report.proposal.selectedPaths);list('checks',review.report.proposal.requiredChecks);
  get('technical').textContent=JSON.stringify(review,null,2);result.hidden=false;status.textContent='Review complete. No execution authorized.';
 }catch{status.textContent='Review could not be completed. No security conclusion or execution authorization was produced. For fresh RPC errors, try the separately labelled published-evidence mode or inspect the CLI diagnostics.';}finally{start.disabled=false;target.disabled=false;mode.disabled=false;syncMode();}
});
exportButton.addEventListener('click',()=>{if(exported===null)return;const url=URL.createObjectURL(new Blob([exported],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='vigiver-review.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
