#!/usr/bin/env python3
# SPDX-License-Identifier: MIT OR Apache-2.0
"""Explicit, staged Foundry deployment. No automatic signing or retry."""
import argparse
import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FORGE = os.environ.get('FORGE', 'forge')
CAST = os.environ.get('CAST', 'cast')
RPC = 'diana'
SCRIPT = 'script/deploy/DeployVigiver.s.sol:DeployVigiver'
TARGET = 'src/authorization/ControlledAdministrativeTarget.sol:ControlledAdministrativeTarget'
CONTROLLER = 'src/authorization/ProtectedAuthorizationController.sol:ProtectedAuthorizationController'
FEE = 250_000_000_000
TIP = 12_500_000_000
MULTIPLIER = 130
ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def command(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True, timeout=60).strip()


def cast(*args):
    return command(CAST, *args)


def public_value(name, pattern):
    value = os.environ.get(name, '')
    require(re.fullmatch(pattern, value), f'Invalid or missing {name}')
    return value


def native_matches(native, evm):
    if not re.fullmatch(r'0x[0-9a-fA-F]{40}', evm):
        return False
    if not native.startswith('qor1') or len(native) != 42:
        return False
    if any(c not in ALPHABET for c in native[4:]):
        return False
    values = [ALPHABET.index(c) for c in native[4:]]
    expanded = [ord(c) >> 5 for c in 'qor'] + [0] + [ord(c) & 31 for c in 'qor']
    chk = 1
    for v in expanded + values:
        top = chk >> 25
        chk = ((chk & 0x1ffffff) << 5) ^ v
        for i, g in enumerate((0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3)):
            if (top >> i) & 1:
                chk ^= g
    n = 0
    for v in values[:-6]:
        n = (n << 5) | v
    return chk == 1 and n.to_bytes(20, 'big').hex() == evm[2:].lower()


def quantity(value):
    if isinstance(value, str):
        return int(value, 16) if value.startswith('0x') else int(value)
    require(type(value) is int, 'Invalid quantity')
    return value


def max_budget(gas):
    require(type(gas) is int and gas > 0, 'Invalid gas estimate')
    wei = ((gas * MULTIPLIER + 99) // 100) * FEE
    return wei, (wei + 10**12 - 1) // 10**12


def validate_window(w, cap, gas, balance):
    wei, uqor = max_budget(gas)
    checks = {
        'Window found': w['found'] is True,
        'Window live': w['live'] is True,
        'Remaining blocks >= 100': quantity(w['remaining_blocks']) >= 100,
        'Single unused transaction': quantity(w['max_txs']) == 1 and quantity(w['used_txs']) == 0 and quantity(w['remaining_txs']) == 1,
        'Expected cap': quantity(w['max_value']) == cap,
        'Unused spending budget': quantity(w['used_value']) == 0 and quantity(w['remaining_value']) == cap,
        'Sufficient window budget': cap >= uqor,
        'Sufficient balance': balance >= wei,
        'Contract creation permitted': w['native_only'] is False and w['allowed_targets'] == [],
    }
    require(all(checks.values()), 'Invalid native window: ' + ', '.join(k for k,v in checks.items() if not v))
    return uqor


def clean_source():
    require(not command('git', 'status', '--porcelain', '--untracked-files=no'), 'Uncommitted tracked changes')
    require(not command('git', 'ls-files', '--others', '--exclude-standard', '--', 'src', 'script/deploy', 'script/helpers'), 'Untracked deployment source')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode', choices=('dry-run', 'broadcast'))
    p.add_argument('stage', choices=('target', 'controller'))
    a = p.parse_args()
    require(os.environ.get('FOUNDRY_PROFILE', 'default') == 'default', 'Use default Foundry profile')
    deployer = public_value('DEPLOYER', r'0x[0-9a-fA-F]{40}')
    authority = public_value('AUTHORITY', r'0x[0-9a-fA-F]{40}')
    key_hash = public_value('AUTHORITY_KEY_HASH', r'0x[0-9a-fA-F]{64}')
    require(deployer.lower() != authority.lower(), 'Distinct deployer and authority required')
    parameter = os.environ.get('INITIAL_PARAMETER', '10')
    require(re.fullmatch(r'0|[1-9][0-9]*', parameter) and int(parameter) < 2**256, 'Invalid initial parameter')
    require(cast('chain-id', '--rpc-url', RPC) == '9800', 'Wrong chain')
    if a.mode == 'broadcast':
        clean_source()
    print('Source revision:', command('git', 'rev-parse', 'HEAD'), flush=True)
    subprocess.run([FORGE, 'build'], cwd=ROOT, check=True)
    runtime = command(FORGE, 'inspect', TARGET, 'deployedBytecode')
    runtime_hash = cast('keccak', runtime)
    args = [deployer, authority, key_hash]
    if a.stage == 'target':
        contract, cap = TARGET, 1_000_000
        entry = 'runTargetDiana(address,address,bytes32,uint256)'
        args += [parameter]
        encoded = cast('abi-encode', 'constructor(address,uint256)', deployer, parameter)
    else:
        contract, cap = CONTROLLER, 2_000_000
        target = public_value('TARGET', r'0x[0-9a-fA-F]{40}')
        require(cast('code', target, '--rpc-url', RPC).lower() == runtime.lower(), 'Wrong target runtime')
        require(cast('call', target, 'owner()(address)', '--rpc-url', RPC).lower() == deployer.lower(), 'Wrong target owner')
        require(cast('call', target, 'parameter()(uint256)', '--rpc-url', RPC) == parameter, 'Wrong target parameter')
        entry = 'runControllerDiana(address,address,bytes32,address,uint256)'
        args += [target, parameter]
        encoded = cast('abi-encode', 'constructor(address,address,bytes32)', authority, target, runtime_hash)
    init = command(FORGE, 'inspect', contract, 'bytecode') + encoded[2:]
    cmd = [FORGE, 'script', SCRIPT, '--sig', entry, *args, '--rpc-url', RPC, '--sender', deployer, '--skip-simulation', '--gas-estimate-multiplier', str(MULTIPLIER), '-vvv']
    print('Creation commitment:', cast('keccak', init), flush=True)
    if a.mode == 'broadcast':
        native = public_value('NATIVE_ACCOUNT', r'qor1[0-9a-z]{38}')
        require(native_matches(native, deployer), 'Native and EVM addresses do not match')
        approval = 'DEPLOY_' + a.stage.upper()
        require(input(f'Type {approval} to broadcast: ') == approval, 'Cancelled')
        request = dict(from_=deployer, data=init, value='0x0', maxFeePerGas=hex(FEE), maxPriorityFeePerGas=hex(TIP))
        request['from'] = request.pop('from_')
        raw = cast('rpc', 'eth_estimateGas', json.dumps(request), '--rpc-url', RPC)
        gas = quantity(json.loads(raw) if raw.startswith('"') else raw)
        balance = quantity(cast('balance', deployer, '--rpc-url', RPC))
        w = json.loads(command('curl', '--fail', '--silent', '--show-error', '--connect-timeout', '10', '--max-time', '20', f'https://api-testnet.qore.host/qorechain/pqc/v1/evm_window/{native}'))
        print(json.dumps(w, indent=2), flush=True)
        print('Conservative maximum budget (uqor):', validate_window(w, cap, gas, balance), flush=True)
        clean_source()
        cmd += ['--account', os.environ.get('KEYSTORE', 'vigiver-diana'), '--gas-price', str(FEE), '--priority-gas-price', str(TIP), '--slow', '--broadcast']
        print('Broadcast requested; reconcile any failure before retrying.', flush=True)
    else:
        print('[READ ONLY] No broadcast.', flush=True)
    subprocess.run(cmd, cwd=ROOT, check=True)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, subprocess.SubprocessError, OSError) as exc:
        raise SystemExit(f'[STOP] {exc}') from exc
