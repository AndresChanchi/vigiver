// SPDX-License-Identifier: MIT OR Apache-2.0
// Irys @irys/bundles@0.0.3 DataItem.id = Base58(SHA-256(rawSignature)).
import { createHash } from 'node:crypto';
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function encodeId(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw Error('Expected a 32-byte digest');
    let value = BigInt('0x' + Buffer.from(bytes).toString('hex'));
    let result = '';
    while (value > 0n) { result = ALPHABET[Number(value % 58n)] + result; value /= 58n; }
    let zeroes = 0;
    while (zeroes < bytes.length && bytes[zeroes] === 0) zeroes++;
    return '1'.repeat(zeroes) + result;
}
export function matchesItemId(id, signature) {
    return typeof id === 'string' && signature instanceof Uint8Array && signature.length === 65 &&
        id === encodeId(createHash('sha256').update(signature).digest());
}
