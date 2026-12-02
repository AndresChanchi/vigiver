// SPDX-License-Identifier: MIT OR Apache-2.0
// Irys Ethereum data-item signer: EIP-191, type 3, 65-byte public key/signature.
// The legacy SDK never receives a private key or an Ethers wallet object.
import { Wallet, verifyMessage } from 'ethers';
import { Uploader } from '@irys/upload';
import { Arbitrum } from '@irys/upload-ethereum';
export const NODE = 'https://devnet.irys.xyz';
export const RPC = 'https://sepolia-rollup.arbitrum.io/rpc';
export function dataSigner(wallet) {
    const publicKey = Buffer.from(wallet.signingKey.publicKey.slice(2), 'hex');
    if (publicKey.length !== 65 || publicKey[0] !== 4) throw Error('Unexpected public key');
    return Object.freeze({
        signatureType: 3, signatureLength: 65, ownerLength: 65,
        publicKey,
        async sign(message) {
            const signature = await wallet.signMessage(message);
            if (verifyMessage(message, signature) !== wallet.address) throw Error('Signature recovery mismatch');
            return Buffer.from(signature.slice(2), 'hex');
        }
    });
}
export async function openWallet(json, password) {
    return Wallet.fromEncryptedJson(json, password);
}
// The adapter is intentionally signing-only. Funding remains in Foundry.
export class SigningOnlyArbitrum extends Arbitrum {
    getSigner() { return this.wallet; }
    async createTx() { throw Error('Funding through the SDK is disabled'); }
    async sendTx() { throw Error('Funding through the SDK is disabled'); }
}
export async function createUploader(wallet) {
    const signer = dataSigner(wallet);
    const irys = await Uploader(SigningOnlyArbitrum).withWallet(signer).withRpc(RPC).devnet().timeout(60000);
    if (irys.getSigner() !== signer || irys.address.toLowerCase() !== wallet.address.toLowerCase() ||
        irys.token !== 'arbitrum' || new URL(irys.url).origin !== NODE) throw Error('Unexpected SDK signer or network');
    return irys;
}
