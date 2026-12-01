# SPDX-License-Identifier: MIT OR Apache-2.0
import copy
import runpy
import unittest
from pathlib import Path

m = runpy.run_path(str(Path(__file__).parents[1] / 'deploy/diana-deploy.py'))


class AdmissionTests(unittest.TestCase):
    def setUp(self):
        self.window = dict(found=True, live=True, remaining_blocks='100', max_txs='1', used_txs='0', remaining_txs='1', max_value='1000000', used_value='0', remaining_value='1000000', native_only=False, allowed_targets=[])

    def test_budget(self):
        self.assertEqual(m['max_budget'](223953)[1], 72785)
        self.assertEqual(m['max_budget'](1916959)[1], 623012)

    def test_address_binding(self):
        a = 'qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k'
        evm = '0x09E5bBaa835e19646957F4D08aBE73eA7f5BA26A'
        self.assertTrue(m['native_matches'](a, evm))
        self.assertFalse(m['native_matches'](a[:-1]+'q', evm))
        self.assertFalse(m['native_matches'](a, '0x'+'00'*20))

    def test_valid_window(self):
        self.assertEqual(m['validate_window'](self.window, 1000000, 223953, 10**18), 72785)

    def test_rejections(self):
        for key, value in [('live', False), ('remaining_blocks', '99'), ('used_txs', '1'), ('remaining_txs', '0'), ('max_value', '999999'), ('used_value', '1'), ('native_only', True), ('allowed_targets', ['0x'+'11'*20])]:
            with self.subTest(key=key):
                w = copy.deepcopy(self.window)
                w[key] = value
                with self.assertRaises(ValueError):
                    m['validate_window'](w, 1000000, 223953, 10**18)

    def test_insufficient_balance(self):
        with self.assertRaises(ValueError):
            m['validate_window'](self.window, 1000000, 223953, 1)
