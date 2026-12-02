// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EvmReadPort } from '../evm/contract-observation.ts';

export const DIANA_RPC = 'https://evm-testnet.qore.host';
const ZERO = '0x' + '0'.repeat(40);
const STATUS = '0x' + '0'.repeat(36) + '0a02';
const CHECKS = ['i_authority()', 'i_target()', 'i_targetCodeHash()', 's_admittedKeyHash()', 's_policyEpoch()', 's_nextNonce()', 's_revoked()', 'controlState()', 's_previouslyAdmittedKeys(bytes32)', 'targetState()', 'owner()', 'parameter()', 'pqcKeyStatus(address)'] as const;
export type Release = Readonly<{target:string; controller:string; authority:string; executor:string; targetRuntimeSha256:string; controllerRuntimeSha256:string; targetCodeHash:string; keyHash:string; manifestSha256:string; selectors:Readonly<Record<typeof CHECKS[number],string>>}>;
function require(ok:unknown, label:string): asserts ok {if(!ok)throw Error('Diana Foundry: '+label);}
const hashPattern=/^0x[0-9a-f]{64}$/;
const addrPattern=/^0x[0-9a-f]{40}$/;
function hex(v:unknown,bytes:number){require(typeof v==='string'&&v.length===2+2*bytes&&/^0x[0-9a-f]+$/.test(v),'invalid hex response');return v;}
function qty(v:unknown){require(typeof v==='string'&&v.length<=66&&/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(v),'invalid quantity');return BigInt(v);}
function addressWord(v:string){require(addrPattern.test(v),'invalid address');return v.slice(2).padStart(64,'0');}
function wordAddress(v:unknown){const s=hex(v,32);require(/^0x0{24}[0-9a-f]{40}$/.test(s),'noncanonical address word');return '0x'+s.slice(26);}
function header(v:unknown){require(v&&typeof v==='object'&&!Array.isArray(v),'invalid header');const b=v as Record<string,unknown>;return {number:qty(b.number).toString(),hash:hex(b.hash,32),timestamp:qty(b.timestamp).toString()};}
function bytes(data:string){return Uint8Array.from(data.slice(2).match(/../g)??[],x=>parseInt(x,16));}
async function sha(data:Uint8Array){return '0x'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(data))),x=>x.toString(16).padStart(2,'0')).join('');}
export async function decodeEligibleKey(raw:unknown,expected:string|null){
    const s=hex(raw,2752);const w=(i:number)=>BigInt('0x'+s.slice(2+64*i,2+64*(i+1)));
    require(w(0)===1n&&w(1)===1n&&w(2)===128n&&w(3)===1n&&w(4)===2592n,'ineligible ML-DSA-87 key');
    const keyHash=await sha(bytes('0x'+s.slice(322)));require(expected===null||keyHash===expected,'registered key commitment changed');return keyHash;
}
/** release is trusted build input generated from the pinned, verified manifest. RPC data is untrusted. */
export async function captureFoundryState(reader:EvmReadPort,release:Release){
    for(const v of [release.target,release.controller,release.authority,release.executor])require(addrPattern.test(v),'release address');
    for(const v of [release.targetRuntimeSha256,release.controllerRuntimeSha256,release.targetCodeHash,release.keyHash,release.manifestSha256])require(hashPattern.test(v),'release commitment');
    for(const name of CHECKS)require(/^0x[0-9a-f]{8}$/.test(release.selectors[name]),'release selector');
    require(await reader.chainId()==='0x2648','wrong chain');
    const anchor=header(await reader.block('latest'));const tag='0x'+BigInt(anchor.number).toString(16);
    const runtime:Record<string,string>={};
    for(const [role,addr,expected] of [['target',release.target,release.targetRuntimeSha256],['controller',release.controller,release.controllerRuntimeSha256]] as const){
        const code=await reader.code(addr,tag);require(typeof code==='string'&&code.length<=262146&&/^0x(?:[0-9a-f]{2})+$/.test(code),'invalid runtime');
        require(await sha(bytes(code))===expected,role+' runtime mismatch');runtime[role]=code;
    }
    const responses:Record<string,string>={};
    async function call(label:string,to:string,method:typeof CHECKS[number],args=''){
        const r=await reader.call({to,from:to===STATUS?release.executor:ZERO,data:release.selectors[method]+args,gas:'0x30d40',value:'0x0'},tag);
        require(typeof r==='string','invalid '+label);responses[label]=r;return r;
    }
    const owner=wordAddress(await call('owner',release.target,'owner()'));
    const parameter=BigInt(hex(await call('parameter',release.target,'parameter()'),32)).toString();
    const c=release.controller;
    require(wordAddress(await call('authority',c,'i_authority()'))===release.authority,'authority mismatch');
    require(wordAddress(await call('target',c,'i_target()'))===release.target,'target mismatch');
    require(hex(await call('targetCodeHash',c,'i_targetCodeHash()'),32)===release.targetCodeHash,'target code hash mismatch');
    const admitted=hex(await call('admittedKeyHash',c,'s_admittedKeyHash()'),32);require(admitted===release.keyHash,'admitted key changed');
    const policyEpoch=BigInt(hex(await call('policyEpoch',c,'s_policyEpoch()'),32)).toString();
    const nextNonce=BigInt(hex(await call('nextNonce',c,'s_nextNonce()'),32)).toString();
    require(BigInt(hex(await call('revoked',c,'s_revoked()'),32))===0n,'revoked or malformed');
    const controlState=hex(await call('controlState',c,'controlState()'),32);
    require(BigInt(hex(await call('previouslyAdmitted',c,'s_previouslyAdmittedKeys(bytes32)',admitted.slice(2)),32))===1n,'admission history mismatch');
    await decodeEligibleKey(await call('authorityKey',STATUS,'pqcKeyStatus(address)',addressWord(release.authority)),admitted);
    // Foundry requires an eligible executor key, not a historical key commitment.
    const executorKeyHash=await decodeEligibleKey(await call('executorKey',STATUS,'pqcKeyStatus(address)',addressWord(release.executor)),null);
    require(owner===release.executor||owner===c,'unexpected owner; no intervention established');
    let targetState:string|null=null;
    if(owner===c)targetState=hex(await call('targetState',c,'targetState()'),32);
    require(JSON.stringify(header(await reader.block(tag)))===JSON.stringify(anchor),'anchor changed');
    require(await reader.chainId()==='0x2648','chain changed');
    const report={schema:'vigiver-diana-foundry-investigation-v1',trust:'rpc-observation',source:'diana-official',chainId:'9800',manifestSha256:release.manifestSha256,block:anchor,
        target:release.target,controller:c,authority:release.authority,executor:release.executor,owner,parameter,policyEpoch,nextNonce,revoked:false,admittedKeyHash:admitted,executorKeyHash,controlState,targetState,
        finding:owner===c?'protected-operation-review':'ownership-migration-review',runtime,responses,executionAuthorized:false,proposalSignatureVerified:false};
    return {report,reportSha256:await sha(new TextEncoder().encode(JSON.stringify(report)))};
}
export type FoundryInvestigation = Awaited<ReturnType<typeof captureFoundryState>>;

/** Reconstruct recorded bytes; this detects inconsistent content, not forged RPC history. */
export async function checkFoundryEvidence(input:unknown,release:Release){
    require(input&&typeof input==='object'&&!Array.isArray(input),'invalid evidence envelope');
    const original=input as FoundryInvestigation;
    const r=original.report;require(r&&typeof r==='object'&&r.block&&r.runtime&&r.responses,'invalid evidence body');
    const block={number:'0x'+BigInt(r.block.number).toString(16),hash:r.block.hash,timestamp:'0x'+BigInt(r.block.timestamp).toString(16)};
    const c=release.controller,t=release.target,s=release.selectors;
    const mapping=new Map<string,string>([
        [t+s['owner()'],'owner'],[t+s['parameter()'],'parameter'],[c+s['i_authority()'],'authority'],[c+s['i_target()'],'target'],[c+s['i_targetCodeHash()'],'targetCodeHash'],
        [c+s['s_admittedKeyHash()'],'admittedKeyHash'],[c+s['s_policyEpoch()'],'policyEpoch'],[c+s['s_nextNonce()'],'nextNonce'],[c+s['s_revoked()'],'revoked'],[c+s['controlState()'],'controlState'],
        [c+s['s_previouslyAdmittedKeys(bytes32)']+release.keyHash.slice(2),'previouslyAdmitted'],[c+s['targetState()'],'targetState'],
        [STATUS+s['pqcKeyStatus(address)']+addressWord(release.authority),'authorityKey'],[STATUS+s['pqcKeyStatus(address)']+addressWord(release.executor),'executorKey']]);
    const seen=new Set<string>();
    const reader:EvmReadPort={chainId:async()=> '0x2648',block:async()=>block,code:async address=>address===t?r.runtime.target:address===c?r.runtime.controller:undefined,
        call:async tx=>{const label=mapping.get(tx.to+tx.data);require(label&&!seen.has(label)&&Object.hasOwn(r.responses,label),'missing or duplicate recorded response');seen.add(label);return r.responses[label];}};
    const rebuilt=await captureFoundryState(reader,release);
    require(JSON.stringify(rebuilt)===JSON.stringify(input),'recorded investigation mismatch');
    return rebuilt;
}
