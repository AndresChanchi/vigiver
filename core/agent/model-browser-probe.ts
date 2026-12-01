// SPDX-License-Identifier: MIT OR Apache-2.0
// Synthetic transport acceptance test only. No wallet discovery or access.
import {createModelPlanner,ModelPlannerError,type ModelProvider} from './model-planner.ts';
import type {SessionView} from './review-session.ts';
const form=document.querySelector<HTMLFormElement>('#probe')!;
const key=document.querySelector<HTMLInputElement>('#key')!;
const model=document.querySelector<HTMLInputElement>('#model')!;
const provider=document.querySelector<HTMLSelectElement>('#provider')!;
const result=document.querySelector<HTMLPreElement>('#result')!;
const button=document.querySelector<HTMLButtonElement>('#run')!;
const cancel=document.querySelector<HTMLButtonElement>('#cancel')!;
let active:AbortController|undefined;
provider.onchange=()=>{key.value='';key.disabled=provider.value==='ollama';model.value=provider.value==='ollama'?'qwen3:4b':'openai/gpt-oss-20b';};
cancel.onclick=()=>active?.abort();
form.onsubmit=async event=>{
    event.preventDefault();if(active)return;
    const controller=new AbortController();active=controller;button.disabled=true;cancel.disabled=false;
    const config:ModelProvider=provider.value==='groq'?{kind:'groq',model:model.value,apiKey:key.value}:{kind:'ollama',model:model.value};
    key.value='';
    result.textContent='Testing one synthetic model request…';
    try{
        const view:SessionView={objective:{target:'usdc',goal:'review-administrative-protection'},evidence:{target:'usdc',commitment:'0x'+'11'.repeat(32),scope:'external-read-only',sourceMode:'saved',paths:['role-transfer-review','replacement-or-migration-review']},selected:[],allowedTools:['role-transfer-review','replacement-or-migration-review'],remainingSteps:3};
        const selection=await createModelPlanner(config)(view,controller.signal);
        result.textContent=JSON.stringify({result:'PASS',provider:config.kind,model:config.model,selection,synthetic:true,signed:false,broadcast:false},null,2);
    }catch(e){result.textContent=JSON.stringify({result:'FAIL',error:e instanceof ModelPlannerError?e.message:'Probe failed',signed:false,broadcast:false},null,2);}
    finally{active=undefined;button.disabled=false;cancel.disabled=true;}
};
