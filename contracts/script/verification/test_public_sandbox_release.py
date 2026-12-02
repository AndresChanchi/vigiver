# SPDX-License-Identifier: MIT OR Apache-2.0
import runpy
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / 'operations/public-sandbox-release.py'
if not SCRIPT.exists():
    SCRIPT = Path(__file__).with_name('public-sandbox-release.py')
m = runpy.run_path(str(SCRIPT))

class PublicSandboxReleaseTest(unittest.TestCase):
    def window(self):
        return {'found':True,'live':True,'native_only':False,'remaining_blocks':'100','max_txs':'1','used_txs':'0','remaining_txs':'1','allowed_targets':[],'max_value':'1000000','used_value':'0','remaining_value':'1000000'}

    def test_unused_creation_window(self):
        m['validate_window'](self.window(),1000000)

    def test_rejects_expired_consumed_restricted_or_insufficient_window(self):
        for k,v in [('found',False),('live',False),('native_only',True),('remaining_blocks','99'),('max_txs','2'),('used_txs','1'),('remaining_txs','0'),('allowed_targets',['0x'+'12'*20]),('used_value','1'),('remaining_value','999999')]:
            with self.subTest(field=k),self.assertRaises(ValueError):m['validate_window'](self.window()|{k:v},1000000)
        with self.assertRaises(ValueError):m['validate_window'](self.window(),1000001)

    def test_quantities_and_addresses(self):
        self.assertEqual(m['quantity']('0x2648'),9800)
        self.assertEqual(m['address']('0x'+'AB'*20),'0x'+'ab'*20)
        for v in ['',-1,'-1','0x',True]:
            with self.assertRaises(ValueError):m['quantity'](v)

if __name__=='__main__':unittest.main()
