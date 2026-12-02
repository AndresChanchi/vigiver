#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Local operator migration of the active Foundry v1 release only."""
import argparse
import hashlib
import json
import os
import re
import runpy
import subprocess
import sys
from pathlib import Path

CONTRACTS = Path(__file__).resolve().parents[2]
ROOT = CONTRACTS.parent
FEE = 250_000_000_000
TIP = 12_500_000_000
CAP = 100_000  # uqor, operator-selected demonstration budget, not a measured fee
MIN_BLOCKS = 100
MAX_GAS = 200_000
ACCOUNT = 'vigiver-diana'
RPC = 'https://evm-testnet.qore.host'
REST = 'https://api-testnet.qore.host'
HASH = re.compile(r'0x[0-9a-f]{64}')


def require(ok, label):
    if not ok:
        raise ValueError(label)


def quantity(v):
    if type(v) is int and v >= 0:
        return v
    require(isinstance(v, str) and re.fullmatch(r'0x[0-9a-f]+|[0-9]+', v), 'Invalid quantity')
    return int(v, 16 if v.startswith('0x') else 10)


def address(v):
    require(isinstance(v,str) and re.fullmatch(r'0x[0-9a-fA-F]{40}',v), 'Invalid EVM address')
    return v.lower()


def word(v):
    return address(v)[2:].zfill(64)


def load(path, limit=262144):
    require(path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= limit, 'Expected bounded regular file: '+path.name)
    raw=path.read_bytes()
    require(len(raw)<=limit,'File exceeds budget')
    return json.loads(raw)


def save(path, obj):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as out:
        json.dump(obj,out,indent=2);out.write('\n');out.flush();os.fsync(out.fileno())


def command(*args, timeout=180):
    return subprocess.check_output(args,cwd=ROOT,text=True,timeout=timeout).strip()


def cast(*args):
    return command('cast',*args,timeout=60)


def cast_rpc(method,*args):
    require(method in {'eth_estimateGas','eth_getTransactionCount','eth_getBalance','eth_chainId'},'Unsupported operation RPC')
    result=cast('rpc',method,*args,'--rpc-url',RPC)
    return result if re.fullmatch(r'0x[0-9a-f]+',result) else json.loads(result)


def window(native):
    return json.loads(command('curl','--fail','--silent','--show-error','--connect-timeout','10','--max-time','20','--max-filesize','131072',f'{REST}/qorechain/pqc/v1/evm_window/{native}',timeout=30))


def validate_window(w, target, gas, balance):
    require(w['found'] is True and w['live'] is True and w['native_only'] is False,'Native window not live or EVM-enabled')
    require(quantity(w['remaining_blocks'])>=MIN_BLOCKS,'Insufficient window lifetime')
    require(quantity(w['max_txs'])==1 and quantity(w['used_txs'])==0 and quantity(w['remaining_txs'])==1,'Expected one unused transaction')
    require(isinstance(w['allowed_targets'],list) and [address(a) for a in w['allowed_targets']]==[target],'Expected target-only window')
    require(quantity(w['max_value'])==CAP and quantity(w['used_value'])==0 and quantity(w['remaining_value'])==CAP,'Unexpected window spending cap')
    require(type(gas) is int and 0<gas<=MAX_GAS,'Invalid gas limit')
    require(gas*FEE<=CAP*10**12 and balance>=gas*FEE,'Insufficient fee budget or balance')
    require(quantity(w['opened_height'])>0 and quantity(w['expiry_height'])>quantity(w['opened_height']),'Invalid window height')
    return quantity(w['opened_height'])


def expected_tx(release):
    return {'from':release['DEPLOYER'],'to':release['TARGET']['address'],'data':'0xf2fde38b'+word(release['CONTROLLER']['address']),'value':'0x0','gas':'0x30d40'}


def validate_plan(prepared, endorsement, release):
    p=prepared['plan']; tx=expected_tx(release)
    require(prepared['planSha256']=='0x'+hashlib.sha256(json.dumps(p,separators=(',',':'),ensure_ascii=False).encode()).hexdigest(),'Plan commitment mismatch')
    require(p['schema']=='vigiver-ownership-migration-plan-v1' and p['network']=='qorechain-diana' and p['chainId']=='9800','Wrong plan scope')
    require(p['manifestSha256']=='0x'+hashlib.sha256(release['MANIFEST'].read_bytes()).hexdigest(),'Wrong manifest')
    require(p['operation']=='transferOwnership(address)' and p['transaction']==tx,'Unexpected operation')
    require(p['executionAuthorized'] is False and p['nativeAdmissionVerified'] is False and p['transactionsBroadcast']==0 and p['irreversibleWithinV1'] is True,'Invalid plan boundary')
    require(p['simulation']=={'method':'eth_call','result':'0x','trust':'rpc-observation','gasIsReadBudget':True},'Simulation missing')
    require(endorsement['attribution']=='operator-endorsed' and endorsement['proposalSignatureVerified'] is True and endorsement['executionAuthorized'] is False and endorsement['reviewSha256']==p['reviewSha256'],'Current endorsement does not match review')
    require(p['expectedPostconditions']=={'owner':release['CONTROLLER']['address'],'parameter':'10','policyEpoch':'1','nextNonce':'0','revoked':False,'admittedKeyHash':release['KEY_HASH'],'controlState':release['CONTROL_STATE']},'Unexpected postconditions')
    return tx


def fresh_plan(directory, output, release):
    # Reuse the complete commit 82 checks and commit 81 native verifier.
    result=command('mise','exec','node@26.14.0','--','node','tools/concordium-admin/endorsement-probe.mjs','--foundry-evidence',str(directory/'evidence.json'),'--verify',str(directory/'endorsement.json'))
    body, sep, tail=result.rpartition('\n')
    require(sep and tail=='[PASS] Current owner endorsement verified; no transaction or key access.','Endorsement verification failed')
    verified=json.loads(body)
    subprocess.run(['bun','core/authorization/ownership-migration.cli.ts','--prepare',str(directory/'evidence.json'),str(directory/'review.json'),str(output)],cwd=ROOT,check=True,timeout=150)
    prepared=load(output)
    tx=validate_plan(prepared,verified,release)
    require(cast('calldata','transferOwnership(address)',release['CONTROLLER']['address']).lower()==tx['data'],'Cast calldata mismatch')
    return prepared,verified,tx


def nonce_of(owner):
    a=quantity(cast_rpc('eth_getTransactionCount',owner,'latest'))
    b=quantity(cast_rpc('eth_getTransactionCount',owner,'pending'))
    require(a==b,'Pending EVM transaction; reconcile before proceeding')
    return a


def check_current_window(tx,native,gas):
    require(cast_rpc('eth_chainId')=='0x2648','Wrong chain')
    balance=quantity(cast_rpc('eth_getBalance',tx['from'],'latest'))
    w=window(native)
    validate_window(w,tx['to'],gas,balance)
    return w


def send_args(tx,gas,nonce):
    return ['cast','send',tx['to'],'--data',tx['data'],'--rpc-url',RPC,'--chain','9800','--from',tx['from'],'--account',ACCOUNT,'--value','0','--gas-limit',str(gas),'--gas-price',str(FEE),'--priority-gas-price',str(TIP),'--nonce',str(nonce),'--async']


def validate_receipt(tx,receipt,journal,tx_hash,topic):
    expected=journal['transaction']; require(tx['hash']==receipt['transactionHash']==tx_hash,'Transaction hash mismatch')
    require(tx['from'].lower()==receipt['from'].lower()==expected['from'] and tx['to'].lower()==receipt['to'].lower()==expected['to'],'Transaction parties mismatch')
    require(tx['input'].lower()==expected['data'] and quantity(tx['value'])==0 and quantity(tx['chainId'])==9800,'Transaction payload mismatch')
    require(quantity(tx['nonce'])==journal['nonce'] and quantity(tx['gas'])==journal['gasLimit'] and quantity(tx['maxFeePerGas'])==FEE and quantity(tx['maxPriorityFeePerGas'])==TIP,'Transaction budget or nonce mismatch')
    require(receipt['status']=='0x1' and receipt.get('contractAddress') is None and tx['blockHash']==receipt['blockHash'] and tx['blockNumber']==receipt['blockNumber'],'Receipt failed or inconsistent')
    require(0<quantity(receipt['gasUsed'])<=journal['gasLimit'] and 0<quantity(receipt['effectiveGasPrice'])<=FEE,'Receipt fee mismatch')
    require(len(receipt['logs'])==1,'Unexpected migration events')
    log=receipt['logs'][0]
    require(log['address'].lower()==expected['to'] and log['topics']==[topic,'0x'+word(expected['from']),'0x'+word(journal['expectedPostconditions']['owner'])] and log['data']=='0x' and log.get('removed') is False,'Ownership event mismatch')
    require(log['transactionHash']==tx_hash and log['blockHash']==receipt['blockHash'] and log['blockNumber']==receipt['blockNumber'],'Event anchor mismatch')


def verify(directory,release,tx_hash):
    attempt=directory/'migration-execution'; journal=load(attempt/'journal.json')
    require(HASH.fullmatch(tx_hash),'Invalid transaction hash')
    require(journal['transaction']==expected_tx(release),'Journal target mismatch')
    prepared=load(attempt/'plan.json')
    require(validate_plan(prepared,journal['endorsement'],release)==journal['transaction'] and prepared['planSha256']==journal['planSha256'] and prepared['plan']['reviewSha256']==journal['reviewSha256'] and prepared['plan']['expectedPostconditions']==journal['expectedPostconditions'],'Journal plan mismatch')
    if (attempt/'transaction-hash.json').exists():
        require(load(attempt/'transaction-hash.json')['transactionHash']==tx_hash,'Recorded transaction hash mismatch')
    native=runpy.run_path(str(CONTRACTS/'script/verification/verify-diana-automatic-window.py'))
    # Unique evidence directory per verification; never overwrite or rebroadcast.
    import tempfile
    dest=Path(tempfile.mkdtemp(prefix='verification-',dir=attempt))
    reader=native['EvidenceReader'](dest)
    try:
        admission=native['verify'](reader,tx_hash,release['NATIVE'])
        tx=load(dest/'transaction.json',2*1024*1024)['result']; receipt=load(dest/'receipt.json',2*1024*1024)['result']
        validate_receipt(tx,receipt,journal,tx_hash,release['topic']('OwnershipTransferred(address,address)'))
        require(admission['openingHeight']==quantity(journal['window']['opened_height']) and admission['expiryHeight']==quantity(journal['window']['expiry_height']) and quantity(admission['windowMaximumUqor'])==CAP,'Native window differs from reviewed opening')
        observed=admission['currentWindowObservation']
        require(observed['found'] is True and quantity(observed['opened_height'])==admission['openingHeight'] and quantity(observed['expiry_height'])==admission['expiryHeight'] and observed['native_only'] is False and [address(x) for x in observed['allowed_targets']]==[journal['transaction']['to']] and quantity(observed['used_txs'])==1,'Consumed scoped window unavailable or inconsistent; preserve evidence and reconcile')
        height=admission['executionHeight']; tag=hex(height); rpc=release['rpc']
        require(rpc('eth_chainId',[])=='0x2648','Wrong chain')
        for k in ('TARGET','CONTROLLER'):
            spec=release[k];release['validate_runtime'](spec,rpc('eth_getCode',[spec['address'],tag]))
        t=release['read_state'](release['TARGET'],height); c=release['read_state'](release['CONTROLLER'],height)
        expected=journal['expectedPostconditions']; require(t=={'owner':expected['owner'],'parameter':'10'},'Target postcondition mismatch')
        require(c=={'authority':release['AUTHORITY'],'target':release['TARGET']['address'],'targetCodeHash':release['TARGET_HASH'],'admittedKeySha256':release['KEY_HASH'],'policyEpoch':'1','nextNonce':'0','revoked':False,'previouslyAdmitted':True,'controlState':release['CONTROL_STATE']},'Controller postcondition mismatch')
        # Independently compute the target commitment using Solidity ABI via Cast.
        actual=release['call'](release['CONTROLLER']['address'],'targetState()',height)
        encoded=cast('abi-encode','f(address,bytes32,address,uint256)',release['TARGET']['address'],release['TARGET_HASH'],release['CONTROLLER']['address'],'10')
        require(actual.lower()==release['keccak'](encoded),'Target state commitment mismatch')
        require(rpc('eth_getBlockByNumber',[tag,False])['hash']==receipt['blockHash'] and rpc('eth_chainId',[])=='0x2648','Receipt anchor changed')
        result={'result':'PASS','trust':'rpc-observation','transactionHash':tx_hash,'reviewSha256':journal['reviewSha256'],'planSha256':journal['planSha256'],'ownershipMigrated':True,'protectedExecutionVerified':False,'targetState':actual,'target':t,'controller':c,'nativeAdmission':admission,'transactionsBroadcast':0}
        save(dest/'summary.json',result);print(json.dumps(result,indent=2));print('[PASS] Migration receipt, exact event, state and native admission verified')
    finally:
        reader.seal();print('Evidence:',dest)


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('mode',choices=['preflight','broadcast','verify']);p.add_argument('directory',type=Path);p.add_argument('transaction',nargs='?');a=p.parse_args()
    directory=a.directory.resolve(strict=True);require(directory.is_dir(),'Expected review directory')
    require((a.transaction is not None)==(a.mode=='verify'),'Transaction hash required only for verify')
    release=runpy.run_path(str(CONTRACTS/'script/verification/verify-foundry-release.py'))
    release['source_check']();release['check_manifest'](load(release['MANIFEST']))
    deploy=runpy.run_path(str(CONTRACTS/'script/deploy/diana-deploy.py'))
    require(deploy['native_matches'](release['NATIVE'],release['DEPLOYER']),'Native/EVM executor mismatch')
    if a.mode=='verify':
        verify(directory,release,a.transaction);return
    # Refuse alternate signer-related environment inputs. Foundry prompts for the encrypted keystore.
    for key in ('ETH_PRIVATE_KEY','ETH_PASSWORD','ETH_KEYSTORE','ETH_MNEMONIC','ETH_KEYSTORE_ACCOUNT','ETH_FROM','CAST_ASYNC','ETH_RPC_HEADERS'):
        require(not os.environ.get(key),'Unset alternate Foundry input '+key)
    attempt=directory/'migration-execution'
    require(not attempt.exists() and not attempt.is_symlink(),'Existing migration attempt: reconcile; never retry automatically')
    if a.mode=='broadcast':
        require(sys.stdin.isatty() and sys.stdout.isatty(),'Interactive terminal required')
        require(not command('git','status','--porcelain'),'Commit reviewed source before broadcast')
        require('--data' in cast('send','--help') and '--async' in cast('send','--help'),'Unsupported Cast send interface')
    # Preserve fresh preflights independently. No output is overwritten.
    import tempfile
    work=Path(tempfile.mkdtemp(prefix='migration-preflight-',dir=directory))
    prepared,endorsement,tx=fresh_plan(directory,work/'plan.json',release)
    # A simulation read budget is not the transaction gas limit.
    request={k:v for k,v in tx.items() if k!='gas'}|{'maxFeePerGas':hex(FEE),'maxPriorityFeePerGas':hex(TIP)}
    estimate=quantity(cast_rpc('eth_estimateGas',json.dumps(request,separators=(',',':'))))
    gas=(estimate*130+99)//100
    require(0<gas<=MAX_GAS,'Gas estimate outside migration budget')
    nonce=nonce_of(tx['from']);w=check_current_window(tx,release['NATIVE'],gas)
    journal={'schema':'vigiver-local-migration-attempt-v1','transaction':tx,'reviewSha256':prepared['plan']['reviewSha256'],'planSha256':prepared['planSha256'],'expectedPostconditions':prepared['plan']['expectedPostconditions'],'nonce':nonce,'gasEstimate':estimate,'gasLimit':gas,'maxFeePerGas':FEE,'priorityFeePerGas':TIP,'window':w,'endorsement':endorsement,'irreversibleWithinV1':True}
    save(work/'preflight.json',journal);print(json.dumps(journal,indent=2));print('Evidence:',work)
    if a.mode=='preflight':
        print('[PASS] Scoped admission and fresh migration simulation; zero signatures or broadcasts');return
    require(input('IRREVERSIBLE within v1. Type MIGRATE FOUNDRY V1 to authorize one send: ')=='MIGRATE FOUNDRY V1','Cancelled')
    require(cast('wallet','address','--account',ACCOUNT).lower()==tx['from'],'Wrong encrypted keystore owner')
    # Recheck after the human approval and key-address prompt.
    require(nonce_of(tx['from'])==nonce,'Nonce changed')
    now=check_current_window(tx,release['NATIVE'],gas)
    require(quantity(now['opened_height'])==quantity(w['opened_height']) and quantity(now['expiry_height'])==quantity(w['expiry_height']),'Window changed')
    # Repeat the exact state comparison and simulation after approval, without
    # a second endorsement signature. Fail if any reviewed state changed.
    final=work/'final-plan.json'
    subprocess.run(['bun','core/authorization/ownership-migration.cli.ts','--prepare',str(directory/'evidence.json'),str(directory/'review.json'),str(final)],cwd=ROOT,check=True,timeout=150)
    final_plan=load(final)
    require(validate_plan(final_plan,endorsement,release)==tx,'Operation changed')
    require(nonce_of(tx['from'])==nonce,'Nonce changed after final simulation')
    now=check_current_window(tx,release['NATIVE'],gas)
    require(quantity(now['opened_height'])==quantity(w['opened_height']) and quantity(now['expiry_height'])==quantity(w['expiry_height']),'Window changed after final simulation')
    journal['planSha256']=final_plan['planSha256'];journal['window']=now
    attempt.mkdir(mode=0o700);save(attempt/'journal.json',journal);save(attempt/'plan.json',final_plan)
    print('One broadcast requested. On any error reconcile journal; do not repeat.',flush=True)
    h=command(*send_args(tx,gas,nonce),timeout=120).lower()
    require(HASH.fullmatch(h),'Ambiguous send output; reconcile journal')
    save(attempt/'transaction-hash.json',{'transactionHash':h});print('Transaction hash:',h);print('Run verify separately after inclusion.')


if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,TypeError,OSError,subprocess.SubprocessError,RuntimeError) as exc:
        raise SystemExit('[STOP] '+str(exc)) from exc
