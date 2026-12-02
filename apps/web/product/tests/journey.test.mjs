// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stageOf,failureKey,walletPhase} from '../src/journey.ts';
test('migration stage is derived from observed state including reversal',()=>{assert.equal(stageOf(false,{protectedMode:true}),0);assert.equal(stageOf(true,null),1);assert.equal(stageOf(true,{protectedMode:false}),2);assert.equal(stageOf(true,{protectedMode:true}),3);assert.equal(stageOf(true,{protectedMode:false}),2);});
test('wallet and receipt errors have distinct recoveries',()=>{assert.equal(failureKey('wallet-coin118'),'coinError');assert.equal(failureKey('wallet-account'),'accountError');assert.equal(failureKey('wrong-chain'),'networkError');assert.equal(failureKey('receipt-pending'),'receiptError');assert.equal(failureKey('rpc-budget'),'rpcError');assert.equal(walletPhase('sendWork'),true);assert.equal(walletPhase('receiptWork'),false);});
