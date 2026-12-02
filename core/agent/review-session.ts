// SPDX-License-Identifier: MIT OR Apache-2.0
// Planner output is untrusted. Only trusted application adapters read evidence.
export const SAVED_DEMO_IDS = [
    'usdc',
    'weth',
    'uniswap-v3-factory',
    'diana-reference',
] as const;

export type SavedDemoId = typeof SAVED_DEMO_IDS[number];

export const DEMO_IDS = [
    ...SAVED_DEMO_IDS,
    'diana-foundry',
] as const;

export function isSavedDemoId(value: unknown): value is SavedDemoId {
    return typeof value === 'string'
        && SAVED_DEMO_IDS.some(id => id === value);
}
export type DemoId = typeof DEMO_IDS[number];
export type Objective = Readonly<{target: DemoId; goal: 'review-administrative-protection'}>;
export const REVIEW_PATHS = ['role-transfer-review','upgrade-authority-review','replacement-or-migration-review','reference-history-review','ownership-migration-review','protected-operation-review'] as const;
export type ReviewPath = typeof REVIEW_PATHS[number];
export type Evidence = Readonly<{target: DemoId; commitment: string; scope: 'historical-reference' | 'external-read-only' | 'controlled-testnet'; sourceMode: 'saved' | 'fresh'; paths: readonly ReviewPath[]}>;
export type Tool = 'inspect-evidence' | ReviewPath | 'finish';
export type SessionView = Readonly<{objective: Objective; evidence: Evidence | null; selected: readonly ReviewPath[]; allowedTools: readonly Tool[]; remainingSteps: number}>;
export type Planner = (view: SessionView, signal: AbortSignal) => Promise<unknown>;
export type EvidenceReader = (target: DemoId) => Promise<unknown>;
export const hashPattern = /^0x[0-9a-f]{64}$/;
function object(input: unknown): Record<string, unknown> {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw Error('Invalid agent input');
    return input as Record<string, unknown>;
}
export function objectiveOf(input: unknown): Objective {
    const v = object(input);
    if (Object.keys(v).length !== 2 || !DEMO_IDS.includes(v.target as DemoId) || v.goal !== 'review-administrative-protection') throw Error('Unsupported objective');
    return Object.freeze({target: v.target as DemoId, goal: v.goal});
}
function evidenceOf(input: unknown, target: DemoId): Evidence {
    const v = object(input);
    const reference = target === 'diana-reference';
    if (target==='diana-foundry') {
        if(Object.keys(v).length!==5||v.target!==target||typeof v.commitment!=='string'||!hashPattern.test(v.commitment)||v.scope!=='controlled-testnet'||v.sourceMode!=='fresh'||!Array.isArray(v.paths)||v.paths.length!==1||!['ownership-migration-review','protected-operation-review'].includes(v.paths[0]))throw Error('Evidence boundary mismatch');
        return Object.freeze({target,commitment:v.commitment,scope:'controlled-testnet',sourceMode:'fresh',paths:Object.freeze([...v.paths])}) as Evidence;
    }
    if (Object.keys(v).length !== 5 || v.target !== target || typeof v.commitment !== 'string' || !hashPattern.test(v.commitment) || v.scope !== (reference ? 'historical-reference' : 'external-read-only') || !['saved','fresh'].includes(v.sourceMode as string) || !Array.isArray(v.paths) || v.paths.length<1 || v.paths.length>3 || new Set(v.paths).size!==v.paths.length || v.paths.some(p=>!REVIEW_PATHS.includes(p)) || (reference ? v.sourceMode!=='saved'||v.paths.length!==1||v.paths[0]!=='reference-history-review' : v.paths.some(p=>['reference-history-review','ownership-migration-review','protected-operation-review'].includes(p))||!v.paths.includes('replacement-or-migration-review'))) throw Error('Evidence boundary mismatch');
    return Object.freeze({target, commitment: v.commitment, scope: v.scope, sourceMode:v.sourceMode, paths:Object.freeze([...v.paths])}) as Evidence;
}
function toolOf(input: unknown): Tool {
    const v = object(input);
    if (Object.keys(v).length !== 1 || !['inspect-evidence',...REVIEW_PATHS,'finish'].includes(v.tool as string)) throw Error('Unsupported tool');
    return v.tool as Tool;
}
export async function sha256Text(value: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return '0x' + Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,'0')).join('');
}
async function planWithDeadline(planner: Planner, view: SessionView): Promise<unknown> {
    const abort=new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([Promise.resolve().then(() => planner(view,abort.signal)), new Promise<never>((_, reject) => {timer=setTimeout(() => {abort.abort();reject(Error('Planner deadline exceeded'));}, 5000);})]); }
    finally {if(timer !== undefined) clearTimeout(timer);}
}
export function prepareReview(e: Evidence, selected: readonly ReviewPath[]) {
    if(e.target==='diana-foundry')return {schema:'vigiver-agent-review-proposal-v1' as const,target:e.target,evidenceCommitment:e.commitment,scope:e.scope,status:'controlled-testnet-review',selectedPaths:[...selected],unreviewedPaths:e.paths.filter(p=>!selected.includes(p)),requiredChecks:['refresh-current-state','verify-current-authority-and-key','review-exact-operation','simulate-and-obtain-user-authorization','verify-postconditions'],attribution:'not-established' as const,executionAuthorized:false as const};
    const reference = e.target === 'diana-reference';
    return {schema:'vigiver-agent-review-proposal-v1' as const, target:e.target, evidenceCommitment:e.commitment, scope:e.scope, status:reference?'historical-demonstration-only':'investigation-required', selectedPaths:[...selected], unreviewedPaths:e.paths.filter(p=>!selected.includes(p)), requiredChecks:reference?['refresh-current-state','verify-current-authority-and-key','select-disposable-controlled-target','review-exact-operation','simulate-and-obtain-user-authorization','verify-postconditions']:['verify-runtime-and-permission-semantics','establish-authorities-and-bypasses','verify-chain-local-pqc-enforcement','evaluate-safe-migration','simulate-and-obtain-user-authorization','verify-postconditions'], attribution:'not-established' as const, executionAuthorized:false as const};
}
/** Inspect once, select one to three available review paths, finish once. No signing or writes. */
export async function runReviewSession(input: unknown, reader: EvidenceReader, planner: Planner) {
    const objective = objectiveOf(input);
    let evidence: Evidence | undefined;
    const selected: ReviewPath[] = [];
    const tools: Tool[] = [];
    for(let step=0;step<5;step++) {
        const allowedTools: Tool[]=evidence?[...evidence.paths.filter(p=>!selected.includes(p)),...(selected.length?['finish' as const]:[])]:['inspect-evidence'];
        const view = Object.freeze({objective,evidence:evidence??null,selected:Object.freeze([...selected]),allowedTools:Object.freeze(allowedTools),remainingSteps:5-step});
        const tool = toolOf(await planWithDeadline(planner,view));
        if(!allowedTools.includes(tool))throw Error('Invalid tool transition');
        tools.push(tool);
        if(tool==='inspect-evidence') evidence=evidenceOf(await reader(objective.target),objective.target);
        else if(tool==='finish'&&evidence) {
            const report={schema:'vigiver-agent-review-session-v1' as const,objective,tools,evidence,proposal:prepareReview(evidence,selected)};
            return {report,reportSha256:await sha256Text(JSON.stringify(report))};
        } else selected.push(tool as ReviewPath);
    }
    throw Error('Review session did not finish');
}
/** Reference planner for deterministic demo and regression; not an AI model. */
export const referencePlanner: Planner = async view => ({tool:view.allowedTools[0]});
