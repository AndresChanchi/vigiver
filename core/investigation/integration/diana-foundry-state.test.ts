// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {captureFoundryState,decodeEligibleKey,type Release} from './diana-foundry-state.ts';
const hash=(b:Uint8Array)=>'0x'+createHash('sha256').update(b).digest('hex');
const w=(n:number)=>n.toString(16).padStart(64,'0');
const h=(n:string)=>'0x'+n.repeat(64);
const a=(n:string)=>'0x'+n.repeat(40);
const key=Buffer.alloc(2592,7), keyHash=hash(key);
const raw='0x'+[1,1,128,1,2592].map(w).join('')+key.toString('hex');
const names=['i_authority()', 'i_target()', 'i_targetCodeHash()', 's_admittedKeyHash()', 's_policyEpoch()', 's_nextNonce()', 's_revoked()', 'controlState()', 's_previouslyAdmittedKeys(bytes32)', 'targetState()', 'owner()', 'parameter()', 'pqcKeyStatus(address)'];
const release:Release={target:a('1'),controller:a('2'),authority:a('3'),executor:a('4'),targetRuntimeSha256:hash(Buffer.from('6001','hex')),controllerRuntimeSha256:hash(Buffer.from('6002','hex')),targetCodeHash:h('5'),keyHash,manifestSha256:h('6'),selectors:Object.fromEntries(names.map((n,i)=>[n,'0x'+(i+1).toString(16).padStart(8,'0')])) as Release['selectors']};
const abiAddr=(s:string)=>'0x'+s.slice(2).padStart(64,'0');
function fixture(options:{owner?:string;chain?:string;badRuntime?:boolean;changedAnchor?:boolean;key?:string;revoked?:number}={}){
    const calls:string[]=[];const block={number:'0x10',hash:h('7'),timestamp:'0x20'};
    const responses:Record<string,string>={'owner()':abiAddr(options.owner??release.executor),'parameter()':'0x'+w(10),'i_authority()':abiAddr(release.authority),'i_target()':abiAddr(release.target),'i_targetCodeHash()':release.targetCodeHash,'s_admittedKeyHash()':keyHash,'s_policyEpoch()':'0x'+w(1),'s_nextNonce()':'0x'+w(0),'s_revoked()':'0x'+w(options.revoked??0),'controlState()':h('8'),'s_previouslyAdmittedKeys(bytes32)':'0x'+w(1),'targetState()':h('9'),'pqcKeyStatus(address)':options.key??raw};
    const reader={chainId:async()=>options.chain??'0x2648',block:async(tag:string)=>tag==='latest'?block:{...block,hash:options.changedAnchor?h('a'):block.hash},code:async(addr:string,tag:string)=>{assert.equal(tag,'0x10');return options.badRuntime?'0x60':addr===release.target?'0x6001':'0x6002';},call:async(tx:{to:string;data:string;from:string;gas:string;value:string},tag:string)=>{assert.equal(tag,'0x10');assert.equal(tx.value,'0x0');assert.equal(tx.gas,'0x30d40');const name=names.find(n=>release.selectors[n as keyof Release['selectors']]===tx.data.slice(0,10))!;calls.push(name);return responses[name];}};
    return {reader,calls};
}
test('unmigrated state stays a review, not authorization',async()=>{const {reader,calls}=fixture();const r=await captureFoundryState(reader,release);assert.equal(r.report.finding,'ownership-migration-review');assert.equal(r.report.targetState,null);assert.equal(r.report.executionAuthorized,false);assert.ok(!calls.includes('targetState()'));assert.match(r.reportSha256,/^0x[0-9a-f]{64}$/);});
test('protected state reads target commitment without authorizing',async()=>{const {reader}=fixture({owner:release.controller});const r=await captureFoundryState(reader,release);assert.equal(r.report.finding,'protected-operation-review');assert.equal(r.report.targetState,h('9'));assert.equal(r.report.executionAuthorized,false);});
test('rejects wrong chain, runtime, owner, revocation and moving anchor',async()=>{for(const o of [{chain:'0x1'},{badRuntime:true},{owner:a('a')},{revoked:1},{changedAnchor:true}])await assert.rejects(captureFoundryState(fixture(o).reader,release));});
test('native key status requires canonical length, registration, algorithm and possession',async()=>{assert.equal(await decodeEligibleKey(raw,keyHash),keyHash);for(const s of [raw.slice(0,-2),raw+'00','0x'+w(0)+raw.slice(66),'0x'+w(1)+w(2)+raw.slice(130),'0x'+w(1)+w(1)+w(128)+w(0)+raw.slice(258)])await assert.rejects(decodeEligibleKey(s,keyHash));await assert.rejects(decodeEligibleKey(raw,h('b')));});
test('same anchor yields identical evidence, mutations change commitment',async()=>{const x=await captureFoundryState(fixture().reader,release);assert.deepEqual(x,await captureFoundryState(fixture().reader,release));assert.notEqual(x.reportSha256,(await captureFoundryState(fixture({owner:release.controller}).reader,release)).reportSha256);});

test('reconstructs recorded evidence and rejects altered claims',async()=>{
    const {checkFoundryEvidence}=await import('./diana-foundry-state.ts');
    const r=await captureFoundryState(fixture().reader,release);
    assert.deepEqual(await checkFoundryEvidence(r,release),r);
    const changed=structuredClone(r);changed.report.owner=release.controller;
    changed.reportSha256=hash(new TextEncoder().encode(JSON.stringify(changed.report)));
    await assert.rejects(checkFoundryEvidence(changed,release));
});

// Exercise the actual bounded HTTP transport, not merely the EvmReadPort mock.
// The only substituted boundary is the HTTP response. No network or wallet.
test('Foundry capture crosses the bounded HTTP transport and observes executor key',async()=>{
    const {runBoundedRpcOperation}=await import('../evm/bounded-rpc-operation.ts');
    const {checkFoundryEvidence,DIANA_RPC}=await import('./diana-foundry-state.ts');
    const executorKey=Buffer.alloc(2592,8);
    const executorRaw='0x'+[1,1,128,1,2592].map(w).join('')+executorKey.toString('hex');
    for(const owner of [release.executor,release.controller]){
        const {reader}=fixture({owner});
        let transported=0, nativeReads=0;
        const diagnostics:unknown[]=[];
        const fetchMock:typeof fetch=async (_url,init)=>{
            transported++;
            const {method,params}=JSON.parse(String(init?.body));
            let result:unknown;
            switch(method){
                case 'eth_chainId':result=await reader.chainId();break;
                case 'eth_getBlockByNumber':result=await reader.block(params[0]);break;
                case 'eth_getCode':result=await reader.code(params[0],params[1]);break;
                case 'eth_call':{
                    const tx=params[0];
                    assert.equal(tx.gas,'0x30d40');
                    assert.equal(params[1],'0x10');
                    result=await reader.call(tx,params[1]);
                    if(tx.data.startsWith(release.selectors['pqcKeyStatus(address)'])){
                        nativeReads++;
                        assert.equal(tx.from,release.executor);
                        assert.equal(tx.to,'0x'+'0'.repeat(36)+'0a02');
                        if(tx.data.endsWith(release.executor.slice(2)))result=executorRaw;
                    }else assert.equal(tx.from,'0x'+'0'.repeat(40));
                    break;
                }
                default:throw Error('Unexpected RPC method');
            }
            return Response.json({jsonrpc:'2.0',id:1,result});
        };
        const captured=await runBoundedRpcOperation(DIANA_RPC,'diana-official',port=>captureFoundryState(port,release),event=>diagnostics.push(event),{maxRequests:60,deadlineMs:120000,fetch:fetchMock});
        assert.equal(nativeReads,2);
        assert.equal(captured.report.admittedKeyHash,keyHash);
        assert.equal(captured.report.executorKeyHash,hash(executorKey));
        assert.equal(captured.report.executionAuthorized,false);
        assert.equal(transported,owner===release.controller?20:19);
        assert.deepEqual(await checkFoundryEvidence(captured,release),captured);
        const changed=structuredClone(captured);
        changed.report.executorKeyHash=keyHash;
        changed.reportSha256=hash(new TextEncoder().encode(JSON.stringify(changed.report)));
        await assert.rejects(checkFoundryEvidence(changed,release));
        assert.deepEqual(diagnostics.at(-1),{
            ...(diagnostics.at(-1) as object),event:'operation-summary',outcome:'passed',requests:transported,attempts:transported,retries:0,budgetFailure:null
        });
    }
});
