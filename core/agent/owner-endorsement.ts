// SPDX-License-Identifier: MIT OR Apache-2.0
import { runReviewSession, sha256Text, hashPattern, type EvidenceReader, type ReviewPath } from './review-session.ts';

export const CONCORDIUM_TESTNET_REGISTRY = Object.freeze({ index:'12802', subindex:'0' });
export type EndorsementOrigin = 'external-chat' | 'connected-model' | 'deterministic-reference';
const origins: readonly EndorsementOrigin[] = ['external-chat','connected-model','deterministic-reference'];
const maxReviewBytes = 64 * 1024;
function record(input: unknown): Record<string,unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid endorsement input');
    return input as Record<string,unknown>;
}
function hash(input: unknown): string {
    if (typeof input !== 'string' || !hashPattern.test(input)) throw Error('Invalid SHA-256 commitment');
    return input;
}
function identityOf(input: unknown) {
    const v=record(input);
    if (Object.keys(v).length!==5 || v.network!=='testnet' || v.registry!=='12802,0' ||
        typeof v.tokenId!=='string' || !/^(0|[1-9][0-9]{0,19})$/.test(v.tokenId) || BigInt(v.tokenId)>=(1n<<64n) ||
        typeof v.owner!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(v.owner)) throw Error('Invalid testnet identity reference');
    return {network:'testnet' as const,registry:CONCORDIUM_TESTNET_REGISTRY,tokenId:v.tokenId,owner:v.owner,cardSha256:hash(v.cardSha256)};
}

/** Prepare exact UTF-8 message bytes, not a signed endorsement. The caller must
 * separately resolve an active registry record, validate the Agent Card bytes,
 * verify native account credentials and obtain explicit operator approval.
 * Identity inputs are references only; their existence is NOT asserted here. */
export async function prepareOwnerEndorsement(input: unknown, reader: EvidenceReader, identity: unknown, origin: unknown) {
    if (!origins.includes(origin as EndorsementOrigin)) throw Error('Unsupported declared review origin');
    const reference=identityOf(identity);
    const outer=record(input);
    if (Object.keys(outer).length!==2) throw Error('Invalid review envelope');
    const raw=JSON.stringify(outer);
    if (new TextEncoder().encode(raw).length>maxReviewBytes) throw Error('Review exceeds endorsement budget');
    // Detach untrusted input before any await. Reconstruct from the trusted reader.
    const detached=JSON.parse(raw) as Record<string,unknown>;
    const report=record(detached.report);
    const proposal=record(report.proposal);
    const selected=proposal.selectedPaths;
    if (!Array.isArray(selected) || selected.length<1 || selected.length>3 || selected.some(p=>typeof p!=='string')) throw Error('Invalid review selection');
    const paths=selected.slice() as ReviewPath[];
    const rebuilt=await runReviewSession(report.objective,reader,async view=>({tool:!view.evidence?'inspect-evidence':paths[view.selected.length]??'finish'}));
    if (hash(detached.reportSha256)!==rebuilt.reportSha256 || JSON.stringify(report)!==JSON.stringify(rebuilt.report)) throw Error('Review reconstruction mismatch');
    const payload={schema:'vigiver-owner-endorsement-v1' as const,
        purpose:'review-endorsement-only' as const,identity:reference,
        declaredReviewOrigin:origin as EndorsementOrigin,
        reviewSha256:rebuilt.reportSha256,evidenceCommitment:rebuilt.report.evidence.commitment,
        target:rebuilt.report.objective.target,executionAuthorized:false as const};
    const message=JSON.stringify(payload);
    return {payload,message,messageSha256:await sha256Text(message),attribution:'not-established' as const,executionAuthorized:false as const};
}
