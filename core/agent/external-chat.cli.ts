// SPDX-License-Identifier: MIT OR Apache-2.0
import {readFileSync,statSync} from 'node:fs';
import {DEMO_IDS,type DemoId} from './review-session.ts';
import {savedChatContext} from './public-review-context.ts';
import {applyAnalysisDecision,renderChatContext} from './chat-context.ts';
import {loadSavedReview} from './saved-review-loader.ts';
const usage='Usage: --context ID [en|es] | --apply ID DECISION_JSON';
async function main(){
    const [mode,id,arg,...rest]=process.argv.slice(2);
    if(rest.length||!DEMO_IDS.includes(id as DemoId)||!['--context','--apply'].includes(mode??''))throw Error(usage);
    if(mode==='--context'&&arg!==undefined&&!['en','es'].includes(arg))throw Error(usage);
    if(mode==='--apply'&&!arg)throw Error(usage);
    const {packet,reader}=await savedChatContext(id as DemoId,loadSavedReview);
    if(mode==='--context'){process.stdout.write(renderChatContext(packet,arg==='es'?'es':'en'));return;}
    if(statSync(arg!).size>4096)throw Error('Decision exceeds budget');
    const result=await applyAnalysisDecision(packet,readFileSync(arg!,'utf8'),reader);
    process.stdout.write(JSON.stringify({mode:'external-chat-selection',contextSha256:packet.contextSha256,...result},null,2)+'\n');
}
try{await main();}catch(e){console.error('[STOP]',e instanceof Error?e.message:'Review failed');process.exitCode=1;}
