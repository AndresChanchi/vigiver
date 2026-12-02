import tempfile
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
    def test_bad_address(self):
        with self.assertRaises(ValueError):p.address('0xnull')

if __name__=='__main__':unittest.main()
