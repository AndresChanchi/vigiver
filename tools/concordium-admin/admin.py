#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Local testnet registry administration; no browser, server or private-key env var."""
import argparse, getpass, hashlib, json, os, pathlib, re, runpy, stat, struct, subprocess, sys

HOME=pathlib.Path.home()
KEY=HOME/'.local/share/vigiver/keystore/concordium-testnet-owner.gpg'
JOURNAL=HOME/'.local/state/vigiver/concordium/anchor-1599.json'
BASE='b0e492976c52825ca7e60f2502416cff0c3ac08b'
URI=f'https://raw.githubusercontent.com/AndresChanchi/vigiver/{BASE}/core/agent/concordium/agent-card.json'
HASH='ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3'
OWNER='3a9ZtfSFSGiHYBQG23ZWrNLi6kqpjcJjr49Kbj63utjthDSsLa'
INITIAL='b19b4bcb0de1f77653335f5b6668d110785ebb95bb9d74187e1e0a0d9bde9616'
EXPECTED='083f06000000000000018600000068747470733a2f2f7261772e67697468756275736572636f6e74656e742e636f6d2f416e647265734368616e6368692f766967697665722f623065343932393736633532383235636137653630663235303234313663666630633361633038622f636f72652f6167656e742f636f6e636f726469756d2f6167656e742d636172642e6a736f6e01ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3'

def require(ok,msg):
    if not ok: raise ValueError(msg)
def root():return pathlib.Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip())
def payload(uri,digest):
    raw=uri.encode('utf8');return (b'\x08'+struct.pack('<Q',1599)+b'\x01'+struct.pack('<I',len(raw))+raw+b'\x01'+bytes.fromhex(digest)).hex()
def self_test():
    assert payload(URI,HASH)==EXPECTED
    assert len(bytes.fromhex(EXPECTED))==181
    assert payload(URI+'x',HASH)!=EXPECTED
    assert payload(URI,'00'*32)!=EXPECTED
    print('[PASS] Four offline parameter checks; no SDK, wallet or network used.')
def plan(repo):
    m=runpy.run_path(str(repo/'core/agent/concordium/prepare-agent-card.py'))
    url,digest=m['public_card'](repo)
    require((url,digest)==(URI,HASH),'Unexpected committed Agent Card; review rather than overwrite')
    _,state=m['observe'](m['Registry']())
    require(state.get('agent_uri') in (None,'') and m['validate_agent'](state)==INITIAL,'Registry anchor changed; use --verify or investigate, do not overwrite')
    return {'owner':OWNER,'agentUri':url,'cardSha256':digest,'parameterHex':payload(url,digest)}
def import_key(existing):
    require(sys.stdin.isatty(),'Interactive terminal required')
    require(not KEY.exists() and not KEY.is_symlink(),'Keystore exists; refusing to overwrite')
    if existing:
        p=pathlib.Path(existing).expanduser().resolve();require(p.is_file() and p.stat().st_size<=128*1024,'Unexpected wallet export file')
        raw=p.read_bytes()
        require(raw.strip().startswith(b'{'),'Expected JSON wallet export; raw key uses --import-key')
        json.loads(raw)
    else:
        secret=getpass.getpass('Owner account signing key (64 hex chars, hidden): ').strip().removeprefix('0x')
        require(re.fullmatch(r'[0-9a-fA-F]{64}',secret),'Expected a 32-byte account signing key, not seed phrase')
        raw=secret.encode('ascii');del secret
    KEY.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    os.chmod(KEY.parent,0o700)
    os.umask(0o077)
    try:
        subprocess.run(['gpg','--no-symkey-cache','--symmetric','--cipher-algo','AES256','--output',str(KEY)],input=raw,check=True)
        os.chmod(KEY,0o600)
    except BaseException:
        print('[STOP] Encryption not completed. Inspect keystore path; no automatic overwrite.',file=sys.stderr);raise
    finally: del raw
    print('Encrypted local keystore:',KEY,'; ownership is checked before transaction signing.')

def main():
    p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group(required=True)
    for name in ('self-test','check','anchor','status','verify','verify-direct','import-key'):g.add_argument('--'+name,action='store_true')
    g.add_argument('--import-export',metavar='EXISTING_JSON_PATH');a=p.parse_args()
    if a.self_test:self_test();return
    if a.import_key or a.import_export:import_key(a.import_export);return
    repo=root();here=pathlib.Path(__file__).resolve().parent
    if a.verify:
        subprocess.run(['python3',str(repo/'core/agent/concordium/prepare-agent-card.py'),'--verify'],check=True,cwd=repo);return
    mode='status' if a.status else 'verify-direct' if a.verify_direct else 'anchor' if a.anchor else 'check'
    if a.status:
        require(JOURNAL.is_file(),'No local submission journal');public=b'{}'
    elif a.verify_direct:public=b'{}'
    else:
        if a.anchor:
            require(not JOURNAL.exists(),'Existing journal; use --status, never resubmit blindly')
            require(KEY.is_file() and not KEY.is_symlink() and (KEY.stat().st_mode&0o077)==0,'Missing or insecure keystore')
        v=plan(repo);public=json.dumps(v).encode()
        if a.anchor:
            print(json.dumps(v,indent=2));print('Testnet (12802,0), setAgentURI, token 1599, 0 CCD, max execution energy 30000 NRG; fees apply.')
            require(sys.stdin.isatty() and input('Type ANCHOR 1599 to authorize one transaction: ')=='ANCHOR 1599','Cancelled')
    subprocess.run(['node',str(here/'anchor.mjs'),mode,str(KEY),str(JOURNAL)],input=public,cwd=here,check=True)
if __name__=='__main__':
    try:main()
    except ValueError as e:sys.exit('[STOP] '+str(e) if not isinstance(e,json.JSONDecodeError) else '[STOP] Invalid wallet export JSON')
    except (OSError,KeyError,subprocess.CalledProcessError,KeyboardInterrupt):sys.exit('[STOP] Operation stopped. Read preceding stage; do not retry an ambiguous submission.')
