#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Validate persisted Authorization v1 evidence; optionally reproduce historical RPC observations."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
EVIDENCE = ROOT / 'contracts/evidence/diana/authorization-v1'
RPC = 'https://evm-testnet.qore.host'
NATIVE = 'qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k'
PREFIX = 'qorechain-msg-v1|qorechain-diana|'
EXECUTE = 'execute((uint256,address,address,address,address,uint8,uint256,uint256,bytes32,bytes32,uint256,uint256,uint64,uint64,bytes32),bytes)'
FIELDS = ('chainId controller authority executor target action argument value expectedState keyHash policyEpoch nonce validAfter validBefore evidenceHash').split()


def need(condition, label):
    if not condition:
        raise RuntimeError(label)


def eq(actual, expected, label):
    need(actual == expected, f'{label}: mismatch')


def hx(actual, expected, label):
    need(isinstance(actual, str) and isinstance(expected, str) and actual.lower() == expected.lower(), f'{label}: mismatch')


def command(*args, cwd=None):
    return subprocess.check_output(args, cwd=cwd or ROOT, text=True).strip()


def cast(*args):
    return command('cast', *args)


def load(path):
    return json.loads(path.read_text())


def sha(data):
    return '0x' + hashlib.sha256(data).hexdigest()


def word(n):
    return format(int(n), '064x')


def aw(address):
    return address[2:].lower().zfill(64)


def commitment(types, *args):
    return cast('keccak', cast('abi-encode', f'state({types})', *map(str, args)))


def event_check(event, emitter, topics, data):
    hx(event['address'], emitter, 'event emitter')
    eq([t.lower() for t in event['topics']], [t.lower() for t in topics], 'event topics')
    hx(event['data'], data, 'event data')
    need(event.get('removed') is not True, 'removed event')


def verify_local(root=ROOT):
    directory = root / 'contracts/evidence/diana/authorization-v1'
    manifest = load(root / 'contracts/deployments/diana/authorization-v1.json')
    eq(manifest['network']['evmChainId'], 9800, 'chain id')
    eq(manifest['network']['nativeChainId'], 'qorechain-diana', 'native chain')
    t = manifest['contracts']['controlledAdministrativeTarget']
    c = manifest['contracts']['protectedAuthorizationController']
    mf = load(directory / 'vigiver-ownership-migration.json')
    m, simulation = mf['migration'], mf['controllerSimulation']
    full = load(directory / 'protected-execution.json')
    e, p, consumed, receipt, mined = [full[k] for k in ('execution','preparation','consumedAuthorization','receipt','minedTransaction')]
    w = load(directory / 'protected-execution-window.json')
    for item in (m, simulation, e, p, w): eq(item['result'], 'PASS', 'recorded result')
    authority, executor = c['configuration']['authority'], t['initialState']['owner']
    target, controller = t['address'], c['address']
    key = c['initialState']['admittedKeySha256']
    for name, value in dict(authority=authority, executor=executor, controller=controller, target=target, owner=controller, authorityKeyHash=key).items(): hx(e[name],value,name)
    for name,value in dict(previousParameter='10',parameter='11',previousNonce='0',applicationNonce='1',policyEpoch='1',revoked=False,runtimeVerified=True,allTransitionEventsVerified=True,replayRejected=True,replayRejection='InvalidNonce()',replayValidationMethod='eth_call',replayTransactionsBroadcast=0,successfulTransactionsBroadcast=1).items(): eq(e[name],value,name)
    for name,value in dict(ownershipMigrated=True,ownershipEventVerified=True,parameter='10',applicationNonce='0',policyEpoch='1',revoked=False).items(): eq(m[name],value,name)
    hx(m['transactionHash'],'0xb48cecd28812fa42adb6e512e0000188d33ccf9359c3407c64462f5a986306c2','migration tx')
    hx(m['newOwner'],controller,'migration owner'); hx(m['previousOwner'],executor,'former owner'); hx(m['target'],target,'migration target')
    eq(simulation['accepted'],True,'control simulation'); eq(simulation['modifiedSignatureRejected'],True,'control simulation rejection'); eq(simulation['transactionsBroadcast'],0,'control simulation broadcast')
    required = {'formerOwnerRejected','missingSignatureRejected','canonicalAuthorizationAccepted','modifiedSignatureRejected','modifiedArgumentRejected','committedStateUnchanged'}
    need(required <= p['checks'].keys() and all(v is True for v in p['checks'].values()),'preparation checks incomplete')
    before = commitment('address,bytes32,address,uint256',target,t['runtimeKeccak256'],controller,10)
    after = commitment('address,bytes32,address,uint256',target,t['runtimeKeccak256'],controller,11)
    control = commitment('address,bytes32,uint256,uint256,bool',authority,key,1,1,'false')
    hx(m['targetState'],before,'migration target commitment'); hx(e['targetState'],after,'target postcondition'); hx(e['controlState'],control,'controller postcondition')
    message = consumed['canonicalMessage']; eq(message,p['canonicalMessage'],'canonical message')
    aid = sha((PREFIX+message).encode('ascii'))
    hx(aid,e['authorizationId'],'authorization ID'); hx(aid,p['authorizationId'],'prepared authorization ID')
    proposal = p['proposalJson']; eq(json.loads(proposal),p['proposal'],'proposal serialization')
    evidence_hash = sha(proposal.encode()); hx(evidence_hash,p['evidenceHash'],'proposal commitment')
    lines = message.split('\n'); eq(lines[0],'vigiver-authorization-v1','domain')
    pairs = [line.split('=',1) for line in lines[1:]]; eq([v[0] for v in pairs],FIELDS,'field order')
    f = dict(pairs)
    expected = dict(chainId='9800',controller=controller,authority=authority,executor=executor,target=target,action='1',argument='11',value='0',expectedState=before,keyHash=key,policyEpoch='1',nonce='0',validAfter=p['validAfter'],validBefore=p['validBefore'],evidenceHash=evidence_hash)
    eq(f,expected,'canonical envelope')
    start,end = int(f['validAfter']),int(f['validBefore']); need(0 < end-start <= 3600,'validity interval')
    need(start <= int(e['blockTimestamp']) < end,'recorded execution validity')
    signature = bytes.fromhex(consumed['signatureHex'][2:]); eq(len(signature),4627,'signature size'); hx(sha(signature),p['pqSignatureSha256'],'signature hash')
    data = cast('calldata',EXECUTE,'('+','.join(f[n] for n in FIELDS)+')',consumed['signatureHex'])
    hx(data,consumed['calldata'],'ABI calldata'); hx(data,mined['input'],'mined input')
    eq(receipt['status'],'0x1','receipt status'); hx(receipt['transactionHash'],e['transactionHash'],'receipt hash'); hx(mined['hash'],e['transactionHash'],'transaction hash')
    for record in (receipt,mined):
        hx(record['from'],executor,'sender'); hx(record['to'],controller,'destination'); hx(record['blockHash'],e['blockHash'],'block hash'); eq(int(record['blockNumber'],16),int(e['blockNumber']),'height')
    eq(int(mined['value'],16),0,'native value')
    gas,price = int(receipt['gasUsed'],16),int(receipt['effectiveGasPrice'],16)
    need(0 < gas <= int(mined['gas'],16),'gas limit'); eq(str(gas),e['gasUsed'],'gas'); eq(str(price),e['effectiveGasPriceWei'],'price'); eq(str(gas*price),e['feeWei'],'fee')
    logs = receipt['logs']; eq(len(logs),3,'event count')
    event_check(logs[0],controller,[cast('keccak','AuthorizationExecuted(bytes32,address,address,uint8,address,uint256,uint256,bytes32)'),aid,'0x'+aw(authority),'0x'+aw(executor)],'0x'+word(1)+aw(target)+word(0)+word(1)+evidence_hash[2:])
    event_check(logs[1],controller,[cast('keccak','ParameterChanged(bytes32,uint256,uint256)'),aid],'0x'+word(10)+word(11))
    event_check(logs[2],target,[cast('keccak','ParameterUpdated(uint256,uint256)')],'0x'+word(10)+word(11))
    for name,value in dict(transactionHash=e['transactionHash'],executionBlockHash=e['blockHash'],sender=executor).items(): hx(w[name],value,name)
    for name,value in dict(executionHeight=int(e['blockNumber']),gasUsed=gas,receiptFeeWei=e['feeWei'],windowMaxTransactions=1,windowUsedTransactions=1,transactionsBroadcast=0).items(): eq(w[name],value,name)
    need(int(w['openingHeight']) <= int(w['executionHeight']) < int(w['expiryHeight']),'window interval')
    need(0 <= int(w['windowChargeUqor']) == int(w['windowConsumedUqor']) <= int(w['windowMaximumUqor']),'window budget')
    return dict(manifest=manifest,migration=m,migrationReceipt=mf['receipt'],simulation=simulation,execution=e,preparation=p,window=w,receipt=receipt,mined=mined,calldata=data,fields=f,signature=consumed['signatureHex'],before=before,after=after,control=control)


def rpc(method, params, error=None):
    need(method in {'eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_getCode','eth_getTransactionReceipt','eth_getTransactionByHash','eth_call'},'RPC method not allowed')
    body=json.loads(command('curl','--fail-with-body','--silent','--show-error','--connect-timeout','10','--max-time','30','-H','Content-Type: application/json','--data-binary',json.dumps(dict(jsonrpc='2.0',id=1,method=method,params=params)),RPC))
    eq(body.get('jsonrpc'),'2.0','RPC version'); eq(body.get('id'),1,'RPC id')
    if error is not None:
        need(body.get('error') is not None,'expected revert'); data=body['error'].get('data')
        if isinstance(data,dict): data=data.get('data')
        hx(data,error,'exact revert selector'); return data
    need(body.get('error') is None and body.get('result') is not None,f'RPC {method} failed: {body.get("error")}')
    return body['result']


def call(to,data,height,sender=None,error=None):
    tx=dict(to=to,data=data,gas='0x2dc6c0')
    if sender: tx['from']=sender
    return rpc('eth_call',[tx,hex(int(height))],error)


def header(height, hash_=None):
    b=rpc('eth_getBlockByNumber',[hex(int(height)),False]); eq(int(b['number'],16),int(height),'header height')
    if hash_: hx(b['hash'],hash_,'historical header')
    return b


def verify_live(r):
    e,m,p,w=r['execution'],r['migration'],r['preparation'],r['window']; manifest=r['manifest']; controller,target,executor=e['controller'],e['target'],e['executor']
    eq(rpc('eth_chainId',[]),'0x2648','network')
    pre,post=int(p['verificationHeight']),int(e['blockNumber'])
    pre_header=header(pre,p['verificationBlockHash']); post_header=header(post,e['blockHash']); header(m['blockNumber'],m['blockHash'])
    start,end=int(r['fields']['validAfter']),int(r['fields']['validBefore'])
    for b in (pre_header,post_header): need(start <= int(b['timestamp'],16) < end,'historical validity')
    eq(str(int(post_header['timestamp'],16)),e['blockTimestamp'],'execution timestamp')
    for contract in manifest['contracts'].values():
        header(contract['blockNumber'],contract['blockHash'])
        for height in (contract['blockNumber'],pre,post):
            runtime=rpc('eth_getCode',[contract['address'],hex(int(height))]); hx(cast('keccak',runtime),contract['runtimeKeccak256'],'historical runtime')
    for item, saved in ((m,r['migrationReceipt']),(e,r['receipt'])):
        live=rpc('eth_getTransactionReceipt',[item['transactionHash']]); eq(live['status'],'0x1','live status')
        for k in ('transactionHash','blockHash','blockNumber','gasUsed','effectiveGasPrice','from','to','logs'): eq(live[k],saved[k],f'historical receipt {k}')
    migration_tx=rpc('eth_getTransactionByHash',[m['transactionHash']]); hx(migration_tx['input'],cast('calldata','transferOwnership(address)',controller),'migration calldata'); hx(migration_tx['from'],executor,'migration sender'); hx(migration_tx['to'],target,'migration destination')
    migration_receipt=r['migrationReceipt']; eq(len(migration_receipt['logs']),1,'migration log count'); event_check(migration_receipt['logs'][0],target,[cast('keccak','OwnershipTransferred(address,address)'),'0x'+aw(executor),'0x'+aw(controller)],'0x')
    hx(rpc('eth_getTransactionByHash',[e['transactionHash']])['input'],r['calldata'],'live calldata')
    for height,param,nonce,state in ((int(m['blockNumber']),10,0,r['before']),(pre,10,0,r['before']),(post,11,1,r['after'])):
        checks=[(target,'owner()','0x'+aw(controller)),(target,'parameter()','0x'+word(param)),(controller,'s_nextNonce()','0x'+word(nonce)),(controller,'s_policyEpoch()','0x'+word(1)),(controller,'s_revoked()','0x'+word(0)),(controller,'s_admittedKeyHash()',e['authorityKeyHash']),(controller,'targetState()',state),(controller,'i_authority()','0x'+aw(e['authority'])),(controller,'i_target()','0x'+aw(target))]
        for address,getter,expected in checks: hx(call(address,cast('sig',getter),height),expected,f'{getter} at {height}')
    eq(call(controller,r['calldata'],pre,executor),'0x','historical successful simulation')
    # Repeat negative simulations at the original valid pre-execution block.
    def data(fields,signature): return cast('calldata',EXECUTE,'('+','.join(fields[k] for k in FIELDS)+')',signature)
    invalid=cast('sig','InvalidSignature()'); direct=cast('calldata','setParameter(uint256)','11')
    call(controller,data(r['fields'],'0x'),pre,executor,invalid)
    bad=bytearray.fromhex(r['signature'][2:]); bad[0]^=1
    call(controller,data(r['fields'],'0x'+bad.hex()),pre,executor,invalid)
    call(controller,data(dict(r['fields'],argument='12'),r['signature']),pre,executor,invalid)
    call(controller,r['calldata'],post,executor,cast('sig','InvalidNonce()'))
    for height in (pre,post): call(target,direct,height,executor,cast('sig','UnauthorizedOwner()'))
    hx(call(controller,cast('sig','controlState()'),post),r['control'],'controller state')
    print('[PASS] Historical EVM state, positive simulation and exact rejection matrix')
    for item in [*manifest['contracts'].values(),m,e]:
        output=command('python3','script/verification/verify-diana-automatic-window.py',item['transactionHash'],NATIVE,cwd=ROOT/'contracts')
        first=output.splitlines()[0]; need(first.startswith('Evidence: '),'missing native evidence directory'); directory=Path(first.removeprefix('Evidence: '))
        command('sha256sum','--check','SHA256SUMS',cwd=directory); observed=load(directory/'summary.json'); eq(observed['result'],'PASS','native admission')
        hx(observed['transactionHash'],item['transactionHash'],'native tx'); hx(observed['executionBlockHash'],item['blockHash'],'native block')
        if item is e:
            for k in ('openingHeight','expiryHeight','executionHeight','windowMaximumUqor','windowConsumedUqor','windowUsedTransactions','receiptFeeWei'): eq(observed[k],w[k],k)
        if item is m:
            for k,v in dict(openingHeight=10989436,expiryHeight=10989536,windowMaximumUqor='4500',windowConsumedUqor='4500',gasUsed=28517).items(): eq(observed[k],v,k)
        print('[PASS] Native admission:',item['transactionHash'])
    latest=int(rpc('eth_blockNumber',[]),16); b=header(latest)
    print('=== CURRENT RPC OBSERVATION OF HISTORICAL REFERENCE (not active Foundry release) ===')
    print(json.dumps(dict(height=latest,blockHash=b['hash'],owner='0x'+call(target,cast('sig','owner()'),latest)[-40:],parameter=str(int(call(target,cast('sig','parameter()'),latest),16)),nonce=str(int(call(controller,cast('sig','s_nextNonce()'),latest),16)),epoch=str(int(call(controller,cast('sig','s_policyEpoch()'),latest),16)),revoked=bool(int(call(controller,cast('sig','s_revoked()'),latest),16))),indent=2))
    header(latest,b['hash'])


def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('--live',action='store_true'); parser.add_argument('--context',action='store_true'); args=parser.parse_args()
    r=verify_local(); print('[PASS] Local evidence commitments, ABI, events and accounting consistent (not a signature verification by itself)')
    print('=== HISTORICAL CHECKPOINT ==='); print(json.dumps({k:r[k] for k in ('migration','execution','window')},indent=2))
    if args.live: verify_live(r)
    if args.context:
        print('=== REPOSITORY ===')
        scope=['AGENTS.md','README.md','SECURITY.md','CONTRIBUTING.md','docs','contracts','core','agent','frontend','apps','tools']
        for a in [('rev-parse','HEAD'),('branch','--show-current'),('log','-12','--oneline'),('status','--short','--',*scope),('ls-files','--cached','--others','--exclude-standard','--',*scope)]: print(command('git',*a))
        for name in ('AGENTS.md','docs/CURRENT_STATE.md','docs/ROADMAP.md'):
            print('\n=== '+name+' ==='); print((ROOT/name).read_text())
    print('[PASS] Verification complete\nSignatures requested: 0\nTransactions broadcast: 0')


if __name__=='__main__': main()
