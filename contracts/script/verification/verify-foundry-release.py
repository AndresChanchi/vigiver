#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Read-only verifier for the recorded 2026-11-30 Diana Foundry release."""
import argparse
import hashlib
import json
import os
import re
import runpy
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'deployments/diana/authorization-v1-foundry.json'
EXPORT = ROOT / 'abi/authorization-v1.json'
RPC = 'https://evm-testnet.qore.host'
CAST = os.environ.get('CAST', 'cast')
FORGE = os.environ.get('FORGE', 'forge')
REVISION = 'c5e5bdf406e3a4fe91c853fd25be57440098ab8f'
FOUNDRY_COMMIT = '083e22994195d6a7e3ad3104d0b57f478c9b9062'
DEPLOYER = '0x09e5bbaa835e19646957f4d08abe73ea7f5ba26a'
AUTHORITY = '0x85e809834337ef3557015b120ed11ea17692d509'
NATIVE = 'qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k'
KEY_HASH = '0xdfecffdb0c513bd78aff15cf20ac954b23216b4001be38aaa634f1b7f0127b0b'
TARGET_HASH = '0x5f5cd75efc0493156df1f4e58189f1471b877a78c64703d02173c2b869a9bd2b'
CONTROL_STATE = '0x6c16f64977f6acf11c14e75cffa202cb2f05a045ef4b4f264195353693c30528'
TARGET = dict(name='ControlledAdministrativeTarget', address='0xddcef468e8f399a132e8b8e38a7c91e0185ab606', transactionHash='0x854c2969b987155565eeb79fc753aab51dbfca6686e25274049194587904047c', blockNumber=11057993, gasUsed=223953, runtimeBytes=559, runtimeKeccak256=TARGET_HASH, entryPoint='runTargetDiana', openingHeight=11057362, expiryHeight=11058362, windowCapUqor=1000000, nonce=14)
CONTROLLER = dict(name='ProtectedAuthorizationController', address='0xdeeb27c1ec2876cc944df735a9d274156471edb7', transactionHash='0x322de10874eb1aa3c67ac77b29d62cfb39ef997b59d3fe52efcaf77799a06ee0', blockNumber=11058405, gasUsed=1916959, runtimeBytes=8072, runtimeKeccak256='0x244525e025bba778675d05e6c2e97b8f627c30ce36f9e22f4b8cdd6adef74631', entryPoint='runControllerDiana', openingHeight=11058309, expiryHeight=11059309, windowCapUqor=2000000, nonce=16)
CONTRACTS = {'controlledAdministrativeTarget': TARGET, 'protectedAuthorizationController': CONTROLLER}
NETWORK = dict(name='QoreChain Diana', nativeChainId='qorechain-diana', evmChainId=9800, environment='testnet')
SOURCE = dict(revision=REVISION, foundry='1.10.0', foundryCommit=FOUNDRY_COMMIT, solidity='0.8.39', evmVersion='prague', optimizerRuns=200, viaIR=False, forgeStd='1.17.0', forgeStdRevision='f3dae6e6ee381f25eb6a246f7da9b85c91a68219')
ACCOUNTS = dict(deployer=DEPLOYER, authority=AUTHORITY, nativeDeployer=NATIVE)
VALIDATION = dict(ownershipMigratedAtDeployment=False, protectedExecutionVerifiedOnThisInstance=False, historicalReferencePreserved=True)
RPC_METHODS = {'eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_getTransactionReceipt','eth_getTransactionByHash','eth_getCode','eth_call'}
TX_FIELDS = ('hash','from','to','value','input','chainId','nonce','gas','maxFeePerGas','maxPriorityFeePerGas','blockNumber','blockHash')
RECEIPT_FIELDS = ('transactionHash','from','to','contractAddress','blockNumber','blockHash','status','gasUsed','effectiveGasPrice','logs')
NATIVE_FIELDS = ('result','network','transactionHash','sender','contractAddress','executionHeight','executionBlockHash','openingHeight','expiryHeight','windowDurationBlocks','windowMaxTransactions','windowUsedTransactions','windowMaximumUqor','windowConsumedUqor','windowChargeUqor','openingGasUsed','gasLimit','gasUsed','effectiveGasPriceWei','receiptFeeWei','nativeTransactionValueWei','transactionsBroadcast')


def require(ok, label):
    if not ok:
        raise ValueError(label)


def quantity(v):
    if isinstance(v, str):
        require(re.fullmatch(r'0x[0-9a-fA-F]+|[0-9]+', v), 'Invalid quantity')
        return int(v, 16) if v.startswith('0x') else int(v)
    require(type(v) is int and v >= 0, 'Invalid quantity')
    return v


def hx(value, n=None):
    require(isinstance(value, str) and re.fullmatch(r'0x(?:[0-9a-fA-F]{2})*', value), 'Invalid byte encoding')
    require(n is None or len(value) == 2 + 2*n, 'Invalid byte length')
    return value.lower()


def eqhex(a, b, label):
    require(hx(a) == hx(b), label)


def word(value):
    return format(value, '064x')


def aw(address):
    return hx(address, 20)[2:].zfill(64)


def decode_word(data):
    return int(hx(data, 32), 16)


def decode_address(data):
    value = hx(data, 32)
    require(value[2:26] == '0'*24, 'Noncanonical address')
    return '0x' + value[-40:]


def decode_bool(data):
    value = decode_word(data)
    require(value in (0,1), 'Noncanonical boolean')
    return value == 1


def command(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True, timeout=60).strip()


def cast(*args):
    return command(CAST, *args)


def keccak(data):
    return hx(cast('keccak', hx(data)), 32)


def topic(signature):
    return keccak('0x'+signature.encode('ascii').hex())


def artifact(expected):
    name = expected['name']
    return json.loads((ROOT / 'out' / f'{name}.sol' / f'{name}.json').read_text())


def constructor_args(expected):
    return [DEPLOYER, '10'] if expected is TARGET else [AUTHORITY, TARGET['address'], TARGET_HASH]


def init_code(expected):
    args = aw(DEPLOYER)+word(10) if expected is TARGET else aw(AUTHORITY)+aw(TARGET['address'])+TARGET_HASH[2:]
    return hx(artifact(expected)['bytecode']['object'])+args


def source_check():
    require(os.environ.get('FOUNDRY_PROFILE','default') == 'default', 'Use the default Foundry profile')
    command('git','cat-file','-e',REVISION+'^{commit}')
    # The historical release only imports the authorization and cryptography trees.
    command('git','diff','--exit-code',REVISION,'--','src/authorization/','src/cryptography/','foundry.toml','soldeer.lock')
    require(not command('git','ls-files','--others','--exclude-standard','--','src/authorization/','src/cryptography/'), 'Untracked production sources')
    version = command(FORGE,'--version')
    require('1.10.0' in version and FOUNDRY_COMMIT in version,'Unexpected Foundry build')
    eqhex(keccak(hx(artifact(TARGET)['deployedBytecode']['object'])), TARGET_HASH, 'Compiled target runtime')
    eqhex(keccak(init_code(CONTROLLER)), '0x9a98ef51ce695595affbe8f6ef775846be82a529173b65896c1e614b69540c0f', 'Compiled controller creation')


def rpc(method, params):
    require(method in RPC_METHODS, 'Unsupported RPC method')
    request = json.dumps(dict(jsonrpc='2.0', id=1, method=method, params=params))
    raw = command('curl','--fail','--silent','--show-error','--connect-timeout','10','--max-time','30','--max-filesize','2097152','-H','Content-Type: application/json','--data-binary',request,RPC)
    require(len(raw.encode()) <= 2097152, 'Oversized response')
    obj = json.loads(raw)
    require(obj.get('jsonrpc') == '2.0' and obj.get('id') == 1 and obj.get('error') is None and obj.get('result') is not None, f'{method}: invalid RPC response')
    return obj['result']


def call(address, signature, block, *args):
    return rpc('eth_call',[{'to':address,'data':cast('calldata',signature,*map(str,args))},hex(block)])


def validate_creation(expected, tx, receipt, sender, init):
    eqhex(tx['hash'],expected['transactionHash'],'Transaction hash')
    eqhex(receipt['transactionHash'],tx['hash'],'Receipt hash')
    eqhex(tx['from'],sender,'Sender')
    eqhex(receipt['from'],sender,'Receipt sender')
    require(tx['to'] is None and receipt['to'] is None,'Not a creation')
    require(quantity(tx['value']) == 0,'Unexpected value')
    require(quantity(tx['chainId']) == 9800,'Wrong chain')
    require(quantity(receipt['status']) == 1,'Failed receipt')
    eqhex(tx['input'],init,'Creation bytecode mismatch')
    eqhex(receipt['contractAddress'],expected['address'],'Contract address mismatch')
    require(quantity(tx['blockNumber']) == quantity(receipt['blockNumber']) == expected['blockNumber'],'Block number')
    hx(tx['blockHash'],32)
    eqhex(tx['blockHash'],receipt['blockHash'],'Block hash')
    if expected is TARGET:
        eqhex(receipt['blockHash'],'0x24324942e8641af37858057b8f3c0ad20f233e6f39d9993862a92a00cf209876','Recorded target block anchor')
    if 'nonce' in expected:
        require(quantity(tx['nonce']) == expected['nonce'],'Transaction nonce')
    gas, limit, effective = map(quantity,(receipt['gasUsed'],tx['gas'],receipt['effectiveGasPrice']))
    require(gas == expected['gasUsed'] and 0 < gas <= limit,'Gas accounting')
    require(0 < effective <= quantity(tx['maxFeePerGas']),'Fee accounting')
    if expected is TARGET or expected is CONTROLLER:
        require(effective == 112500000000,'Recorded effective fee price')


def validate_event(expected, receipt):
    if expected is TARGET:
        topics = [topic('OwnershipTransferred(address,address)'),'0x'+word(0),'0x'+aw(DEPLOYER)]
        data = '0x'
    else:
        topics = [topic('ControllerBootstrapped(address,address,bytes32,bytes32,address,uint256)'), '0x'+aw(AUTHORITY), '0x'+aw(TARGET['address']),KEY_HASH]
        data = TARGET_HASH+aw(DEPLOYER)+word(10)
    require(len(receipt['logs']) == 1,'Unexpected constructor logs')
    log = receipt['logs'][0]
    eqhex(log['address'],expected['address'],'Event emitter')
    eqhex(log['transactionHash'],receipt['transactionHash'],'Event transaction')
    eqhex(log['blockHash'],receipt['blockHash'],'Event anchor')
    require(quantity(log['blockNumber']) == expected['blockNumber'],'Event height')
    require(log.get('removed') is False,'Removed or unclassified event')
    require([hx(t,32) for t in log['topics']] == topics,'Event topics')
    eqhex(log['data'],data,'Event data')


def initial_state(expected):
    if expected is TARGET:
        return dict(owner=DEPLOYER,parameter='10')
    return dict(authority=AUTHORITY,target=TARGET['address'],targetCodeHash=TARGET_HASH,admittedKeySha256=KEY_HASH,policyEpoch='1',nextNonce='0',revoked=False,previouslyAdmitted=True,controlState=CONTROL_STATE)


def read_state(expected, block):
    def query(sig,*args):
        return call(expected['address'],sig,block,*args)
    if expected is TARGET:
        return dict(owner=decode_address(query('owner()')),parameter=str(decode_word(query('parameter()'))))
    return dict(authority=decode_address(query('i_authority()')),target=decode_address(query('i_target()')),targetCodeHash=hx(query('i_targetCodeHash()'),32),admittedKeySha256=hx(query('s_admittedKeyHash()'),32),policyEpoch=str(decode_word(query('s_policyEpoch()'))),nextNonce=str(decode_word(query('s_nextNonce()'))),revoked=decode_bool(query('s_revoked()')),previouslyAdmitted=decode_bool(query('s_previouslyAdmittedKeys(bytes32)',KEY_HASH)),controlState=hx(query('controlState()'),32))


def validate_runtime(expected, runtime):
    runtime = hx(runtime,expected['runtimeBytes'])
    eqhex(keccak(runtime),expected['runtimeKeccak256'],'Runtime hash')
    compiled = artifact(expected)['deployedBytecode']
    template = bytearray.fromhex(hx(compiled['object'],expected['runtimeBytes'])[2:])
    observed = bytearray.fromhex(runtime[2:])
    refs = compiled.get('immutableReferences',{})
    if expected is TARGET:
        require(not refs and template == observed,'Target runtime')
    else:
        require(len(refs) == 3,'Unexpected immutable layout')
        # Match each immutable slot to an expected constructor value, regardless of AST IDs.
        values = {bytes.fromhex(aw(AUTHORITY)),bytes.fromhex(aw(TARGET['address'])),bytes.fromhex(TARGET_HASH[2:])}
        found = set()
        used = set()
        for slots in refs.values():
            require(bool(slots),'Missing immutable references')
            group = set()
            for slot in slots:
                start, length = slot['start'],slot['length']
                require(type(start) is int and length == 32 and 0 <= start <= len(template)-length,'Invalid immutable offset')
                indices = set(range(start,start+length))
                require(not indices & used,'Overlapping immutable references')
                used |= indices
                group.add(bytes(observed[start:start+length]))
                template[start:start+length] = observed[start:start+length]
            require(len(group)==1 and group <= values and not group & found,'Incorrect immutable value')
            found |= group
        require(found == values and template == observed,'Controller compiled runtime mismatch')


def native_observation(expected):
    m = runpy.run_path(str(ROOT/'script/verification/verify-diana-automatic-window.py'))
    with tempfile.TemporaryDirectory(prefix='vigiver-foundry-native-') as directory:
        result = m['verify'](m['EvidenceReader'](Path(directory)),expected['transactionHash'],NATIVE)
        return {k:result[k] for k in NATIVE_FIELDS}


def validate_native(expected,n,tx,r):
    require(n['result']=='PASS' and n['network']=='qorechain-diana','Native result')
    for key,value in [('transactionHash',tx['hash']),('sender',DEPLOYER),('contractAddress',expected['address']),('executionBlockHash',r['blockHash'])]:
        eqhex(n[key],value,'Native '+key)
    require(n['executionHeight']==expected['blockNumber'],'Native execution height')
    require(n['openingHeight']==expected['openingHeight'] and n['expiryHeight']==expected['expiryHeight'],'Native opening/expiry')
    require(n['openingHeight'] <= n['executionHeight'] < n['expiryHeight'] and n['windowDurationBlocks']==n['expiryHeight']-n['openingHeight'],'Native duration')
    require(n['windowMaxTransactions']==n['windowUsedTransactions']==1,'Native tx count')
    cap, used, charge = map(quantity,(n['windowMaximumUqor'],n['windowConsumedUqor'],n['windowChargeUqor']))
    require(cap==expected['windowCapUqor'] and 0<used==charge<=cap,'Native budget')
    if expected is TARGET:
        require(charge==58228,'Unexpected observed target window charge')
    require(n['gasLimit']==quantity(tx['gas']) and n['gasUsed']==quantity(r['gasUsed']),'Native gas')
    require(quantity(n['effectiveGasPriceWei'])==quantity(r['effectiveGasPrice']),'Native gas price')
    require(quantity(n['receiptFeeWei'])==quantity(r['gasUsed'])*quantity(r['effectiveGasPrice']),'Native fee')
    require(quantity(n['nativeTransactionValueWei'])==0 and n['transactionsBroadcast']==0,'Native value or broadcast')


def select(obj, keys):
    return {k:obj[k] for k in keys}


def validate_record(expected, record):
    for k,v in expected.items():
        require(record[k]==v,f'{expected["name"]}: {k}')
    tx,r = record['transaction'],record['receipt']
    init=init_code(expected)
    validate_creation(expected,tx,r,DEPLOYER,init)
    validate_event(expected,r)
    eqhex(record['blockHash'],r['blockHash'],'Record block hash')
    eqhex(record['creationKeccak256'],keccak(init),'Creation commitment')
    require(record['constructorArguments']==constructor_args(expected),'Constructor arguments')
    validate_runtime(expected,record['runtime'])
    require(record['initialState']==initial_state(expected),'Initial state')
    require(record['targetStateAtCreation']==initial_state(TARGET),'Target state at creation')
    validate_native(expected,record['nativeAdmission'],tx,r)


def verify_broadcast(expected, record):
    p = ROOT/'broadcast/DeployVigiver.s.sol/9800'/ (expected['entryPoint']+'-latest.json')
    data=json.loads(p.read_text())
    require(data['chain']==9800 and data['commit'] and REVISION.startswith(data['commit']),'Foundry network or revision')
    require(len(data['transactions'])==len(data['receipts'])==1 and not data['pending'],'Foundry sequence')
    tx=data['transactions'][0]; r=data['receipts'][0]
    require(tx['transactionType']=='CREATE' and tx['contractName']==expected['name'] and tx['exactArtifactMatch'] is True,'Foundry creation classification')
    for a,b,label in [(tx['hash'],expected['transactionHash'],'Foundry hash'),(tx['contractAddress'],expected['address'],'Foundry address'),(tx['transaction']['input'],record['transaction']['input'],'Foundry input'),(r['blockHash'],record['blockHash'],'Foundry block'),(r['transactionHash'],expected['transactionHash'],'Foundry receipt hash')]:
        eqhex(a,b,label)
    require(quantity(r['status'])==1,'Foundry receipt status')


def capture_contract(expected, check_broadcast):
    block=expected['blockNumber']; tag=hex(block); addr=expected['address']; th=expected['transactionHash']
    tx=select(rpc('eth_getTransactionByHash',[th]),TX_FIELDS)
    r=select(rpc('eth_getTransactionReceipt',[th]),RECEIPT_FIELDS)
    header=rpc('eth_getBlockByNumber',[tag,False])
    require(quantity(header['number'])==block,'Header height')
    eqhex(header['hash'],r['blockHash'],'Header anchor')
    init=init_code(expected)
    validate_creation(expected,tx,r,DEPLOYER,init)
    runtime=hx(rpc('eth_getCode',[addr,tag]))
    eqhex(runtime,rpc('eth_call',[{'from':DEPLOYER,'data':init,'value':'0x0'},tag]),'Remote constructor mismatch')
    record=dict(**expected,constructorArguments=constructor_args(expected),creationKeccak256=keccak(init),blockHash=hx(r['blockHash'],32),transaction=tx,receipt=r,runtime=runtime,initialState=read_state(expected,block),targetStateAtCreation=read_state(TARGET,block),nativeAdmission=native_observation(expected))
    validate_record(expected,record)
    if check_broadcast:
        verify_broadcast(expected,record)
    eqhex(rpc('eth_getBlockByNumber',[tag,False])['hash'],header['hash'],'Anchor changed')
    print(f'[PASS] {expected["name"]}: creation, event, runtime, initial state and native admission',flush=True)
    return record


def capture(check_broadcast):
    require(quantity(rpc('eth_chainId',[]))==9800,'Wrong network')
    return dict(schema='vigiver-foundry-deployment-v1',protocol='vigiver-authorization-v1',network=NETWORK,source=SOURCE,accounts=ACCOUNTS,contracts={k:capture_contract(v,check_broadcast) for k,v in CONTRACTS.items()},validation=VALIDATION)


def check_manifest(data):
    for k,v in [('schema','vigiver-foundry-deployment-v1'),('protocol','vigiver-authorization-v1'),('network',NETWORK),('source',SOURCE),('accounts',ACCOUNTS),('validation',VALIDATION)]:
        require(data[k]==v,k)
    require(set(data['contracts'])==set(CONTRACTS),'Contract inventory')
    for key,expected in CONTRACTS.items():
        validate_record(expected,data['contracts'][key])
    print('[PASS] Offline release consistency (not consensus authentication)',flush=True)


def export_abi(data):
    result=dict(schema='vigiver-contract-integration-v1',protocol=data['protocol'],chainId=9800,deploymentRevision=REVISION,deploymentManifestSha256='0x'+hashlib.sha256(MANIFEST.read_bytes()).hexdigest(),contracts={})
    for key,expected in CONTRACTS.items():
        abi=artifact(expected)['abi']
        require(isinstance(abi,list) and len(abi)>0,'Missing ABI')
        result['contracts'][key]=dict(address=expected['address'],runtimeKeccak256=expected['runtimeKeccak256'],deploymentBlock=expected['blockNumber'],abi=abi)
    EXPORT.parent.mkdir(parents=True,exist_ok=True)
    temp=EXPORT.with_suffix('.json.tmp')
    require(not temp.exists() and not temp.is_symlink(),'Temporary export exists')
    with temp.open('x') as file:
        file.write(json.dumps(result,indent=2)+'\n')
    temp.replace(EXPORT)
    print('[PASS] Generated',EXPORT)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=('capture','check','live','status','export'))
    a=p.parse_args()
    source_check()
    if a.mode=='capture':
        require(not MANIFEST.exists() and not MANIFEST.is_symlink(),'Manifest exists; use check/live')
        data=capture(True)
        check_manifest(data)
        with MANIFEST.open('x') as file:
            file.write(json.dumps(data,indent=2)+'\n')
        print('[PASS] Captured',MANIFEST)
        return
    data=json.loads(MANIFEST.read_text())
    check_manifest(data)
    if a.mode=='live':
        require(capture(False)==data,'Historical evidence differs')
        print('[PASS] Reproduced historical release')
    elif a.mode=='status':
        require(quantity(rpc('eth_chainId',[]))==9800,'Wrong network')
        block=quantity(rpc('eth_blockNumber',[])); tag=hex(block)
        header=rpc('eth_getBlockByNumber',[tag,False])
        require(quantity(header['number'])==block,'Header height')
        states={}
        for key,expected in CONTRACTS.items():
            validate_runtime(expected,rpc('eth_getCode',[expected['address'],tag]))
            states[key]=read_state(expected,block)
        eqhex(rpc('eth_getBlockByNumber',[tag,False])['hash'],header['hash'],'Current anchor changed')
        print(json.dumps(dict(observation='current-read-only',blockNumber=block,blockHash=header['hash'],states=states,ownershipMatchesController=states['controlledAdministrativeTarget']['owner']==CONTROLLER['address']),indent=2))
    elif a.mode=='export':
        export_abi(data)


if __name__=='__main__':
    try:
        main()
    except (ValueError,KeyError,TypeError,subprocess.SubprocessError,OSError,RuntimeError) as exc:
        raise SystemExit(f'[STOP] {exc}') from exc
