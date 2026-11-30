// SPDX-License-Identifier: MIT OR Apache-2.0
import {identifyAccountMechanism} from "./account-mechanism.ts";
/** A byte pattern is insufficient to establish key type, signing policy or PQC safety. */
export async function assessCryptographicExposure(input:unknown){
    const mechanism=await identifyAccountMechanism(input);
    const requiredEvidence=["verify-effective-authorization-path","establish-signature-algorithms-and-key-provenance","identify-alternative-privileged-paths","verify-chain-local-enforcement-and-recovery"];
    if(mechanism.pattern==="empty-runtime")requiredEvidence.push("establish-account-type-and-execution-capability");
    if(mechanism.referenceAddress!==null)requiredEvidence.push("verify-chain-support-and-referenced-runtime-and-policy");
    return {schema:"vigiver-cryptographic-exposure-v1" as const,mechanism,exposure:"not-established" as const,postQuantumProtection:"not-established" as const,requiredEvidence};
}
