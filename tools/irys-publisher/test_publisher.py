import tempfile
import json
import sys
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
import publisher as p

class ReleaseTests(unittest.TestCase):
    def test_inventory_and_mutation(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)/'build';d.mkdir();(d/'assets').mkdir();(d/'index.html').write_text('hello');(d/'assets/a.js').write_text('test')
            files=p.inventory(d)
            p.write_new(p.meta(d),{'schema':'vigiver-static-build-v1','sourceRevision':'a'*40,'totalBytes':9,'files':files})
            self.assertEqual(p.checked(d)['files'],files)
            (d/'assets/a.js').write_text('evil')
            with self.assertRaises(ValueError):p.checked(d)
    def test_reject_secret(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp);(d/'index.html').write_text('hello');(d/'.env').write_text('secret')
            with self.assertRaises(ValueError):p.inventory(d)
    def test_budget_includes_manifest_and_overhead(self):
        total,reserve=p.budget([{'path':'index.html','bytes':100}],lambda n:n)
        self.assertGreater(total,4196);self.assertGreaterEqual(reserve*100,total*125)
    def test_wrong_chain_fails_before_receiver(self):
        with patch.object(p,'rpc',return_value='0x1'),patch.object(p,'http') as h:
            with self.assertRaises(ValueError):p.check_network()
            h.assert_not_called()
    def test_receiver_change_rejected(self):
        with patch.object(p,'rpc',return_value=hex(p.CHAIN)),patch.object(p,'http',return_value={'addresses':{'arbitrum':'0x'+'1'*40}}):
            with self.assertRaises(ValueError):p.check_network()
    def test_exclusive_journal(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Path(tmp)/'j';p.write_new(j,{'state':'pending'})
            with self.assertRaises(FileExistsError):p.write_new(j,{'state':'new'})
    def test_http_403_identifies_endpoint_and_method(self):
        response=subprocess.CompletedProcess([],0,b'forbidden\n403\ntext/plain\n'+p.RPC.encode(),b'')
        with patch.object(p.subprocess,'run',return_value=response) as run:
            with self.assertRaisesRegex(ValueError,r'POST .*eth_chainId.*HTTP 403'):
                p.rpc('eth_chainId')
            args,kwargs=run.call_args
            self.assertIn('@-',args[0]);self.assertIn(b'eth_chainId',kwargs['input'])
            self.assertNotIn('--location',args[0])
            self.assertNotIn('--retry',args[0])
    def test_curl_json_success(self):
        response=subprocess.CompletedProcess([],0,b'123\n200\napplication/json\n'+p.NODE.encode(),b'')
        with patch.object(p.subprocess,'run',return_value=response):
            self.assertEqual(p.price(10),123)
    def test_gateway_metadata_and_bound(self):
        response=subprocess.CompletedProcess([],0,b'hello\n200\ntext/html; charset=utf-8\nhttps://gateway.irys.xyz/id/',b'')
        with patch.object(p.subprocess,'run',return_value=response):
            self.assertEqual(p.curl_request(p.NODE,limit=5,redirects=True),(b'hello','text/html'))
            with self.assertRaises(ValueError):p.curl_request(p.NODE,limit=4,redirects=True)
    def test_base58_item_ids(self):
        self.assertTrue(p.valid_item_id('1'*32))
        self.assertTrue(p.valid_item_id('1'*31+'2'))
        self.assertTrue(p.valid_item_id('JEKNVnkbo3jma5nREBBJCDoXFVeKkD56V3xKrvRmWxFG'))
        for bad in ('1'*31,'1'*33,'z'*44,'0'*43,'_'*43,'A'*45,None):
            self.assertFalse(p.valid_item_id(bad),bad)
    def test_native_node_resolution(self):
        info={'node':p.NODE_VERSION,'bun':None,'release':'node','path':sys.executable}
        with patch.object(p,'command',return_value=json.dumps(info)) as probe:
            self.assertEqual(p.node_runtime(),sys.executable)
            self.assertEqual(probe.call_args.args[:5],('mise','exec','node@'+p.NODE_VERSION,'--','node'))
    def test_reject_bun_shim_and_wrong_node(self):
        info={'node':p.NODE_VERSION,'bun':None,'release':'node','path':sys.executable}
        for change in ({'bun':'1.4.5'},{'node':'22.16.0'},{'release':'bun'},{'path':'node'}):
            with patch.object(p,'command',return_value=json.dumps(dict(info,**change))):
                with self.assertRaises(ValueError):p.node_runtime()
    def test_failed_offline_selftest_blocks_upload_before_prompt(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(p,'checked'), patch.object(p,'node_selftest',side_effect=subprocess.CalledProcessError(1,['node','--test'])), patch.object(p,'prepare') as prepare, patch.object(p.getpass,'getpass') as password, patch('builtins.input') as confirm:
            with self.assertRaises(subprocess.CalledProcessError):p.upload(Path(tmp)/'build','0x'+'1'*40,100)
            prepare.assert_not_called();password.assert_not_called();confirm.assert_not_called()
    def test_selftest_uses_resolved_executable(self):
        with patch.object(p,'node_runtime',return_value=sys.executable),patch.object(p.subprocess,'run') as run:
            self.assertEqual(p.node_selftest(),sys.executable)
            self.assertEqual(run.call_args.args[0],[sys.executable,'--test','test_item_id.mjs','test_signer.mjs'])
            self.assertEqual(run.call_args.kwargs['stdin'],subprocess.DEVNULL)
            self.assertTrue(run.call_args.kwargs['check'])
    def test_bad_address(self):
        with self.assertRaises(ValueError):p.address('0xnull')

if __name__=='__main__':unittest.main()
