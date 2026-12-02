#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Compare a local static build to the committed, gateway-verified release."""
import argparse
import json
from pathlib import Path
import publisher

ROOT = Path(__file__).resolve().parents[2]


def check(folder, release):
    publisher.require(release.get('schema') == 'vigiver-irys-testnet-release-v1', 'Invalid release schema')
    publisher.require(release.get('gatewayVerified') is True, 'Release lacks recorded gateway verification')
    publisher.require(release.get('paymentChainId') == 421614, 'Unexpected payment network')
    publisher.require(publisher.valid_item_id(release.get('manifestId')), 'Invalid manifest ID')
    publisher.require(release.get('url') == 'https://gateway.irys.xyz/' + release['manifestId'] + '/', 'Invalid gateway URL')
    expected = []
    for item in release['files']:
        publisher.require(publisher.valid_item_id(item.get('id')), 'Invalid data item ID')
        expected.append({k: item[k] for k in ('path', 'bytes', 'sha256')})
    expected.sort(key=lambda f: f['path'])
    actual = publisher.inventory(folder)
    publisher.require(actual == expected, 'Static build differs from the published release')
    return len(actual), sum(f['bytes'] for f in actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    release = json.loads((ROOT / 'deployments/irys/testnet-v1.json').read_text())
    count, total = check(args.folder, release)
    print(f'[PASS] {count} files / {total} bytes match the published release inventory')
    print(release['url'])


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise SystemExit(f'[STOP] {exc}')
