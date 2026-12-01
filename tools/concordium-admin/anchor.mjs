// SPDX-License-Identifier: MIT OR Apache-2.0
// Administrator only. Never import this module into the web application.
import * as CCD from '@concordium/web-sdk';
import { isIP } from 'node:net';
import { verifyAgentView, validateSchema, validateFrame, verifyObservedFixture } from './agent-view.mjs';
import { deserializeReceiveReturnValue } from '@concordium/web-sdk/schema';
import { readPolicy } from './read-policy.mjs';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';

const OWNER='3a9ZtfSFSGiHYBQG23ZWrNLi6kqpjcJjr49Kbj63utjthDSsLa';
const GENESIS='4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';
const MODULE='0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb';
const URI='https://raw.githubusercontent.com/AndresChanchi/vigiver/b0e492976c52825ca7e60f2502416cff0c3ac08b/core/agent/concordium/agent-card.json';
const HASH='ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3';
const INITIAL='b19b4bcb0de1f77653335f5b6668d110785ebb95bb9d74187e1e0a0d9bde9616';
const METHOD='CIS-8004.setAgentURI';
const EN=30000n;
const require=(condition,message)=>{if(!condition)throw new Error(message);};
const stringify=(v)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x,2);
const uri=Buffer.from(URI,'utf8');
const length=Buffer.alloc(4);length.writeUInt32LE(uri.length);
const token=Buffer.alloc(9);token[0]=8;token.writeBigUInt64LE(1599n,1);
const parameterHex=Buffer.concat([token,Buffer.from([1]),length,uri,Buffer.from([1]),Buffer.from(HASH,'hex')]).toString('hex');
const HOSTNAME = 'grpc.testnet.concordium.com';
const PORT = 20000;
const explicitAddress = process.env.VIGIVER_CONCORDIUM_RPC_IP;

require(
    process.release.name === 'node' &&
    !process.versions.bun &&
    process.version === 'v26.14.0',
    'Expected Node.js 26.14.0'
);

require(
    explicitAddress === undefined ||
    (
        ['check','anchor','status','verify-direct'].includes(process.argv[2]) &&
        isIP(explicitAddress) === 4
    ),
    'Explicit IPv4 requires a supported operation'
);

const clientOptions = {
    'grpc.enable_retries': 0,
    'grpc.service_config_disable_resolution': 1
};

if (explicitAddress !== undefined) {
    clientOptions['grpc.ssl_target_name_override'] = HOSTNAME;
    clientOptions['grpc.default_authority'] = HOSTNAME;
}

const client = new ConcordiumGRPCNodeClient(
    explicitAddress ?? HOSTNAME,
    PORT,
    credentials.createSsl(),
    {
        timeout: 15000,
        clientOptions
    }
);

console.error(JSON.stringify({
    event: 'transport-configured',
    hostname: HOSTNAME,
    port: PORT,
    transport: 'grpc-tls',
    resolution: explicitAddress === undefined
        ? 'system-dns'
        : 'explicit-ipv4',
    address: explicitAddress ?? HOSTNAME,
    timeoutMs: 15000,
    automaticTransportRetries: false,
    boundedReadRetries: 2
}));
const sender=CCD.AccountAddress.fromBase58(OWNER);
const address=CCD.ContractAddress.create(12802n,0n);
const method=CCD.ReceiveName.fromString(METHOD);
const parameter=CCD.Parameter.fromHexString(parameterHex);
const energy=CCD.Energy.create(EN);
const zero=CCD.CcdAmount.zero();
let stage='input';
async function anchorOfNode(read){
    const c=await read('getConsensusStatus',()=>client.getConsensusStatus());
    require(CCD.BlockHash.toHexString(c.genesisBlock)===GENESIS,'Unexpected genesis');
    return c.lastFinalizedBlock;
}
async function observeAgent(read, block, anchored){
    stage='registry module';
    const i=await read('getInstanceInfo',()=>client.getInstanceInfo(address,block));
    require(CCD.ModuleReference.toHexString(i.sourceModule)===MODULE,'Unexpected registry module');
    stage='embedded registry schema';
    const schema=await read('getEmbeddedSchema',()=>client.getEmbeddedSchema(i.sourceModule,block));
    const schemaBytes=validateSchema(schema);
    const agentOf=CCD.ReceiveName.fromString('CIS-8004.agentOf');
    const decode=raw=>deserializeReceiveReturnValue(Uint8Array.from(raw).buffer,schemaBytes,
        CCD.ReceiveName.toContractName(agentOf),CCD.ReceiveName.toEntrypointName(agentOf));
    stage='observed AgentView regression';
    verifyObservedFixture(decode,{owner:OWNER,hash:INITIAL});
    console.error(JSON.stringify({event:'agent-view-regression',result:'success',source:'recorded-125-byte-fixture'}));
    stage='direct agentOf';
    const result=await read('agentOf',()=>client.invokeContract({contract:address,
        method:agentOf,
        parameter:CCD.Parameter.fromHexString(token.toString('hex')),
        energy},block));
    require(result.tag==='success' && result.returnValue!==undefined,'Unexpected agentOf result');
    const raw=CCD.ReturnValue.toBuffer(result.returnValue);
    const expected={owner:OWNER,uri:anchored?URI:null,hash:anchored?HASH:INITIAL};
    const state=verifyAgentView(decode(validateFrame(raw,expected.uri)),expected);
    console.log(stringify({stage:'direct-agent-view',block:CCD.BlockHash.toHexString(block),
        module:MODULE,owner:OWNER,...state,returnValueHex:Buffer.from(raw).toString('hex')}));
}
async function preflight(){
    const read=readPolicy();
    stage='testnet genesis';
    const block=await anchorOfNode(read);
    await observeAgent(read,block,false);
    stage='simulation';
    const sim=await read('setAgentURI-simulation',()=>client.invokeContract({contract:address,method,parameter,invoker:sender,amount:zero,energy},block));
    require(sim.tag==='success','setAgentURI simulation did not succeed');
    stage='nonce and account';
    const next=await read('getNextAccountNonce',()=>client.getNextAccountNonce(sender));
    require(next.allFinal===true,'Pending account transactions; reconcile before proceeding');
    const info=await read('getAccountInfo',()=>client.getAccountInfo(sender,block));
    require(CCD.AccountAddress.toBase58(info.accountAddress)===OWNER,'Unexpected account address');
    require(CCD.SequenceNumber.toSerializable(info.accountNonce)===CCD.SequenceNumber.toSerializable(next.nonce),'Unexpected finalized account nonce');
    console.log(stringify({stage:'preflight',network:'testnet',block:CCD.BlockHash.toHexString(block),module:MODULE,owner:OWNER,tokenId:'1599',method:METHOD,amountCCD:0,energyLimit:EN,simulation:sim.tag,nonce:next.nonce,uri:URI,cardSha256:HASH,parameterHex}));
    return {next,info};
}
function unlock(path){
    stage='decrypt keystore';
    const s=statSync(path);require(s.isFile() && (s.mode&0o077)===0,'Keystore must be a private regular file');
    const p=spawnSync('gpg',['--no-symkey-cache','--decrypt',path],{stdio:['ignore','pipe','inherit'],maxBuffer:128*1024});
    require(p.status===0 && p.stdout.length>0,'Keystore unlock failed');
    let raw;try{raw=p.stdout.toString('utf8').trim();}finally{p.stdout.fill(0);}
    stage='parse signer';
    if(/^[0-9a-fA-F]{64}$/.test(raw))return CCD.buildAccountSigner(raw);
    const wallet=CCD.parseWallet(raw);
    require(wallet.value.address===OWNER,'Wallet export is not the registered owner');
    return CCD.buildAccountSigner(wallet);
}
async function main(){
    const [mode,keystore,journal]=process.argv.slice(2);
    require(['check','anchor','status','verify-direct'].includes(mode),'Unsupported operation');
    if(mode==='verify-direct'){
        const read=readPolicy();stage='testnet genesis';
        const block=await anchorOfNode(read);await observeAgent(read,block,true);
        console.log('[PASS] Direct finalized registry state matches expected anchor.');return;
    }
    if(mode==='status'){
        stage='read transaction journal';const j=JSON.parse(readFileSync(journal,'utf8'));
        require(j.owner===OWNER && j.cardSha256===HASH && /^[0-9a-f]{64}$/.test(j.transactionHash),'Unexpected journal');
        const read=readPolicy();await anchorOfNode(read);stage='query transaction status';
        const status=await read('getBlockItemStatus',()=>client.getBlockItemStatus(CCD.TransactionHash.fromHexString(j.transactionHash)));
        console.log(stringify({transactionHash:j.transactionHash,status}));return;
    }
    const plan=JSON.parse(readFileSync(0,'utf8'));
    require(plan.owner===OWNER&&plan.agentUri===URI&&plan.cardSha256===HASH&&plan.parameterHex===parameterHex,'Unexpected reviewed payload');
    if(mode==='anchor')require(!existsSync(journal),'Transaction journal exists; use status and reconcile, never automatically repeat');
    const {next,info}=await preflight();
    if(mode==='check'){console.log('[PASS] Direct node preflight; no key accessed, no transaction submitted.');return;}
    const signer=unlock(keystore);
    stage='verify signer against finalized account credentials';
    const challenge='vigiver-admin-local-key-check-v1:'+randomBytes(32).toString('hex');
    const proof=await CCD.signMessage(sender,challenge,signer);
    require(await CCD.verifyMessageSignature(challenge,proof,info)===true,'Keystore cannot satisfy registered owner account credentials');
    // Refresh the network, simulation, account credentials and nonce after unlocking.
    const fresh=await preflight();
    require(await CCD.verifyMessageSignature(challenge,proof,fresh.info)===true,'Account credentials changed');
    stage='build and sign exact approved transaction';
    const tx={header:{sender,nonce:fresh.next.nonce,expiry:CCD.TransactionExpiry.futureMinutes(5)},type:CCD.AccountTransactionType.Update,payload:{address,receiveName:method,amount:zero,message:parameter,maxContractExecutionEnergy:energy}};
    const signature=await CCD.signTransaction(tx,signer);
    const transactionHash=CCD.getAccountTransactionHash(tx,signature);
    require(/^[0-9a-f]{64}$/.test(transactionHash),'Unexpected transaction hash');
    stage='preserve journal before submit';
    mkdirSync(dirname(journal),{recursive:true,mode:0o700});
    writeFileSync(journal,stringify({schema:'vigiver-concordium-anchor-attempt-v1',owner:OWNER,network:'testnet',tokenId:'1599',cardSha256:HASH,agentUri:URI,transactionHash,nonce:fresh.next.nonce,createdAt:new Date().toISOString()})+'\n',{flag:'wx',mode:0o600});
    console.log('Transaction hash before submission:',transactionHash);
    stage='submit once; ambiguous result must be reconciled using journal';
    const submitted=await client.sendAccountTransaction(tx,signature);
    require(CCD.TransactionHash.toHexString(submitted)===transactionHash,'Returned hash differs; reconcile before further writes');
    console.log('[SUBMITTED]',transactionHash,'; finalization not asserted. Use --status and --verify.');
}
try{await main();process.exitCode=0;}catch(e){
    if (['check','verify-direct','status'].includes(process.argv[2])) {
        console.error(JSON.stringify({
            event: 'preflight-failed',
            stage,
            name: e?.name,
            code: e?.code,
            message: e?.message
        }));
    }
    console.error('[STOP] '+stage+'; '+(e instanceof Error && /^(Unexpected|Pending|Keystore|setAgentURI|Transaction journal|Account credentials|Returned hash|Wallet export)/.test(e.message)?e.message:'operation failed; see stage, do not repeat a submitted transaction'));process.exitCode=1;}
