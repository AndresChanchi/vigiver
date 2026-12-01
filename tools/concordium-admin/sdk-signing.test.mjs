// SPDX-License-Identifier: MIT OR Apache-2.0
// SDK compatibility smoke test only. No real account, RPC or broadcast.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import * as CCD from '@concordium/web-sdk';

test('SDK 11.1.1 signs the update payload and computes a local transaction hash', async () => {
    const sender = CCD.AccountAddress.fromBuffer(randomBytes(32));
    const signer = CCD.buildAccountSigner(randomBytes(32).toString('hex'));
    const uri = Buffer.from('https://raw.githubusercontent.com/AndresChanchi/vigiver/b0e492976c52825ca7e60f2502416cff0c3ac08b/core/agent/concordium/agent-card.json');
    const length = Buffer.alloc(4); length.writeUInt32LE(uri.length);
    const bytes = Buffer.concat([Buffer.from('083f0600000000000001','hex'),length,uri,
        Buffer.from([1]),Buffer.from('ac2fb970680e728c10b9edeaebd5c1f2415957bdebb71967261170942ce369b3','hex')]);
    assert.equal(bytes.length,181);
    const tx = {header:{sender,nonce:CCD.SequenceNumber.create(1n),expiry:CCD.TransactionExpiry.futureMinutes(5)},
        type:CCD.AccountTransactionType.Update,payload:{address:CCD.ContractAddress.create(12802n,0n),
        receiveName:CCD.ReceiveName.fromString('CIS-8004.setAgentURI'),amount:CCD.CcdAmount.zero(),
        message:CCD.Parameter.fromHexString(bytes.toString('hex')),maxContractExecutionEnergy:CCD.Energy.create(30000n)}};
    const proof = await CCD.signMessage(sender,'vigiver-sdk-offline-smoke-test',signer);
    assert.match(proof[0][0],/^[a-f0-9]{128}$/i);
    const signature = await CCD.signTransaction(tx,signer);
    assert.match(signature[0][0],/^[a-f0-9]{128}$/i);
    const hash = CCD.getAccountTransactionHash(tx,signature);
    assert.match(hash,/^[a-f0-9]{64}$/);
    assert.equal(CCD.TransactionHash.toHexString(CCD.TransactionHash.fromHexString(hash)),hash);
    assert.equal(CCD.getAccountTransactionHash(tx,signature),hash);
    // This synthetic sender is not a chain account. No credential-ownership claim.
});
