// SPDX-License-Identifier: MIT OR Apache-2.0
import { observeContract, type EvmReadPort, type ObservationEvidence } from "../evm/contract-observation.ts";

export const DIANA_CHAIN_ID = 9800n;
export const DIANA_SOURCE = "qorechain-diana-public-evm";
export const DIANA_RPC = "https://evm-testnet.qore.host";

export interface HistoricalProbe {
    readonly stage: "target-deployed" | "controller-deployed" | "ownership-migrated" | "protected-executed";
    readonly role: "target" | "controller";
    readonly address: string;
    readonly height: bigint;
    readonly blockHash: string;
    readonly runtimeKeccak256: string;
    readonly expectedOwner: string | null;
    readonly expectedTimestamp: string | null;
}
export interface HistoricalObservation {
    readonly stage: HistoricalProbe["stage"];
    readonly role: HistoricalProbe["role"];
    readonly runtimeKeccak256: string;
    readonly expectedOwner: string | null;
    readonly evidence: ObservationEvidence;
}
export interface DianaObservationBundle {
    readonly schema: "vigiver-diana-authorization-observations-v1";
    readonly trust: "rpc-observation";
    readonly records: readonly HistoricalObservation[];
}

function require(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}
function object(value: unknown): Record<string, unknown> {
    require(typeof value === "object" && value !== null && !Array.isArray(value), "Invalid checkpoint object");
    return value as Record<string, unknown>;
}
function hex(value: unknown, bytes: number): string {
    require(typeof value === "string" && value.length === 2 + bytes * 2 && /^0x[0-9a-f]+$/.test(value), "Invalid checkpoint hex");
    return value;
}
function decimal(value: unknown): string {
    require(typeof value === "string" && /^(0|[1-9][0-9]*)$/.test(value) && value.length <= 78 && BigInt(value) < (1n << 256n), "Invalid checkpoint quantity");
    return value;
}

/** Local checkpoint inputs are reviewed repository artifacts, not agent input. */
export function buildDianaPlan(manifest: unknown, migrationFile: unknown, executionFile: unknown): readonly HistoricalProbe[] {
    const root = object(manifest);
    const network = object(root.network);
    require(root.schema === "vigiver-deployment-manifest-v1" && root.protocol === "vigiver-authorization-v1" &&
        network.evmChainId === 9800 && network.nativeChainId === "qorechain-diana" && network.environment === "testnet", "Unexpected checkpoint network or schema");
    const contracts = object(root.contracts);
    const t = object(contracts.controlledAdministrativeTarget);
    const c = object(contracts.protectedAuthorizationController);
    const config = object(c.configuration);
    const m = object(object(migrationFile).migration);
    const e = object(object(executionFile).execution);
    const target = hex(t.address, 20), controller = hex(c.address, 20);
    const oldOwner = hex(object(t.initialState).owner, 20);
    const targetHash = hex(t.runtimeKeccak256, 32), controllerHash = hex(c.runtimeKeccak256, 32);
    const authority = hex(config.authority, 20);
    const zero = "0x" + "0".repeat(40);
    require(new Set([target, controller, oldOwner, authority, zero]).size === 5, "Unexpected checkpoint roles");
    require(config.target === target && config.targetCodeHash === targetHash, "Controller target mismatch");
    require(m.result === "PASS" && e.result === "PASS" && m.network === "qorechain-diana" && e.network === "qorechain-diana", "Unverified checkpoint records");
    require(m.ownershipMigrated === true && m.runtimeVerified === true && e.runtimeVerified === true && e.allTransitionEventsVerified === true, "Incomplete checkpoint verification");
    require(m.target === target && m.previousOwner === oldOwner && m.newOwner === controller && e.target === target && e.controller === controller && e.owner === controller && e.executor === oldOwner && e.authority === authority, "Checkpoint identity mismatch");
    require(m.parameter === "10" && m.applicationNonce === "0" && m.policyEpoch === "1" && m.revoked === false && e.previousParameter === "10" && e.parameter === "11" && e.previousNonce === "0" && e.applicationNonce === "1" && e.policyEpoch === "1" && e.revoked === false, "Unexpected checkpoint transition");
    require(e.authorityKeyHash === hex(object(c.initialState).admittedKeySha256, 32), "Checkpoint key mismatch");
    const heights = [t, c, m, e].map(record => BigInt(decimal(record.blockNumber)));
    require(heights.every((height, i) => i === 0 || height > heights[i - 1]!), "Checkpoint heights not strictly ordered");
    const stages = ["target-deployed", "controller-deployed", "ownership-migrated", "protected-executed"] as const;
    const anchors = [t, c, m, e];
    const records: HistoricalProbe[] = [];
    for (let i = 0; i < stages.length; i++) {
        const common = { stage: stages[i]!, height: heights[i]!, blockHash: hex(anchors[i]!.blockHash, 32), expectedTimestamp: i === 3 ? decimal(e.blockTimestamp) : null };
        records.push({ ...common, role: "target", address: target, runtimeKeccak256: targetHash, expectedOwner: i < 2 ? oldOwner : controller });
        if (i > 0) records.push({ ...common, role: "controller", address: controller, runtimeKeccak256: controllerHash, expectedOwner: null });
    }
    return records;
}

/** Hashing is injected: the integration CLI uses Foundry's Keccak, not SHA-256. */
export async function collectDianaObservations(reader: EvmReadPort, plan: readonly HistoricalProbe[], runtimeKeccak: (code: string) => string | Promise<string>): Promise<DianaObservationBundle> {
    require(plan.length === 7, "Incomplete historical plan");
    const records: HistoricalObservation[] = [];
    for (const probe of plan) {
        const evidence = await observeContract(reader, { chainId: DIANA_CHAIN_ID, address: probe.address, block: probe.height, sourceId: DIANA_SOURCE });
        const observation = evidence.observation;
        const label = `${probe.stage}/${probe.role}`;
        require(observation.block.hash === probe.blockHash, `Historical block mismatch: ${label}`);
        if (probe.expectedTimestamp !== null) require(observation.block.timestamp === probe.expectedTimestamp, `Historical timestamp mismatch: ${label}`);
        require(observation.runtime.bytes > 0, `Missing runtime: ${label}`);
        const hash = hex(await runtimeKeccak(observation.runtime.code), 32);
        require(hash === probe.runtimeKeccak256, `Runtime commitment mismatch: ${label}`);
        if (probe.expectedOwner !== null) {
            const owner = observation.ownerProbe.result;
            require(owner.kind === "returned-address" && owner.address === probe.expectedOwner, `Historical owner observation mismatch: ${label}`);
        }
        // A controller owner() response has no expected meaning in this workflow.
        records.push({ stage: probe.stage, role: probe.role, runtimeKeccak256: hash, expectedOwner: probe.expectedOwner, evidence });
    }
    return { schema: "vigiver-diana-authorization-observations-v1", trust: "rpc-observation", records };
}

export function serializeDianaBundle(bundle: DianaObservationBundle): string {
    return JSON.stringify(bundle, null, 2) + "\n";
}

export function requireSameBundle(saved: string, observed: DianaObservationBundle): void {
    require(saved === serializeDianaBundle(observed), "Historical bundle differs; preserve existing evidence and investigate");
}
