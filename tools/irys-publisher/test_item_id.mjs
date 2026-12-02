import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { encodeId, matchesItemId } from './item-id.mjs';
test('Base58 encodes a full 32-byte digest, preserving leading zero bytes',()=>{
    assert.equal(encodeId(Buffer.alloc(32)), '1'.repeat(32));
    const one=Buffer.alloc(32);one[31]=1;
    assert.equal(encodeId(one),'1'.repeat(31)+'2');
    assert.equal(encodeId(Buffer.alloc(32,255)),'JEKNVnkbo3jma5nREBBJCDoXFVeKkD56V3xKrvRmWxFG');
    assert.throws(()=>encodeId(Buffer.alloc(31)));
});
test('ID binds exactly to the SHA-256 of the signature',()=>{
    const signature=Buffer.alloc(65,7);
    const digest=createHash('sha256').update(signature).digest();
    const id=encodeId(digest);
    assert.equal(matchesItemId(id,signature),true);
    assert.equal(matchesItemId(digest.toString('base64url'),signature),false);
    signature[0]^=1;
    assert.equal(matchesItemId(id,signature),false);
});
