#!/usr/bin/env python3
"""Vigiver #1599: verify registration, publish exact Agent Card, prepare unsigned update.
No keys, wallet connection, signatures, transactions, auto-push or third-party dependencies.
"""
import argparse, datetime, hashlib, json, pathlib, re, subprocess, sys, time, urllib.request, urllib.error, socket, unittest
from unittest.mock import Mock, patch

BASE='4a15f76f71c65450c9e5b24e9ee7815123a5d050'
OWNER='3a9ZtfSFSGiHYBQG23ZWrNLi6kqpjcJjr49Kbj63utjthDSsLa'
TEST_USER='3Qq3smi99paQ4WUA1Ven3djaquBF5vGEn8RRCPKp2f2cFWEv9P'
CHAIN='ccd:4221332d34e1694168c2a0c0b3fd0f27'
TOKEN='JyP9V5P222uPJ4GzcxG4u'
TOKEN_ADDRESS=f'{CHAIN}/cis-2:{TOKEN}'
TOKEN_ID='1599'
MODULE='0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb'
INITIAL_HASH='b19b4bcb0de1f77653335f5b6668d110785ebb95bb9d74187e1e0a0d9bde9616'
MCP='https://agent-registry-mcp.concordium.com/mcp'
CARD='core/agent/concordium/agent-card.json'
EVIDENCE='core/agent/concordium/registration-observation.json'
DOC='core/agent/concordium/README.md'
TOOL='core/agent/concordium/prepare-agent-card.py'
MAX=2*1024*1024

def require(ok, message):
    if not ok: raise ValueError(message)

def json_bytes(v):
    return (json.dumps(v, ensure_ascii=False, indent=2)+'\n').encode('utf-8')

def sha(b): return hashlib.sha256(b).hexdigest()

def normal_hash(s):
    require(isinstance(s,str) and re.fullmatch(r'(?:0x)?[0-9a-fA-F]{64}',s), 'Missing or invalid metadata hash')
    return s.removeprefix('0x').lower()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl): return None

def open_with_dns_retry(opener, req, timeout=20):
    # Only retry a temporary DNS lookup failure, before an HTTP connection exists.
    # No retry for ambiguous submissions, timeouts, HTTP errors or other failures.
    for attempt in range(3):
        try:
            return opener.open(req, timeout=timeout)
        except urllib.error.URLError as exc:
            reason = exc.reason
            if not isinstance(reason, socket.gaierror) or reason.errno != socket.EAI_AGAIN or attempt == 2:
                raise
            delay = 2 ** attempt
            print(f'[DNS] Temporary resolution failure; retry {attempt + 1}/2 in {delay}s', file=sys.stderr, flush=True)
            time.sleep(delay)

class Registry:
    def __init__(self):
        self.opener=urllib.request.build_opener(NoRedirect())
        self.session=None; self.protocol=None; self.ident=0
        init=self.send('initialize',{'protocolVersion':'2025-03-26','capabilities':{},'clientInfo':{'name':'vigiver-card-preparation','version':'1.0.0'}})
        self.protocol=init['protocolVersion']
        self.send('notifications/initialized',{},notification=True)
    def send(self,method,params,notification=False):
        self.ident+=1
        body={'jsonrpc':'2.0','method':method,'params':params}
        if not notification: body['id']=self.ident
        headers={'Content-Type':'application/json','Accept':'application/json, text/event-stream'}
        if self.session: headers['Mcp-Session-Id']=self.session
        if self.protocol: headers['MCP-Protocol-Version']=self.protocol
        req=urllib.request.Request(MCP,json.dumps(body).encode(),headers,method='POST')
        with open_with_dns_retry(self.opener,req) as res:
            if res.headers.get('Mcp-Session-Id'): self.session=res.headers['Mcp-Session-Id']
            if notification: return None
            if res.headers.get_content_type()=='text/event-stream':
                start=time.monotonic(); total=0; parts=[]; data=None
                while time.monotonic()-start<30:
                    line=res.readline(MAX+1); total+=len(line)
                    require(total<=MAX,'SSE response exceeds limit')
                    if not line: break
                    if line.startswith(b'data:'): parts.append(line[5:].strip())
                    elif not line.strip() and parts:
                        data=json.loads(b'\n'.join(parts)); parts=[]
                        if data.get('id')==self.ident: break
                require(isinstance(data,dict) and data.get('id')==self.ident,'Missing matching MCP response')
            else:
                raw=res.read(MAX+1);require(len(raw)<=MAX,'Response exceeds limit');data=json.loads(raw)
        require(data.get('jsonrpc')=='2.0' and data.get('id')==self.ident and 'error' not in data, f'MCP request failed: {method}')
        return data['result']
    def call(self,name,**args):
        require(name in {'contract_info','agent_of','network_status','build_set_agent_uri','verify_agent_card'},'Tool not permitted')
        require(args.get('network')=='testnet','Only testnet permitted')
        result=self.send('tools/call',{'name':name,'arguments':args})
        print(json.dumps({'tool':name,'result':result},ensure_ascii=False,indent=2),flush=True)
        require(not result.get('isError'),'MCP tool failed: '+name)
        parts=result.get('content',[])
        require(len(parts)==1 and parts[0].get('type')=='text','Unexpected MCP result framing')
        value=json.loads(parts[0]['text']); require(isinstance(value,dict),'Expected object result')
        return value

def validate_registry(v):
    require(v.get('network')=='testnet','Wrong registry network')
    require(v.get('cis8004_contract')=={'index':12802,'subindex':0},'Wrong registry contract')
    require(v.get('cis8004_module_ref')==MODULE,'Registry module changed; review before proceeding')
    require(v.get('cis8_contract')=={'index':12801,'subindex':0},'Unexpected CIS-8 coordinates')

def validate_agent(v):
    # Explicit known service schema. Unexpected schema stops for human review.
    require(v.get('network')=='testnet','Wrong agent network')
    require(str(v.get('token_id'))==TOKEN_ID,'Wrong token id')
    require(v.get('token_address') in (TOKEN,TOKEN_ADDRESS),'Wrong token address')
    require(v.get('owner_account')==OWNER,'Wrong owner account')
    require(isinstance(v.get('status'),str) and v['status'].lower()=='active','Agent inactive or unknown status')
    require(v.get('external_reference') is None,'Unexpected external key binding')
    # agent_of actually returns metadata_hash_hex (confirmed 2026-12-01).
    # Accept the legacy representation only if present and consistent.
    hashes=[normal_hash(v[k]) for k in ('metadata_hash_hex','metadata_hash') if k in v]
    require(hashes and len(set(hashes))==1,'Missing or conflicting metadata hash')
    return hashes[0]

def observe(r):
    registry=r.call('contract_info',network='testnet');validate_registry(registry)
    state=r.call('agent_of',network='testnet',token_id=TOKEN_ID);validate_agent(state)
    return registry,state

def card():
    # Metadata-only card. Do not advertise a dynamic A2A/MCP endpoint or payment service.
    return {
      'type':'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
      'name':'Vigiver',
      'description':'Open-source blockchain security and resilience agent. Investigates public EVM evidence, validates bounded review selections, and supports explicit operator endorsement. Controlled post-quantum intervention is a separate QoreChain Diana workflow. The client is model-independent; no hosted AI or paid analysis service is advertised.',
      'version':'0.1.0',
      'provider':{'organization':'Vigiver (open-source project)','url':'https://github.com/AndresChanchi/vigiver'},
      'supportedInterfaces':[],
      'capabilities':{'streaming':False,'pushNotifications':False,'extensions':[
        {'uri':'https://docs.concordium.com/a2a-extensions/concordium-badge/v1','description':'Concordium CIS-8004 identity; native owner endorsement is separate from model authorship and execution authorization.','required':False,'params':{
          'tokenAddress':TOKEN_ADDRESS,'owner':{'account':f'{CHAIN}:{OWNER}'},
          'contracts':{'cis8004':f'{CHAIN}:12802.0','cis8':f'{CHAIN}:12801.0'},
          'verify':'Resolve tokenAddress via CIS-8004 agent_of; confirm owner, active status and raw card SHA-256 against metadata_hash.',
          'verification':{'service':'Concordium Agent Registry','verifyUrl':f'https://agent-registry-mcp.concordium.com/v1/badge-check/{TOKEN}','mcp':MCP,'docs':'https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html'}
        }}]},
      'defaultInputModes':['text/plain','application/json'],'defaultOutputModes':['text/plain','application/json'],
      'skills':[
        {'id':'evm-investigation','name':'EVM evidence investigation','description':'Collect and inspect bounded public EVM observations, with explicit limits on effective permissions.','tags':['evm','evidence','security']},
        {'id':'review-validation','name':'Evidence-backed review','description':'Validate bounded review-path decisions against the original investigation; external chat and user-owned inference are supported by the core.','tags':['review','ai','verification']},
        {'id':'resilience','name':'Post-quantum resilience review','description':'Review the controlled Diana reference and its historical protected execution; live integrated intervention and owner endorsement are separate acceptance gates.','tags':['pqc','qorechain','resilience']}
      ],
      'services':[],'x402Support':False,'active':True,
      'registrations':[{'agentId':1599,'agentRegistry':f'{CHAIN}:12802.0'}],
      'documentationUrl':'https://github.com/AndresChanchi/vigiver/blob/develop/docs/CONCORDIUM_ATTRIBUTION.md'
    }

def check_card(raw):
    require(raw==json_bytes(card()),'Card differs from reviewed deterministic bytes')
    return sha(raw)

def root(): return pathlib.Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip())
def git(repo,*args): return subprocess.check_output(['git',*args],cwd=repo,text=True).strip()
def run(repo,*args): subprocess.run(args,cwd=repo,check=True)
def write_new(repo,path,raw):
    dest=repo/path;dest.parent.mkdir(parents=True,exist_ok=True)
    with dest.open('xb') as out: out.write(raw)

README='''# Vigiver native Concordium testnet identity

CIS-8004 #1599, registry (12802,0), native owner endorsement only.
The registration observation is a dated response from Concordium's hosted MCP
service; it is not an independently authenticated consensus proof. No personal
identity attributes, private keys or wallet exports are used.

`agent-card.json` is a public metadata-only Agent Card, using the documented
Concordium badge extension. It advertises no callable A2A/MCP service or x402
capability. The MCP URL inside the badge is the registry verification service,
not a Vigiver inference endpoint. The document does not claim A2A server
conformance. The declared skills describe the core and reference workflow,
not completion of the integrated live browser workflow.

Publication uses the exact Git commit containing this file, not a mutable
branch URL. The byte hash (including the final newline) must match the public
raw response before building `setAgentURI`. A later Irys release may distribute
the same bytes; changing the anchored URI/card requires a separate owner-approved
update. The card is not a proposal signature and grants no execution authority.

From repository root (no push is automated):

    python3 core/agent/concordium/prepare-agent-card.py --prepare-update
    python3 core/agent/concordium/prepare-agent-card.py --verify

The first command reads chain observations and prepares an unsigned payload.
Do not submit until the owner, testnet registry, exact URI and hash are reviewed.
The second command is for after an explicitly approved wallet transaction.

References:
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/agent-card.html
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html
'''

def prepare():
    repo=root()
    require(git(repo,'rev-parse','HEAD')==BASE,'Expected commit-72 baseline')
    require(git(repo,'branch','--show-current')=='develop','Expected develop')
    require(not git(repo,'diff','--cached','--name-only') and not git(repo,'diff','--name-only'),'Tracked/staged changes present')
    paths=[CARD,EVIDENCE,DOC,TOOL]
    require(all(not (repo/p).exists() for p in paths),'Refusing to overwrite an existing file')
    r=Registry();registry,state=observe(r)
    require(state.get('agent_uri') in (None,''),'Agent already has a URI; do not overwrite')
    require(validate_agent(state)==INITIAL_HASH,'Initial hash differs from reported registration')
    status=r.call('network_status',network='testnet');require(status.get('network')=='testnet','Wrong network status')
    raw=json_bytes(card());digest=check_card(raw)
    observation={'schema':'vigiver-concordium-registration-observation-v1','observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':MCP,'trust':'hosted-mcp-chain-observation-not-independent-consensus-proof','mcpProtocol':r.protocol,'registry':registry,'agent':state,'networkStatusAfterRead':status,'anchorLimitation':'Network status is a separate read, not a proof of the exact agent read block.','cardSha256':digest,'cardAnchored':False}
    write_new(repo,CARD,raw);write_new(repo,EVIDENCE,json_bytes(observation));write_new(repo,DOC,README.encode());write_new(repo,TOOL,pathlib.Path(__file__).read_bytes())
    run(repo,'python3',TOOL,'--self-test')
    run(repo,'git','add','--',*paths)
    require(set(git(repo,'diff','--cached','--name-only').splitlines())==set(paths),'Unexpected staged paths')
    run(repo,'git','diff','--cached','--check');run(repo,'git','diff','--cached','--stat')
    run(repo,'git','commit','-m','docs(identity): prepare Vigiver testnet agent card','-m','Record native CIS-8004 registration via the official MCP service and prepare an immutable-revision metadata document. The card is not yet anchored. No signing or broadcasting.')
    print(json.dumps({'localCommit':git(repo,'rev-parse','HEAD'),'cardSha256':digest,'next':'Review and push manually, then --prepare-update'},indent=2))

def public_card(repo):
    revision=git(repo,'log','-1','--format=%H','--',CARD)
    require(re.fullmatch(r'[0-9a-f]{40}',revision),'Missing committed card revision')
    raw=subprocess.check_output(['git','show',f'{revision}:{CARD}'],cwd=repo)
    digest=check_card(raw)
    require((repo/CARD).read_bytes()==raw,'Working copy differs from committed card')
    url=f'https://raw.githubusercontent.com/AndresChanchi/vigiver/{revision}/{CARD}'
    with open_with_dns_retry(urllib.request.build_opener(NoRedirect()),urllib.request.Request(url,headers={'Accept-Encoding':'identity'})) as response:
        received=response.read(MAX+1)
    require(received==raw,'Public raw file differs; do not anchor')
    return url,digest

def update(verify=False):
    repo=root();url,digest=public_card(repo)
    print(json.dumps({'agentUri':url,'metadataHashHex':digest,'publicBytesMatch':True},indent=2),flush=True)
    r=Registry();_,state=observe(r);current=validate_agent(state)
    if verify:
        require(state.get('agent_uri')==url and current==digest,'On-chain URI or hash mismatch')
        verdict=r.call('verify_agent_card',network='testnet',token_id=TOKEN_ID,fetch=True)
        require(verdict.get('match') is True,'Official card check did not return match=true')
        print('[PASS] Published bytes, observed registry anchor and official card check match. No proposal signature verified.')
        return
    require(state.get('agent_uri') in (None,'') and current==INITIAL_HASH,'Existing anchor changed; review rather than overwrite')
    args={'network':'testnet','token_id':TOKEN_ID,'agent_uri':url,'metadata_hash_hex':digest,'sender':OWNER}
    result=r.call('build_set_agent_uri',**args)
    print(json.dumps({'expected':{'contract':'12802,0','entrypoint':'CIS-8004.setAgentURI','amountCCD':0,**args},'unsignedBuilderResult':result,'signed':False,'broadcast':False},indent=2))
    print('Review exact typed parameter and wallet transaction before any approval. No transaction submitted.')

class Tests(unittest.TestCase):
    def fixture(self): return {'network':'testnet','token_id':TOKEN_ID,'token_id_u64':1599,'token_address':TOKEN,'owner_account':OWNER,'metadata_hash_hex':INITIAL_HASH,'agent_wallet':OWNER,'status':'Active','registered_at':'2026-12-01T18:11:13.311+00:00'}
    def test_card_bytes(self): self.assertEqual(check_card(json_bytes(card())),sha(json_bytes(card())))
    def test_card_mutation(self):
        with self.assertRaises(ValueError): check_card(json_bytes(card())+b' ')
    def test_no_false_service(self):
        c=card();self.assertEqual(c['services'],[]);self.assertEqual(c['supportedInterfaces'],[]);self.assertFalse(c['x402Support'])
    def test_registry(self):
        v={'network':'testnet','cis8004_contract':{'index':12802,'subindex':0},'cis8004_module_ref':MODULE,'cis8_contract':{'index':12801,'subindex':0}}
        validate_registry(v)
        for change in ({'network':'mainnet'},{'cis8004_module_ref':'changed'},{'cis8004_contract':{'index':10082,'subindex':0}}):
            with self.assertRaises(ValueError): validate_registry({**v,**change})
    def test_agent(self): self.assertEqual(validate_agent(self.fixture()),INITIAL_HASH)
    def test_reject_wrong_identity(self):
        for change in ({'owner_account':TEST_USER},{'token_id':1600},{'token_address':'wrong'},{'status':'Revoked'},{'network':'mainnet'},{'external_reference':{}},{'metadata_hash_hex':'bad'},{'metadata_hash':'0x'+'ff'*32}):
            with self.assertRaises(ValueError): validate_agent({**self.fixture(),**change})

    def test_metadata_hash_forms(self):
        v=self.fixture(); v.pop('metadata_hash_hex')
        with self.assertRaises(ValueError): validate_agent(v)
        self.assertEqual(validate_agent({**v,'metadata_hash':'0x'+INITIAL_HASH}),INITIAL_HASH)
        self.assertEqual(validate_agent({**self.fixture(),'metadata_hash':'0x'+INITIAL_HASH}),INITIAL_HASH)
        with self.assertRaises(ValueError): validate_agent({**self.fixture(),'metadata_hash_hex':None})
    def test_dns_retry_then_success(self):
        opener=Mock(); req=object(); response=object()
        opener.open.side_effect=[urllib.error.URLError(socket.gaierror(socket.EAI_AGAIN,'temporary')),response]
        with patch('time.sleep') as sleep:
            self.assertIs(open_with_dns_retry(opener,req),response)
            sleep.assert_called_once_with(1)
        self.assertEqual(opener.open.call_count,2)
    def test_dns_retry_bounded_and_no_other_retry(self):
        opener=Mock(); req=object()
        opener.open.side_effect=urllib.error.URLError(socket.gaierror(socket.EAI_AGAIN,'temporary'))
        with patch('time.sleep') as sleep:
            with self.assertRaises(urllib.error.URLError): open_with_dns_retry(opener,req)
            self.assertEqual(sleep.call_count,2)
        self.assertEqual(opener.open.call_count,3)
        opener.reset_mock(); opener.open.side_effect=urllib.error.URLError(TimeoutError('timeout'))
        with patch('time.sleep') as sleep:
            with self.assertRaises(urllib.error.URLError): open_with_dns_retry(opener,req)
            sleep.assert_not_called()
        self.assertEqual(opener.open.call_count,1)

def main():
    p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group(required=True)
    for name in ('self-test','inspect','prepare','prepare-update','verify'): g.add_argument('--'+name,action='store_true')
    a=p.parse_args()
    if a.self_test:
        result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests));sys.exit(not result.wasSuccessful())
    if a.inspect: observe(Registry());print('[PASS] Registry and active native owner record observed (not independent consensus verification).')
    elif a.prepare: prepare()
    else: update(verify=a.verify)

if __name__=='__main__':
    try: main()
    except (ValueError,KeyError,TypeError,OSError,subprocess.CalledProcessError) as e: sys.exit('[STOP] '+str(e))
