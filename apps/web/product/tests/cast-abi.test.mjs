// SPDX-License-Identifier: MIT OR Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {executeData,toHex} from '../src/sandbox-wire.ts';
import selectors from '../src/selectors.generated.json';
const sig='execute((uint256,address,address,address,address,uint8,uint256,uint256,bytes32,bytes32,uint256,uint256,uint64,uint64,bytes32),bytes)';
test('complete protected execute calldata matches Foundry Cast',()=>{const hub='0x'+'11'.repeat(20),user='0x'+'22'.repeat(20),target='0x'+'33'.repeat(20),hash='0x'+'44'.repeat(32);const e={chainId:9800n,controller:hub,authority:user,executor:user,target,action:5n,argument:0n,value:0n,expectedState:hash,keyHash:hash,policyEpoch:1n,nonce:2n,validAfter:10n,validBefore:310n,evidenceHash:hash};const signature=new Uint8Array(4627).fill(17);const tuple='('+Object.values(e).map(String).join(',')+')';const expected=execFileSync('cast',['calldata',sig,tuple,toHex(signature)],{encoding:'utf8',timeout:10000}).trim().toLowerCase();assert.equal(executeData(selectors.execute,e,signature),expected);});
