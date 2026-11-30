// SPDX-License-Identifier: MIT OR Apache-2.0
import type {EvmStorageReadPort} from "../evm/http-evm-reader.ts";
import {verifyObservationEvidence} from "../evm/observation-integrity.ts";
import {observeProxy,requireAnchor} from "../evm/proxy-observation.ts";
import {observeAdministrativeProbes} from "../evm/administrative-probes.ts";
/** Derive only from the live bounded reader, not caller-supplied classifications. */
export async function reviewExternalControl(reader:EvmStorageReadPort,input:unknown){
    const target=await verifyObservationEvidence(input),o=target.observation;
    const proxy=await observeProxy(reader,target);
    const probes=await observeAdministrativeProbes(reader,target);
    await requireAnchor(reader,o);
    const signals=proxy.slots.filter(x=>x.kind==="address");
    const unresolved=proxy.slots.some(x=>!["zero","address"].includes(x.kind));
    const roleAddresses=[...(o.ownerProbe.result.kind==="returned-address"?[{role:"owner",address:o.ownerProbe.result.address}]:[]),...probes.filter(x=>x.kind==="address"&&x.name!=="implementation").map(x=>({role:x.name,address:x.address!}))];
    const implementationCandidates=signals.filter(x=>!x.name.endsWith("admin"));
    const distinctImplementations=new Set(implementationCandidates.map(x=>x.address));
    const conflicting=distinctImplementations.size>1||implementationCandidates.some(x=>x.address===o.address)||proxy.references.some(x=>x.observation.runtime.bytes===0);
    const structure=conflicting?"ambiguous-reference-signals":signals.length?"proxy-slot-signals":unresolved?"slot-evidence-incomplete":"no-known-slot-signals";
    const reviewPaths=["verify-deployed-runtime-and-source","identify-all-privileged-paths","establish-authority-and-key-policy","evaluate-native-or-chain-local-pqc-enforcement"];
    if(signals.length)reviewPaths.push("review-proxy-delegation-and-upgrade-authority");
    if(roleAddresses.length)reviewPaths.push("review-role-control-and-transfer-mechanisms");
    reviewPaths.push("evaluate-redeployment-or-migration-if-no-safe-path");
    return {schema:"vigiver-external-control-review-v1" as const,trust:"rpc-observation" as const,targetEvidenceHash:target.evidenceHash,address:o.address,proxy,probes,structure,roleAddresses,reviewPaths,permissionSemantics:"unverified" as const,mitigation:"requires-further-review" as const,executionAuthorized:false as const};
}
