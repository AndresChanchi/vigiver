import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Wallet, verifyMessage } from 'ethers';
import { dataSigner, openWallet, createUploader } from './signer.mjs';
// Ephemeral test account; no network, upload or funding.
test('Foundry-style keystore without address and EIP-191 data item signer', async()=>{
    const wallet=Wallet.createRandom();
    const password='offline-test-only';
    const json=JSON.parse(await wallet.encrypt(password));
    delete json.address;
    const restored=await openWallet(JSON.stringify(json),Buffer.from(password));
    assert.equal(restored.address,wallet.address);
    const signer=dataSigner(restored), message=Buffer.from('Vigiver offline test');
    assert.equal(signer.publicKey.length,65);
    const signature=await signer.sign(message);
    assert.equal(signature.length,65);
    assert.equal(verifyMessage(message,signature),wallet.address);
    assert.notEqual(verifyMessage(Buffer.from('changed'),signature),wallet.address);
    const irys=await createUploader(restored);
    const tx=irys.createTransaction(message,{tags:[{name:'Content-Type',value:'text/plain'}]});
    await tx.sign();
    assert.match(tx.id,/^[A-Za-z0-9_-]{43}$/);
    assert.equal(await tx.isValid(),true);
    await assert.rejects(irys.tokenConfig.createTx(),/disabled/);
    await assert.rejects(irys.tokenConfig.sendTx(),/disabled/);
});
