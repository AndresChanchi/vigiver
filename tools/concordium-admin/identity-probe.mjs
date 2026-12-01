// SPDX-License-Identifier: MIT OR Apache-2.0
// Local, read-only integration probe; no admin entrypoint or keystore access.
import * as CCD from '@concordium/web-sdk';
import {deserializeReceiveReturnValue} from '@concordium/web-sdk/schema';
import {ConcordiumGRPCNodeClient,credentials} from '@concordium/web-sdk/nodejs';
import {isIP} from 'node:net';
import {readIdentity} from '../../core/agent/concordium/identity.mjs';
import {readPolicy} from './read-policy.mjs';
const hostname='grpc.testnet.concordium.com';
const ip=process.env.VIGIVER_CONCORDIUM_RPC_IP;
if(process.release.name!=='node'||process.versions.bun||process.version!=='v26.14.0')throw new Error('Expected native Node.js 26.14.0');
if(ip!==undefined&&isIP(ip)!==4)throw new Error('Invalid explicit IPv4');
const options={'grpc.enable_retries':0,'grpc.service_config_disable_resolution':1};
if(ip){options['grpc.ssl_target_name_override']=hostname;options['grpc.default_authority']=hostname;}
const client=new ConcordiumGRPCNodeClient(ip??hostname,20000,credentials.createSsl(),{timeout:15000,clientOptions:options});
try{const result=await readIdentity({client,sdk:CCD,deserialize:deserializeReceiveReturnValue,read:readPolicy()});console.log(JSON.stringify(result,null,2));console.log('[PASS] Live read-only core identity; no signature or execution authorization.');}catch(error){console.error('[STOP]',error?.code??'LOCAL',error?.message);process.exitCode=1;}
