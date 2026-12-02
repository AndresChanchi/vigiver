// SPDX-License-Identifier: MIT OR Apache-2.0
import {readIdentity,verifyCardBytes,fetchCard} from '../../../../core/agent/concordium/identity.mjs';
import {verifySignedEndorsement} from '../../../../core/agent/concordium/endorsement.mjs';
import {prepareOwnerEndorsement} from '../../../../core/agent/owner-endorsement.ts';
import {endorsementEvidenceReader} from '../../../../core/agent/evidence-tools.ts';
export async function verifyIdentity(){const {sdk}=await import('./concordium-sdk.mjs');const {deserializeReceiveReturnValue}=await import('@concordium/web-sdk/schema');const client=new sdk.ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com',20000,{timeout:15000});return readIdentity({client,sdk,deserialize:deserializeReceiveReturnValue});}
export async function verifyPublicCard(){await verifyCardBytes(await fetchCard());return true;}
// The supplied review and source are reconstructed by the same core as the CLI.
// An endorsement of a historical review never endorses a new workspace operation.
export async function verifyEndorsement(bundle,foundryRaw,loadSaved){const {sdk}=await import('./concordium-sdk.mjs');const {deserializeReceiveReturnValue}=await import('@concordium/web-sdk/schema');const client=new sdk.ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com',20000,{timeout:15000});const readCurrent=()=>readIdentity({client,sdk,deserialize:deserializeReceiveReturnValue});return verifySignedEndorsement(bundle,{readCurrent,client,sdk,reader:endorsementEvidenceReader(loadSaved,foundryRaw),prepare:prepareOwnerEndorsement});}
