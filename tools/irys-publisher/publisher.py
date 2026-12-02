#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Vigiver Irys Devnet release operator. No network writes except explicit fund/reconcile/upload."""
import argparse
import fcntl
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit

NODE = 'https://devnet.irys.xyz'
RPC = 'https://sepolia-rollup.arbitrum.io/rpc'
CHAIN = 421614
TOKEN = 'arbitrum'
RECEIVER = '0x853758425e953739f5438fd6fd0efe04a477b039'
ACCOUNT = 'vigiver-irys'
NODE_VERSION = '26.14.0'
STATE = Path.home() / '.local/state/vigiver/irys'
HERE = Path(__file__).resolve().parent
ADDRESS = re.compile(r'0x[0-9a-fA-F]{40}\Z')
HASH = re.compile(r'0x[0-9a-fA-F]{64}\Z')
BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

def valid_item_id(value):
    if not isinstance(value, str) or not 32 <= len(value) <= 44:
        return False
    n = 0
    for char in value:
        if char not in BASE58:
            return False
        n = n * 58 + BASE58.index(char)
    leading = len(value) - len(value.lstrip('1'))
    return leading + (n.bit_length() + 7) // 8 == 32
SAFE_PATH = re.compile(r'(?:index\.html|assets/[A-Za-z0-9_.-]+\.(?:js|css|svg))\Z')


def require(ok, why):
    if not ok:
        raise ValueError(why)


def command(*args, cwd=None):
    return subprocess.check_output(args, cwd=cwd, text=True).strip()


def node_runtime():
    # Resolve the actual executable, not a shell alias, shim or Bun's node compatibility mode.
    probe = 'JSON.stringify({node:process.versions.node,bun:process.versions.bun??null,release:process.release.name,path:process.execPath})'
    info = json.loads(command('mise', 'exec', 'node@'+NODE_VERSION, '--', 'node', '-p', probe))
    require(isinstance(info, dict) and info.get('node') == NODE_VERSION and info.get('bun', 'missing') is None and info.get('release') == 'node',
            'Expected native Node.js '+NODE_VERSION+' via mise; Bun compatibility mode is not supported')
    require(isinstance(info.get('path'), str), 'Missing Node executable')
    exe = Path(info['path'])
    require(exe.is_absolute() and exe.is_file() and os.access(exe, os.X_OK), 'Invalid Node executable')
    return str(exe)


def node_selftest():
    node = node_runtime()
    subprocess.run([node, '--test', 'test_item_id.mjs', 'test_signer.mjs'], cwd=HERE,
                   stdin=subprocess.DEVNULL, check=True, timeout=180)
    return node


def integer(v):
    s = str(v)
    require(re.fullmatch(r'0|[1-9][0-9]*', s), 'Invalid atomic integer')
    return int(s)


def quantity(v):
    require(isinstance(v, str) and re.fullmatch(r'0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)', v), 'Invalid RPC quantity')
    return int(v, 16)


def address(v):
    require(isinstance(v, str) and ADDRESS.fullmatch(v), 'Invalid address')
    return v.lower()


def curl_request(url, payload=None, *, limit=2_000_000, redirects=False):
    # Use the same ordinary HTTP client as the successful manual probes.
    # No proxy bypass, credentials, or automatic retries. Payload on stdin.
    require(urlsplit(url).scheme == 'https', 'HTTPS required')
    label = ('POST ' if payload is not None else 'GET ') + url
    if isinstance(payload, dict) and isinstance(payload.get('method'), str):
        label += ' [' + payload['method'] + ']'
    args = ['curl', '-q', '--silent', '--show-error', '--connect-timeout', '10',
            '--max-time', '45', '--proto', '=https', '--max-filesize', str(limit),
            '--header', 'Accept-Encoding: identity',
            '--write-out', '\n%{http_code}\n%{content_type}\n%{url_effective}']
    if redirects:
        args += ['--location', '--max-redirs', '5', '--proto-redir', '=https']
    else:
        args += ['--header', 'Accept: application/json']
    data = None
    if payload is not None:
        args += ['--header', 'Content-Type: application/json', '--data-binary', '@-']
        data = json.dumps(payload, separators=(',', ':')).encode()
    result = subprocess.run([*args, url], input=data, capture_output=True, timeout=50)
    require(result.returncode == 0, f'{label}: curl exit {result.returncode}')
    parts = result.stdout.rsplit(b'\n', 3)
    require(len(parts) == 4, f'{label}: malformed HTTP metadata')
    raw, status, mime, effective = parts
    require(status in (b'200', b'202') if not redirects else status == b'200',
            f'{label}: HTTP {status.decode("ascii", errors="replace")}')
    require(len(raw) <= limit and effective.startswith(b'https://'), f'{label}: invalid response')
    return raw, mime.decode('ascii', errors='replace').split(';', 1)[0].strip().lower()


def http(url, payload=None):
    raw, _ = curl_request(url, payload)
    try:
        return json.loads(raw) if raw.strip() else None
    except (ValueError, UnicodeError) as exc:
        raise ValueError(f'Invalid JSON response from {url}') from exc


def rpc(method, *params):
    result = http(RPC, {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': list(params)})
    require(isinstance(result, dict) and result.get('id') == 1 and result.get('jsonrpc') == '2.0' and 'result' in result and 'error' not in result, 'RPC failed: '+method)
    return result['result']


def check_network():
    require(quantity(rpc('eth_chainId')) == CHAIN, 'Wrong payment chain')
    info = http(NODE+'/info')
    require(address(info['addresses'][TOKEN]) == RECEIVER, 'Irys receiver changed; review before funding')
    return info.get('version')


def loaded(user):
    return integer(http(NODE+'/account/balance/'+TOKEN+'?address='+address(user))['balance'])


def price(size):
    return integer(http(f'{NODE}/price/{TOKEN}/{size}'))


def inventory(folder):
    require(folder.is_dir() and not folder.is_symlink(), 'Build missing')
    files = []
    for p in sorted(folder.rglob('*')):
        require(not p.is_symlink(), 'Symlink not permitted')
        if p.is_dir():
            require(p == folder/'assets', 'Unexpected build directory')
            continue
        rel = p.relative_to(folder).as_posix()
        require(p.is_file() and SAFE_PATH.fullmatch(rel), 'Unexpected build path: '+rel)
        b = p.read_bytes()
        require(0 < len(b) <= 10_000_000, 'Unexpected file size')
        files.append({'path': rel, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
    require(any(f['path'] == 'index.html' for f in files) and 1 < len(files) <= 100, 'Incomplete build')
    return files


def write_new(path, obj):
    with path.open('x', encoding='utf-8') as f:
        json.dump(obj, f, indent=2, sort_keys=True)
        f.write('\n')
        f.flush()
        os.fsync(f.fileno())


def update(path, obj):
    tmp = path.with_suffix('.tmp')
    write_new(tmp, obj)
    os.replace(tmp, path)


def root():
    return Path(command('git', 'rev-parse', '--show-toplevel', cwd=HERE))


def build(folder):
    repo = root()
    require(not folder.exists() and not folder.is_relative_to(repo), 'Choose a new directory outside the repository')
    require(not command('git','status','--porcelain','--untracked-files=all','--','apps/web','core','contracts/deployments',cwd=repo), 'Commit web/core/deployment inputs first')
    rev = command('git','rev-parse','HEAD',cwd=repo)
    subprocess.run(['bun','install','--frozen-lockfile','--ignore-scripts'],cwd=repo/'apps/web',check=True)
    subprocess.run(['bun','run','build','--outDir',str(folder)],cwd=repo/'apps/web',check=True)
    files = inventory(folder)
    record = {'schema':'vigiver-static-build-v1','sourceRevision':rev,'bunVersion':command('bun','--version'),'totalBytes':sum(f['bytes'] for f in files),'files':files}
    write_new(meta(folder), record)
    print(json.dumps(record, indent=2))


def meta(folder):
    return folder.with_name(folder.name+'.build.json')


def checked(folder):
    record = json.loads(meta(folder).read_text())
    require(record['schema']=='vigiver-static-build-v1' and re.fullmatch(r'[0-9a-f]{40}',record['sourceRevision']), 'Invalid build record')
    actual = inventory(folder)
    require(record['files']==actual and record['totalBytes']==sum(f['bytes'] for f in actual), 'Build changed after inventory')
    return record


def manifest(paths):
    return {'manifest':'irys/paths','version':'0.1.0','paths':{p:{'id':i} for p,i in paths.items()},'index':{'path':'index.html'}}


def budget(files, quote):
    # Per-file prices, plus conservative data-item overhead and a manifest.
    # Quote is an estimate, not a protocol guarantee; retain 25% headroom.
    sample = manifest({f['path']:'A'*44 for f in files})
    msize = len(json.dumps(sample,separators=(',',':')).encode())
    total = sum(quote(f['bytes']+2048) for f in files) + quote(msize+2048)
    return total, (total*125+99)//100


def prepare(folder,user):
    record=checked(folder)
    version=check_network()
    balance=loaded(user)
    quote,reserve=budget(record['files'],price)
    need=max(0,reserve-balance)
    wallet=quantity(rpc('eth_getBalance',user,'latest'))
    plan={'node':NODE,'nodeVersion':version,'paymentChainId':CHAIN,'receiver':RECEIVER,'publisher':user,'sourceRevision':record['sourceRevision'],'files':len(record['files']),'bytes':record['totalBytes'],'estimatedStorageWei':quote,'targetCreditWei':reserve,'loadedWei':balance,'depositWei':need,'walletWei':wallet}
    if need:
        gas=quantity(rpc('eth_estimateGas',{'from':user,'to':RECEIVER,'value':hex(need)}))
        gas_price=2*quantity(rpc('eth_gasPrice'))
        gas_limit=(gas*130+99)//100
        plan.update(gasLimit=gas_limit,gasPriceWei=gas_price,maxTotalWei=need+gas_limit*gas_price)
    print(json.dumps(plan,indent=2))
    return plan


def journal(user):
    return STATE/(user+'.fund.json')


def fund(folder,user,cap):
    p=prepare(folder,user)
    if not p['depositWei']:
        print('[PASS] Irys credit sufficient; no transfer')
        return
    j=journal(user)
    require(not j.exists(), 'Existing funding journal; run reconcile, do not fund again')
    require(p['maxTotalWei']<=cap and p['walletWei']>=p['maxTotalWei'], 'Insufficient wallet balance or approved spending cap')
    require(address(command('cast','wallet','address','--account',ACCOUNT))==user, 'Keystore address mismatch')
    require(input('Type FUND to sign and broadcast once: ')=='FUND', 'Cancelled')
    check_network()
    require(loaded(user)==p['loadedWei'], 'Irys balance changed; prepare again')
    require(quantity(rpc('eth_getBalance',user,'latest'))>=p['maxTotalWei'], 'Wallet balance changed')
    nonce=quantity(rpc('eth_getTransactionCount',user,'pending'))
    require(nonce==quantity(rpc('eth_getTransactionCount',user,'latest')), 'Another pending transaction exists')
    raw=command('cast','mktx',RECEIVER,'--value',str(p['depositWei']),'--account',ACCOUNT,'--rpc-url',RPC,'--chain',str(CHAIN),'--nonce',str(nonce),'--gas-limit',str(p['gasLimit']),'--gas-price',str(p['gasPriceWei']),'--legacy')
    require(re.fullmatch(r'0x[0-9a-fA-F]+',raw), 'Unexpected signed transaction output')
    txhash=command('cast','keccak',raw)
    require(HASH.fullmatch(txhash), 'Invalid computed transaction hash')
    # Persist before submission. No retries, even on an ambiguous RPC response.
    entry={'schema':'vigiver-irys-funding-v1','chainId':CHAIN,'sender':user,'receiver':RECEIVER,'amountWei':p['depositWei'],'previousLoadedWei':p['loadedWei'],'nonce':nonce,'transactionHash':txhash,'state':'signed-before-broadcast'}
    write_new(j,entry)
    print('Funding transaction:',txhash,flush=True)
    got=rpc('eth_sendRawTransaction',raw)
    require(isinstance(got,str) and got.lower()==txhash.lower(),'Unexpected broadcast response; reconcile by recorded hash')
    entry['state']='submitted';update(j,entry)
    print('[PASS] Submitted once. Run reconcile after mining.')


def reconcile(user):
    check_network()
    j=journal(user)
    require(j.is_file(), 'No funding journal; no recorded deposit to reconcile')
    entry=json.loads(j.read_text())
    txhash=entry['transactionHash']
    require(HASH.fullmatch(txhash) and entry['sender']==user and entry['receiver']==RECEIVER and entry['chainId']==CHAIN,'Unexpected funding journal')
    tx=rpc('eth_getTransactionByHash',txhash)
    receipt=rpc('eth_getTransactionReceipt',txhash)
    require(tx and receipt,'Transaction not yet observed/mined; do not send another')
    require(tx['hash'].lower()==txhash.lower() and receipt['transactionHash'].lower()==txhash.lower() and tx['blockHash']==receipt['blockHash'] and address(tx['from'])==user and address(tx['to'])==RECEIVER and quantity(tx['value'])==entry['amountWei'] and quantity(tx['nonce'])==entry['nonce'] and tx['input']=='0x' and quantity(receipt['status'])==1,'Funding transaction did not match expected successful transfer')
    current=loaded(user)
    if entry['state']!='credited' and current < entry['previousLoadedWei']+entry['amountWei']:
        # This is Irys's SDK funding-registration endpoint, not a second EVM transfer.
        http(NODE+'/account/balance/'+TOKEN,{'tx_id':txhash})
        current=loaded(user)
    require(current >= entry['previousLoadedWei']+entry['amountWei'] or entry['state']=='credited','Deposit pending credit; run reconcile again, never fund again')
    entry.update(state='credited',receiptBlock=receipt['blockNumber'],observedLoadedWei=current)
    update(j,entry)
    print(json.dumps(entry,indent=2))


def upload(folder,user,cap):
    checked(folder)
    # Prevent a second upload from an ambiguous prior submission.
    run=folder.with_name(folder.name+'.upload.json')
    require(not run.exists(),'Upload journal already exists; inspect it before any repeat')
    # No real key, quote or transmission until the installed SDK passes offline tests.
    node=node_selftest()
    p=prepare(folder,user)
    # The 25% reserve is a funding target, not a mandatory extra deposit.
    require(p['loadedWei']>=p['estimatedStorageWei'] and p['targetCreditWei']<=cap,'Insufficient Irys credit or approved upload cap')
    keyfile=Path.home()/'.foundry/keystores'/ACCOUNT
    require(keyfile.is_file() and not keyfile.is_symlink() and keyfile.stat().st_mode&0o077==0,'Keystore not private')
    require(input('Type UPLOAD to publish this exact public build: ')=='UPLOAD','Cancelled')
    password=getpass.getpass('Keystore password: ')
    try:
        subprocess.run([node,str(HERE/'upload.mjs'),str(folder),str(meta(folder)),user,str(keyfile),str(run),str(cap)],input=password.encode(),check=True)
    finally:
        del password


def verify(folder):
    record=checked(folder)
    journal_path=folder.with_name(folder.name+'.upload.json')
    require(journal_path.is_file(), 'No upload journal; publish successfully before verifying')
    uploaded=json.loads(journal_path.read_text())
    mid=uploaded['manifestId']
    require(uploaded['sourceRevision']==record['sourceRevision'] and valid_item_id(mid),'Manifest missing or wrong release')
    require(uploaded['state']=='uploaded' and set(uploaded['items'])=={f['path'] for f in record['files']},'Incomplete upload')
    require(all(valid_item_id(item.get('id')) for item in uploaded['items'].values()), 'Invalid file data-item ID')
    # Try public gateway candidates; verify every path plus the index URL with a trailing slash.
    def gateway_bytes(url,expected):
        data, mime = curl_request(url, limit=expected['bytes']+1, redirects=True)
        require(len(data)==expected['bytes'] and hashlib.sha256(data).hexdigest()==expected['sha256'],'Gateway content mismatch: '+expected['path'])
        ext=Path(expected['path']).suffix
        require(mime in {'.html':{'text/html'},'.js':{'application/javascript','text/javascript','application/ecmascript'},'.css':{'text/css'},'.svg':{'image/svg+xml'}}[ext],'Incorrect gateway MIME: '+expected['path'])
    for gateway in ('https://gateway.irys.xyz','https://testnet-gateway.irys.xyz'):
        url=gateway+'/'+mid+'/'
        try:
            for f in record['files']:
                gateway_bytes(url+f['path'],f)
            gateway_bytes(url,next(f for f in record['files'] if f['path']=='index.html'))
        except (OSError,ValueError) as e:
            print('Gateway not verified:',gateway,str(e),file=sys.stderr)
            continue
        out={'schema':'vigiver-irys-testnet-release-v1','sourceRevision':record['sourceRevision'],'paymentChainId':CHAIN,'node':NODE,'publisher':uploaded['publisher'],'manifestId':mid,'url':url,'files':[dict(f,id=uploaded['items'][f['path']]['id']) for f in record['files']],'gatewayVerified':True,'browserAcceptance':False}
        dest=folder.with_name(folder.name+'.release.json')
        write_new(dest,out)
        print(json.dumps(out,indent=2));return
    raise ValueError('No gateway verified yet; preserve manifest and rerun verify only')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['build','prepare','fund','reconcile','upload','verify'])
    parser.add_argument('folder',nargs='?')
    parser.add_argument('--address',default=os.environ.get('IRYS_ADDRESS',''))
    parser.add_argument('--max-wei',type=int)
    args=parser.parse_args()
    folder=Path(args.folder).expanduser().resolve() if args.folder else None
    if args.action=='build':
        require(folder is not None,'Build directory required');build(folder);return
    if args.action=='verify':
        require(folder is not None,'Build directory required');verify(folder);return
    user=address(args.address)
    STATE.mkdir(parents=True,exist_ok=True,mode=0o700)
    with (STATE/'operator.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        if args.action=='reconcile': reconcile(user);return
        require(folder is not None,'Build directory required')
        if args.action=='prepare':prepare(folder,user);return
        require(args.max_wei is not None and 0<args.max_wei<=10**15,'Explicit spending cap required (max 0.001 test ETH)')
        if args.action=='fund':fund(folder,user,args.max_wei)
        else:upload(folder,user,args.max_wei)

if __name__=='__main__':
    try: main()
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as e:
        print('[STOP]',str(e),file=sys.stderr);sys.exit(1)
