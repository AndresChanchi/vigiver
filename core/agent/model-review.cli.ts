// SPDX-License-Identifier: MIT OR Apache-2.0
import {DEMO_IDS,runReviewSession,type DemoId} from './review-session.ts';
import {savedChatContext} from './public-review-context.ts';
import {loadSavedReview} from './saved-review-loader.ts';
import {createModelPlanner,ModelPlannerError,type ModelProvider} from './model-planner.ts';
async function main(){
    const [id,provider,model,...rest]=process.argv.slice(2);
    if(rest.length||!DEMO_IDS.includes(id as DemoId)||!['groq','ollama'].includes(provider??'')||!model)throw Error('Usage: ID groq|ollama MODEL');
    const config:ModelProvider=provider==='groq'?{kind:'groq',model,apiKey:process.env.GROQ_API_KEY??''}:{kind:'ollama',model};
    const {packet,reader}=await savedChatContext(id as DemoId,loadSavedReview);
    const planner=createModelPlanner(config,{publicContext:packet});
    const result=await runReviewSession(packet.context.review.objective,reader,planner);
    process.stdout.write(JSON.stringify({mode:'connected-model',provider:config.kind,model:config.model,...result},null,2)+'\n');
}
try{await main();}catch(e){console.error('[STOP]',e instanceof ModelPlannerError?e.message:'Model review failed; no fallback or broadcast');process.exitCode=1;}
