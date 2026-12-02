// SPDX-License-Identifier: MIT OR Apache-2.0
import {savedEvidenceReader, type SavedLoader} from './evidence-tools.ts';
import {assessDianaHistory} from '../investigation/integration/diana-assessment.ts';
import type {AuthorityReport} from '../investigation/integration/authority-report.ts';
import {objectiveOf, isSavedDemoId, type DemoId} from './review-session.ts';
import {createAnalysisContext} from './chat-context.ts';

/** Project verified public observations, excluding repeated raw bytecode.
 * Full original evidence remains available independently. Saved mode only. */
export async function savedChatContext(target: DemoId, load: SavedLoader) {
    const objective = objectiveOf({target,goal:'review-administrative-protection'});
    if (!isSavedDemoId(objective.target)) {
        throw Error('Unsupported saved target');
    }
    const raw = await load(objective.target);
    const reader = savedEvidenceReader(async id => {
        if (id !== objective.target) throw Error('Context target mismatch');
        return raw;
    });
    // Verify before projecting any information into a chat context.
    await reader(target);
    const parsed = JSON.parse(raw);
    let findings: unknown;
    if (target === 'diana-reference') {
        findings = await assessDianaHistory(parsed);
    } else {
        const report = (parsed as {report: AuthorityReport}).report;
        const {graph, exposure, proposal} = report.review;
        const {review} = graph;
        findings = {
            provider: report.provider, trust: report.trust, chainId: graph.chainId,
            sourceId: graph.sourceId, target: graph.target, block: graph.block,
            graphScope: graph.scope, permissionSemantics: graph.permissionSemantics,
            nodes: graph.nodes.map(({observation: o, evidenceHash}) => ({
                address: o.address, evidenceHash,
                runtime: {bytes:o.runtime.bytes, sha256:o.runtime.sha256},
                ownerProbe:o.ownerProbe,
            })),
            edges: graph.edges,
            controlReview: {proxySlots: review.proxy.slots, probes: review.probes,
                structure: review.structure, roleAddresses: review.roleAddresses,
                mitigation: review.mitigation},
            exposure, proposal,
            fullEvidence: 'Raw runtime and repeated observations omitted; export original evidence separately for byte-level reproduction.',
        };
    }
    return {packet:await createAnalysisContext(objective, reader, findings), reader};
}
