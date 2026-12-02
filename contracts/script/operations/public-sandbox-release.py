#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Read-only Foundry public sandbox deployment preparation and verification."""
import argparse
import hashlib
import json
import re
import runpy
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RPC = 'https://evm-testnet.qore.host'
ARTIFACT = ROOT / 'out/PublicResilienceSandbox.sol/PublicResilienceSandbox.json'
TARGET_ARTIFACT = ROOT / 'out/ReversibleAdministrativeTarget.sol/ReversibleAdministrativeTarget.json'
FEE = 250_000_000_000
TIP = 12_500_000_000


def require(ok, message):
    if not ok:
        raise ValueError(message)


def command(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True, timeout=60).strip()


def cast(*args):
    return command('cast', *args)


def rpc(method, *params):
    require(method in {'eth_chainId','eth_estimateGas','eth_getBalance','eth_getTransactionCount','eth_getTransactionByHash','eth_getTransactionReceipt','eth_getBlockByNumber','eth_getCode'}, 'Unsupported RPC method')
    value = cast('rpc', method, *params, '--rpc-url', RPC)
    return value if re.fullmatch(r'0x[0-9a-fA-F]+', value) else json.loads(value)


def address(value):
    require(isinstance(value, str) and re.fullmatch(r'0x[0-9a-fA-F]{40}', value), 'Invalid address')
    return value.lower()


def hex_bytes(value):
    require(isinstance(value,str) and re.fullmatch(r'0x(?:[0-9a-fA-F]{2})+',value), 'Invalid bytecode')
    return value.lower()


def quantity(value):
    require(isinstance(value,str) and re.fullmatch(r'0x[0-9a-fA-F]+|[0-9]+',value), 'Invalid quantity')
    return int(value,16 if value.startswith('0x') else 10)


def artifacts():
    version = command('forge','--version')
    require('1.10.0' in version and '083e22994195d6a7e3ad3104d0b57f478c9b9062' in version,'Unexpected Foundry version')
    subprocess.run(['forge','build'],cwd=ROOT,check=True)
    hub=json.loads(ARTIFACT.read_text()); target=json.loads(TARGET_ARTIFACT.read_text())
    require(not hub['deployedBytecode'].get('immutableReferences'),'Unexpected hub immutable layout')
    return hub,target


def prepare(deployer,hub):
    deployer=address(deployer)
    require(rpc('eth_chainId')=='0x2648','Wrong chain')
    init=hex_bytes(hub['bytecode']['object'])
    request={'from':deployer,'data':init,'value':'0x0','maxFeePerGas':hex(FEE),'maxPriorityFeePerGas':hex(TIP)}
    estimate=quantity(rpc('eth_estimateGas',json.dumps(request,separators=(',',':'))))
    gas=(estimate*130+99)//100
    require(0<estimate<=gas<=10_000_000,'Invalid deployment gas estimate')
    maximum=gas*FEE
    require(quantity(rpc('eth_getBalance',deployer,'latest'))>=maximum,'Insufficient EVM balance')
    nonce=quantity(rpc('eth_getTransactionCount',deployer,'latest'))
    require(nonce==quantity(rpc('eth_getTransactionCount',deployer,'pending')),'Pending transaction; reconcile first')
    return {'chainId':9800,'deployer':deployer,'creationKeccak256':cast('keccak',init),'gasEstimate':estimate,'gasLimitWithMargin':gas,'feeCapWei':str(FEE),'priorityCapWei':str(TIP),'requiredWindowUqor':(maximum+10**12-1)//10**12,'nonce':nonce,'transactionsBroadcast':0}


def validate_window(w,required):
    require(w['found'] is True and w['live'] is True and w['native_only'] is False,'No live EVM window')
    require(quantity(w['remaining_blocks'])>=100,'Window lifetime insufficient')
    require(quantity(w['max_txs'])==1 and quantity(w['used_txs'])==0 and quantity(w['remaining_txs'])==1,'Expected single unused transaction')
    require(w['allowed_targets']==[],'Contract creation requires an unrestricted destination window')
    cap=quantity(w['max_value'])
    require(quantity(w['used_value'])==0 and quantity(w['remaining_value'])==cap and cap>=required,'Insufficient or consumed fee budget')


def native_matches(native,deployer):
    helpers=runpy.run_path(str(ROOT/'script/deploy/diana-deploy.py'))
    require(helpers['native_matches'](native,deployer),'Native address does not match EVM sender')


def verify(tx_hash,native,output,hub,target):
    require(re.fullmatch(r'0x[0-9a-f]{64}',tx_hash),'Invalid transaction hash')
    require(not output.exists() and not output.is_symlink(),'Refusing to overwrite evidence')
    require(rpc('eth_chainId')=='0x2648','Wrong chain')
    tx=rpc('eth_getTransactionByHash',tx_hash); receipt=rpc('eth_getTransactionReceipt',tx_hash)
    require(tx and receipt and tx['hash']==receipt['transactionHash']==tx_hash,'Missing or mismatched receipt')
    sender=address(tx['from']);native_matches(native,sender)
    require(address(receipt['from'])==sender and tx['to'] is None and receipt['to'] is None and receipt['status']=='0x1','Not successful contract creation')
    require(quantity(tx['chainId'])==9800 and quantity(tx['value'])==0 and tx['input'].lower()==hex_bytes(hub['bytecode']['object']),'Unexpected creation payload')
    addr=address(receipt['contractAddress']);tag=receipt['blockNumber']
    block=rpc('eth_getBlockByNumber',tag,'false')
    require(block['hash']==tx['blockHash']==receipt['blockHash'] and block['number']==tx['blockNumber']==tag,'Creation anchor mismatch')
    runtime=hex_bytes(hub['deployedBytecode']['object'])
    require(hex_bytes(rpc('eth_getCode',addr,tag))==runtime and hex_bytes(rpc('eth_getCode',addr,'latest'))==runtime,'Hub runtime mismatch')
    require(rpc('eth_getBlockByNumber',tag,'false')['hash']==block['hash'],'Creation anchor changed')
    # Keep the existing native admission verifier and raw observations separate.
    evidence=output.with_suffix('.native-evidence');evidence.mkdir(mode=0o700)
    verifier=runpy.run_path(str(ROOT/'script/verification/verify-diana-automatic-window.py'))
    reader=verifier['EvidenceReader'](evidence)
    try:
        admission=verifier['verify'](reader,tx_hash,native)
        (evidence/'summary.json').write_text(json.dumps(admission,indent=2)+'\n')
    finally:
        reader.seal()
    report={'schema':'vigiver-public-sandbox-release-v1','chainId':9800,'address':addr,'sourceRevision':command('git','rev-parse','HEAD'),'deploymentSender':sender,'transactionHash':tx_hash,'blockNumber':str(quantity(tag)),'blockHash':block['hash'],'runtimeKeccak256':cast('keccak',runtime),'runtimeSha256':'0x'+hashlib.sha256(bytes.fromhex(runtime[2:])).hexdigest(),'hubAbi':hub['abi'],'targetAbi':target['abi'],'targetRuntimeTemplate':target['deployedBytecode']['object'],'targetImmutableReferences':target['deployedBytecode'].get('immutableReferences',{}),'nativeAdmission':admission,'trust':'rpc-observation','transactionsBroadcast':0}
    with output.open('x') as out:json.dump(report,out,indent=2);out.write('\n')
    print(json.dumps({'address':addr,'transactionHash':tx_hash,'manifest':str(output),'nativeEvidence':str(evidence)},indent=2))
    print('[PASS] Public sandbox creation and native admission verified')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest='mode',required=True)
    sub.add_parser('prepare').add_argument('deployer')
    pre=sub.add_parser('preflight');pre.add_argument('deployer');pre.add_argument('native')
    ver=sub.add_parser('verify');ver.add_argument('transaction');ver.add_argument('native');ver.add_argument('output',type=Path)
    args=parser.parse_args()
    require(not command('git','status','--porcelain','--untracked-files=no'),'Commit reviewed tracked source first')
    require(not command('git','ls-files','--others','--exclude-standard','--','src/sandbox','script/deploy/DeployPublicResilienceSandbox.s.sol'),'Untracked sandbox source')
    hub,target=artifacts()
    if args.mode=='verify':verify(args.transaction,args.native,args.output,hub,target);return
    report=prepare(args.deployer,hub)
    if args.mode=='preflight':
        native_matches(args.native,report['deployer'])
        raw=command('curl','--fail','--silent','--show-error','--connect-timeout','10','--max-time','20','--max-filesize','131072','https://api-testnet.qore.host/qorechain/pqc/v1/evm_window/'+args.native)
        window=json.loads(raw);validate_window(window,report['requiredWindowUqor']);report['nativeWindow']=window
    print(json.dumps(report,indent=2));print('[PASS] Read-only deployment '+args.mode)


if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,TypeError,OSError,subprocess.SubprocessError) as exc:raise SystemExit('[STOP] '+str(exc)) from exc
