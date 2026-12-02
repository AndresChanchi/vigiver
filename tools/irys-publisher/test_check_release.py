import tempfile
import unittest
from pathlib import Path
from publisher import inventory
from check_release import check


class ReleaseComparisonTests(unittest.TestCase):
    def test_exact_inventory_and_mutation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'assets').mkdir()
            (root / 'index.html').write_text('index')
            (root / 'assets/a.js').write_text('script')
            item_id = '1' * 32
            release = {'schema': 'vigiver-irys-testnet-release-v1',
                       'gatewayVerified': True, 'paymentChainId': 421614,
                       'manifestId': item_id, 'url': 'https://gateway.irys.xyz/' + item_id + '/',
                       'files': [dict(f, id=item_id) for f in inventory(root)]}
            self.assertEqual(check(root, release), (2, 11))
            (root / 'assets/a.js').write_text('tampered')
            with self.assertRaisesRegex(ValueError, 'differs'):
                check(root, release)

    def test_unverified_release_rejected(self):
        with self.assertRaisesRegex(ValueError, 'verification'):
            check(Path('/not-read'), {'schema': 'vigiver-irys-testnet-release-v1', 'gatewayVerified': False})
