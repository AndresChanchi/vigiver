// SPDX-License-Identifier: MIT OR Apache-2.0
// Public identity verification; no wallet, Node-specific imports or write RPCs.
export const IDENTITY=Object.freeze({
    network:'testnet',genesis:'4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796',
    registryIndex:'12802',registrySubindex:'0',tokenId:'1599',tokenAddress:'JyP9V5P222uPJ4GzcxG4u',
    module:'0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb',
    schemaSha256:'652dfa6ce2ad6541cc2fd868c24c55f9c5ac009c3970dff39375ffe30dd0aed8',
    owner:'3a9ZtfSFSGiHYBQG23ZWrNLi6kqpjcJjr49Kbj63utjthDSsLa',
    uri:'https://raw.githubusercontent.com/AndresChanchi/vigiver/b0e492976c52825ca7e60f2502416cff0c3ac08b/core/agent/concordium/agent-card.json',
    cardSha256:'ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3',
    registrationTime:'2026-12-01T18:11:13.311+00:00'
});
const check=(ok,label)=>{if(!ok)throw new Error('Identity verification failed: '+label);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
export async function sha256(bytes){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(bytes))));}
function variant(value,name,count){
    check(object(value)&&Object.keys(value).length===1&&Object.hasOwn(value,name)&&Array.isArray(value[name])&&value[name].length===count,'variant '+name);
    return value[name];
}
const some=v=>variant(v,'Some',1)[0];
const none=v=>variant(v,'None',0);
export function verifyAgentRecord(decoded){
    const r=some(decoded);
    const fields=['agent_uri','agent_wallet','external_reference','metadata_hash','on_chain_metadata','owner_account','registered_at','revocation_reason','revoked_at','status','token_id'];
    check(object(r)&&Object.keys(r).length===fields.length&&fields.every(k=>Object.hasOwn(r,k)),'record fields');
    check(r.token_id==='3f06000000000000','token');
    check(r.owner_account===IDENTITY.owner&&some(r.agent_wallet)===IDENTITY.owner,'owner/wallet');
    variant(r.status,'Active',0);none(r.external_reference);none(r.revoked_at);none(r.revocation_reason);
    check(Array.isArray(r.on_chain_metadata)&&r.on_chain_metadata.length===0,'unexpected metadata');
    check(r.registered_at===IDENTITY.registrationTime,'registration timestamp');
    check(some(r.agent_uri)===IDENTITY.uri,'URI');
    const h=some(r.metadata_hash);
    check(Array.isArray(h)&&h.length===32&&h.every(v=>typeof v==='bigint'&&v>=0n&&v<=255n),'metadata hash type');
    check(hex(h.map(Number))===IDENTITY.cardSha256,'metadata hash');
    return Object.freeze({tokenId:IDENTITY.tokenId,owner:IDENTITY.owner,uri:IDENTITY.uri,cardSha256:IDENTITY.cardSha256,status:'Active',registeredAt:r.registered_at});
}
export async function verifyCardBytes(raw){
    check(raw instanceof Uint8Array&&raw.length===3407,'card byte length');
    check(await sha256(raw)===IDENTITY.cardSha256,'card SHA-256');
    const card=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    const chain='ccd:'+IDENTITY.genesis.slice(0,32);
    check(card.name==='Vigiver'&&card.active===true&&card.registrations?.length===1&&card.registrations[0].agentId===1599&&card.registrations[0].agentRegistry===chain+':12802.0','card registration');
    const badges=card.capabilities?.extensions?.filter(e=>e.uri==='https://docs.concordium.com/a2a-extensions/concordium-badge/v1');
    check(badges?.length===1,'card badge');
    const p=badges[0].params;
    check(p.tokenAddress===chain+'/cis-2:'+IDENTITY.tokenAddress&&p.owner?.account===chain+':'+IDENTITY.owner&&p.contracts?.cis8004===chain+':12802.0','badge identity');
    return card.name;
}
export async function fetchCard(fetchImpl=fetch){
    const response=await fetchImpl(IDENTITY.uri,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),credentials:'omit'});
    check(response.ok&&response.url===IDENTITY.uri&&response.body,'card HTTP response');
    const reader=response.body.getReader();const chunks=[];let count=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;check(count<=3407,'oversized card');chunks.push(value);}}
    finally{await reader.cancel();reader.releaseLock();}
    const raw=new Uint8Array(count);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
    return raw;
}
// The caller owns the RPC transport/deadlines. SDK is injected to keep the core portable.
export async function readIdentity({client,sdk,deserialize,read=(_name,op)=>op(),fetchImpl=fetch}){
    const c=await read('getConsensusStatus',()=>client.getConsensusStatus());
    check(sdk.BlockHash.toHexString(c.genesisBlock)===IDENTITY.genesis,'genesis');
    const block=c.lastFinalizedBlock;
    const blockHash=sdk.BlockHash.toHexString(block);check(/^[0-9a-f]{64}$/.test(blockHash),'block hash');
    const address=sdk.ContractAddress.create(12802n,0n);
    const instance=await read('getInstanceInfo',()=>client.getInstanceInfo(address,block));
    check(sdk.ModuleReference.toHexString(instance.sourceModule)===IDENTITY.module,'module');
    const schema=await read('getEmbeddedSchema',()=>client.getEmbeddedSchema(instance.sourceModule,block));
    check(schema?.type==='versioned'&&schema.buffer instanceof ArrayBuffer&&schema.buffer.byteLength===11501,'schema shape');
    check(await sha256(new Uint8Array(schema.buffer))===IDENTITY.schemaSha256,'schema SHA-256');
    const method=sdk.ReceiveName.fromString('CIS-8004.agentOf');
    const result=await read('agentOf',()=>client.invokeContract({contract:address,method,parameter:sdk.Parameter.fromHexString('083f06000000000000'),energy:sdk.Energy.create(30000n)},block));
    check(result.tag==='success'&&result.returnValue!==undefined,'agentOf result');
    const raw=Uint8Array.from(sdk.ReturnValue.toBuffer(result.returnValue));
    check(raw.length===125+4+new TextEncoder().encode(IDENTITY.uri).length,'agentOf frame');
    const state=verifyAgentRecord(deserialize(raw.buffer,schema.buffer,sdk.ReceiveName.toContractName(method),sdk.ReceiveName.toEntrypointName(method)));
    const owner=sdk.AccountAddress.fromBase58(state.owner);
    check(sdk.AccountAddress.toBase58(owner)===state.owner,'account address round trip');
    const name=await verifyCardBytes(await fetchCard(fetchImpl));
    return Object.freeze({schema:'vigiver-concordium-current-identity-v1',source:'node-reported-finalized-state',network:IDENTITY.network,genesis:IDENTITY.genesis,registry:{index:'12802',subindex:'0'},module:IDENTITY.module,block:blockHash,observedAt:new Date().toISOString(),name,...state,returnValueSha256:await sha256(raw),proposalSignatureVerified:false,executionAuthorized:false});
}
