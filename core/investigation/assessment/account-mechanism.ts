// SPDX-License-Identifier: MIT OR Apache-2.0
import {verifyObservationEvidence} from "../evm/observation-integrity.ts";
export type RuntimePattern="empty-runtime"|"eip7702-format"|"erc1167-format"|"unrecognized-runtime";
export interface AccountMechanism {readonly address:string;readonly evidenceHash:string;readonly pattern:RuntimePattern;readonly referenceAddress:string|null;readonly authorizationPolicy:"unverified";}
/** Exact canonical byte patterns only. Neither chain activation nor semantics follow from a match. */
export async function identifyAccountMechanism(input:unknown):Promise<AccountMechanism>{
    const e=await verifyObservationEvidence(input),o=e.observation,code=o.runtime.code;
    let pattern:RuntimePattern="unrecognized-runtime",referenceAddress:string|null=null;
    const delegation=/^0xef0100([0-9a-f]{40})$/.exec(code);
    const clone=/^0x363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3$/.exec(code);
    if(code==="0x")pattern="empty-runtime";
    else if(delegation){pattern="eip7702-format";referenceAddress="0x"+delegation[1];}
    else if(clone){pattern="erc1167-format";referenceAddress="0x"+clone[1];}
    return {address:o.address,evidenceHash:e.evidenceHash,pattern,referenceAddress,authorizationPolicy:"unverified"};
}
