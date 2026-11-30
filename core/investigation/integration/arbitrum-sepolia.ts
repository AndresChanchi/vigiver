// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EvmReadPort } from "../evm/contract-observation.ts";
import { collectContractBatch, verifyContractBatch, type ContractBatch } from "../evm/contract-batch.ts";

export const ARBITRUM_SEPOLIA_CHAIN_ID = 421614n;
export const ARBITRUM_SEPOLIA_RPC = "https://sepolia-rollup.arbitrum.io/rpc";
export const ARBITRUM_SEPOLIA_SOURCE = "arbitrum-sepolia-public-evm";
const CIRCLE = "https://developers.circle.com/stablecoins/usdc-contract-addresses";
const UNISWAP = "https://developers.uniswap.org/docs/protocols/v3/deployments/v3-arbitrum-deployments";
export const DEMO_TARGETS = Object.freeze([
    Object.freeze({ id: "usdc", label: "USDC (test token)", address: "0x75faf114eafb1bdbe2f0316df893fd58ce46aa4d", documentation: CIRCLE }),
    Object.freeze({ id: "weth", label: "Wrapped ETH", address: "0x980b62da83eff3d4576c647993b0c1d7faf17c73", documentation: UNISWAP }),
    Object.freeze({ id: "uniswap-v3-factory", label: "Uniswap V3 Factory", address: "0x248ab79bbb9bc29bb72f7cd42f17e054fc40188e", documentation: UNISWAP }),
]);
export interface ArbitrumDemo {
    readonly schema: "vigiver-arbitrum-sepolia-demo-v1";
    readonly scope: "external-read-only";
    readonly network: "arbitrum-sepolia";
    readonly targets: typeof DEMO_TARGETS;
    readonly batch: ContractBatch;
}
function wrap(batch: ContractBatch): ArbitrumDemo {
    if (batch.observations.length !== DEMO_TARGETS.length || batch.observations.some((e,i) => {
        const o=e.observation;
        return o.chainId !== ARBITRUM_SEPOLIA_CHAIN_ID.toString() || o.sourceId !== ARBITRUM_SEPOLIA_SOURCE ||
            o.address !== DEMO_TARGETS[i]!.address || o.runtime.bytes === 0;
    })) throw new Error("Unexpected or missing Arbitrum demo target");
    return {schema:"vigiver-arbitrum-sepolia-demo-v1",scope:"external-read-only",network:"arbitrum-sepolia",targets:DEMO_TARGETS,batch};
}
/** Labels identify documented deployment addresses, not authenticated runtime semantics. */
export async function collectArbitrumDemo(reader: EvmReadPort, block?: bigint): Promise<ArbitrumDemo> {
    return wrap(await collectContractBatch(reader, {chainId:ARBITRUM_SEPOLIA_CHAIN_ID,sourceId:ARBITRUM_SEPOLIA_SOURCE,addresses:DEMO_TARGETS.map(x=>x.address),block}));
}
export async function verifyArbitrumDemo(input: unknown): Promise<ArbitrumDemo> {
    if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Error("Invalid demo evidence");
    const r = input as Record<string,unknown>;
    const rebuilt = wrap(await verifyContractBatch(r.batch));
    if (JSON.stringify(r) !== JSON.stringify(rebuilt)) throw new Error("Demo evidence mismatch");
    return rebuilt;
}
export function serializeArbitrumDemo(report: ArbitrumDemo): string { return JSON.stringify(report,null,2)+"\n"; }
