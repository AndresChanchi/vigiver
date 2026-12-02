# SPDX-License-Identifier: MIT OR Apache-2.0
import hashlib
import json
import tempfile
import importlib.util
import unittest
from pathlib import Path

path=Path(__file__).resolve().parents[1]/'operations'/'diana-migrate.py'
if not path.exists(): path=Path(__file__).with_name('diana-migrate.py')
spec=importlib.util.spec_from_file_location('diana_migrate',path)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
OWNER='0x'+'1'*40; TARGET='0x'+'2'*40; CONTROLLER='0x'+'3'*40
H='0x'+'a'*64; B='0x'+'b'*64; TOP='0x'+'c'*64

class MigrationTests(unittest.TestCase):
    def window(self):
        return dict(found=True,live=True,native_only=False,remaining_blocks='200',max_txs='1',used_txs='0',remaining_txs='1',allowed_targets=[TARGET],max_value=str(m.CAP),used_value='0',remaining_value=str(m.CAP),opened_height='1000',expiry_height='2000')
    def transaction(self):
        return dict(from_=OWNER,to=TARGET,data='0xf2fde38b'+m.word(CONTROLLER),value='0x0',gas='0x30d40') | {'from':OWNER}
    def fixture(self):
        expected=self.transaction();expected.pop('from_')
        journal=dict(transaction=expected,nonce=17,gasLimit=40000,expectedPostconditions={'owner':CONTROLLER})
        tx={'hash':H,'from':OWNER,'to':TARGET,'input':expected['data'],'value':'0x0','chainId':'0x2648','nonce':'0x11','gas':hex(40000),'maxFeePerGas':hex(m.FEE),'maxPriorityFeePerGas':hex(m.TIP),'blockHash':B,'blockNumber':'0x500'}
        receipt={'transactionHash':H,'from':OWNER,'to':TARGET,'status':'0x1','contractAddress':None,'blockHash':B,'blockNumber':'0x500','gasUsed':hex(28517),'effectiveGasPrice':hex(112500000000),'logs':[{'address':TARGET,'topics':[TOP,'0x'+m.word(OWNER),'0x'+m.word(CONTROLLER)],'data':'0x','removed':False,'transactionHash':H,'blockHash':B,'blockNumber':'0x500'}]}
        return tx,receipt,journal
    def test_exact_scoped_window(self):
        self.assertEqual(m.validate_window(self.window(),TARGET,40000,10**18),1000)
    def test_reject_window_mutations(self):
        for k,v in [('found',False),('live',False),('native_only',True),('remaining_blocks','99'),('max_txs','2'),('used_txs','1'),('remaining_txs','0'),('allowed_targets',[]),('allowed_targets',[TARGET,CONTROLLER]),('allowed_targets',[CONTROLLER]),('max_value','99999'),('remaining_value','99999'),('used_value','1'),('opened_height','0'),('expiry_height','999')]:
            with self.subTest(field=k,value=v), self.assertRaises(ValueError):m.validate_window(self.window()|{k:v},TARGET,40000,10**18)
    def test_gas_and_balance(self):
        for gas,balance in [(0,10**18),(200001,10**18),(40000,1)]:
            with self.assertRaises(ValueError):m.validate_window(self.window(),TARGET,gas,balance)
    def test_exact_receipt(self):
        m.validate_receipt(*self.fixture(),H,TOP)
    def test_mutated_transaction(self):
        for k,v in [('from',CONTROLLER),('to',CONTROLLER),('input','0x'),('value','0x1'),('chainId','0x1'),('nonce','0x12'),('gas','0x1'),('maxFeePerGas','0x1'),('maxPriorityFeePerGas','0x1')]:
            tx,r,j=self.fixture();tx[k]=v
            with self.subTest(field=k),self.assertRaises(ValueError):m.validate_receipt(tx,r,j,H,TOP)
    def test_mutated_receipt_or_event(self):
        for path,value in [('status','0x0'),('gasUsed','0x0'),('effectiveGasPrice',hex(m.FEE+1)),('logs',[]),('contractAddress',TARGET),('blockHash',H)]:
            tx,r,j=self.fixture();r[path]=value
            with self.subTest(field=path),self.assertRaises(ValueError):m.validate_receipt(tx,r,j,H,TOP)
        for k,v in [('removed',True),('data','0x00'),('topics',[TOP]),('address',CONTROLLER),('blockNumber','0x1')]:
            tx,r,j=self.fixture();r['logs'][0][k]=v
            with self.subTest(field=k),self.assertRaises(ValueError):m.validate_receipt(tx,r,j,H,TOP)
    def test_plan_binding_and_mutation(self):
        with tempfile.TemporaryDirectory() as d:
            manifest=Path(d)/'manifest.json';manifest.write_text('{}')
            release={'MANIFEST':manifest,'DEPLOYER':OWNER,'TARGET':{'address':TARGET},'CONTROLLER':{'address':CONTROLLER},'KEY_HASH':H,'CONTROL_STATE':B}
            p={'schema':'vigiver-ownership-migration-plan-v1','network':'qorechain-diana','chainId':'9800','manifestSha256':'0x'+hashlib.sha256(manifest.read_bytes()).hexdigest(),'operation':'transferOwnership(address)','transaction':m.expected_tx(release),'executionAuthorized':False,'nativeAdmissionVerified':False,'transactionsBroadcast':0,'irreversibleWithinV1':True,'simulation':{'method':'eth_call','result':'0x','trust':'rpc-observation','gasIsReadBudget':True},'reviewSha256':H,'expectedPostconditions':{'owner':CONTROLLER,'parameter':'10','policyEpoch':'1','nextNonce':'0','revoked':False,'admittedKeyHash':H,'controlState':B}}
            endorsement={'attribution':'operator-endorsed','proposalSignatureVerified':True,'executionAuthorized':False,'reviewSha256':H}
            def prepared(plan):return {'plan':plan,'planSha256':'0x'+hashlib.sha256(json.dumps(plan,separators=(',',':')).encode()).hexdigest()}
            self.assertEqual(m.validate_plan(prepared(p),endorsement,release),p['transaction'])
            for field,value in [('chainId','1'),('executionAuthorized',True),('transaction',p['transaction']|{'to':CONTROLLER}),('reviewSha256',B)]:
                with self.subTest(field=field),self.assertRaises(ValueError):m.validate_plan(prepared(p|{field:value}),endorsement,release)
            with self.assertRaises(ValueError):m.validate_plan(prepared(p),endorsement|{'proposalSignatureVerified':False},release)
            with self.assertRaises(ValueError):m.validate_plan(prepared(p)|{'planSha256':B},endorsement,release)
    def test_journal_never_overwrites(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'journal.json';m.save(p,{'a':1})
            with self.assertRaises(FileExistsError):m.save(p,{'a':2})
            self.assertEqual(m.load(p),{'a':1})
    def test_send_arguments(self):
        _,_,j=self.fixture();args=m.send_args(j['transaction'],40000,17)
        self.assertEqual(args[:3],['cast','send',TARGET]);self.assertEqual(args[args.index('--data')+1],j['transaction']['data']);self.assertEqual(args[args.index('--from')+1],OWNER);self.assertEqual(args[args.index('--account')+1],'vigiver-diana');self.assertEqual(args[args.index('--nonce')+1],'17');self.assertNotIn('--private-key',args);self.assertNotIn('--password',args)

if __name__=='__main__':unittest.main()
