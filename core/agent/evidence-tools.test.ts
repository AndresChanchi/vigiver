// SPDX-License-Identifier: MIT OR Apache-2.0
import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {savedEvidenceReader} from './evidence-tools.ts';
import {captureAuthorityReport,serializeAuthorityReport} from '../investigation/integration/authority-report.ts';
import {fixture,TARGET} from '../investigation/evm/authority-fixture.ts';
import {ARBITRUM_SEPOLIA_SOURCE,DEMO_TARGETS} from '../investigation/integration/arbitrum-sepolia.ts';
test('rejects unavailable and malformed saved evidence',async()=>{await assert.rejects(savedEvidenceReader(async()=>{throw Error('missing evidence');})('usdc'),/missing evidence/);await assert.rejects(savedEvidenceReader(async()=>'{')('usdc'));});
test('rejects a report for a different contract even if internally consistent',async()=>{const {reader}=fixture({proxy:true});const value=await captureAuthorityReport(reader,{chainId:421614n,sourceId:ARBITRUM_SEPOLIA_SOURCE,address:TARGET,provider:'official',block:32n});await assert.rejects(savedEvidenceReader(async()=>serializeAuthorityReport(value))('usdc'),/identity mismatch/);});
test('rejects a substituted report at the correct address with a new commitment',async()=>{const target=DEMO_TARGETS[0]!.address;const {reader}=fixture({codes:{[target]:'0x6000'}});const value=await captureAuthorityReport(reader,{chainId:421614n,sourceId:ARBITRUM_SEPOLIA_SOURCE,address:target,provider:'official',block:32n});await assert.rejects(savedEvidenceReader(async()=>serializeAuthorityReport(value))('usdc'),/checkpoint commitment mismatch/);});
