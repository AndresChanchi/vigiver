import tempfile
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
    def test_bad_address(self):
        with self.assertRaises(ValueError):p.address('0xnull')

if __name__=='__main__':unittest.main()
