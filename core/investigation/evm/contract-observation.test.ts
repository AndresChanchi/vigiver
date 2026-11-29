// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { observeContract, type EvmReadPort } from "./contract-observation.ts";

const TARGET = "0x" + "ab".repeat(20);
const OWNER = "0x" + "cd".repeat(20);
const ZERO = "0x" + "0".repeat(40);
const HASH = "0x" + "12".repeat(32);
const OWNER_WORD = "0x" + "0".repeat(24) + OWNER.slice(2);
const BLOCK = { number: "0x20", hash: HASH, timestamp: "0x100" };
const REQUEST = { chainId: 9800n, address: TARGET, sourceId: "diana-fixture" };

function fixture(overrides: Partial<EvmReadPort> = {}) {
    const calls: unknown[][] = [];
    const reader: EvmReadPort = {
        async chainId() { calls.push(["chainId"]); return "0x2648"; },
        async block(tag) { calls.push(["block", tag]); return { ...BLOCK }; },
        async code(a, tag) { calls.push(["code", a, tag]); return "0x6000"; },
        async call(tx, tag) { calls.push(["call", tx, tag]); return OWNER_WORD; },
        ...overrides,
    };
    return { reader, calls };
}
function hash(data: string | Uint8Array) { return "0x" + createHash("sha256").update(data).digest("hex"); }

test("pins reads to one height and records exact caller and budget", async () => {
    const { reader, calls } = fixture();
    const result = await observeContract(reader, REQUEST);
    assert.deepEqual(calls, [
        ["chainId"], ["block", "latest"], ["code", TARGET, "0x20"],
        ["call", { to: TARGET, from: ZERO, data: "0x8da5cb5b", gas: "0x30d40", value: "0x0" }, "0x20"],
        ["block", "0x20"], ["chainId"],
    ]);
    assert.deepEqual(result.observation.block, { number: "32", hash: HASH, timestamp: "256" });
    assert.equal(result.observation.trust, "rpc-observation");
    assert.deepEqual(result.observation.ownerProbe.result, { kind: "returned-address", address: OWNER, raw: OWNER_WORD });
    assert.equal(result.observation.runtime.sha256, hash(Uint8Array.of(0x60, 0)));
    assert.equal(result.evidenceHash, hash(result.evidenceJson));
    assert.deepEqual(JSON.parse(result.evidenceJson), result.observation);
});

test("same observation produces same exact evidence bytes", async () => {
    const a = await observeContract(fixture().reader, REQUEST);
    const b = await observeContract(fixture().reader, { ...REQUEST, address: "0x" + "AB".repeat(20) });
    assert.equal(a.evidenceJson, b.evidenceJson);
    assert.equal(a.evidenceHash, b.evidenceHash);
});

test("runtime, owner, source and block changes bind different evidence", async () => {
    const base = await observeContract(fixture().reader, REQUEST);
    for (const item of [
        await observeContract(fixture({ code: async () => "0x6001" }).reader, REQUEST),
        await observeContract(fixture({ call: async () => "0x" + "0".repeat(64) }).reader, REQUEST),
        await observeContract(fixture().reader, { ...REQUEST, sourceId: "other" }),
        await observeContract(fixture({ block: async () => ({ ...BLOCK, hash: "0x" + "34".repeat(32) }) }).reader, REQUEST),
    ]) assert.notEqual(item.evidenceHash, base.evidenceHash);
});

test("empty bytecode skips owner probe without labeling account type", async () => {
    const { reader, calls } = fixture({ code: async () => "0x" });
    const { observation } = await observeContract(reader, REQUEST);
    assert.equal(observation.runtime.bytes, 0);
    assert.deepEqual(observation.ownerProbe.result, { kind: "not-probed", reason: "empty-code" });
    assert.equal(calls.some(c => c[0] === "call"), false);
});

test("zero address is not interpreted as renounced ownership", async () => {
    const { observation } = await observeContract(fixture({ call: async () => "0x" + "0".repeat(64) }).reader, REQUEST);
    assert.equal(observation.ownerProbe.result.kind, "returned-zero-address");
});

test("rejects noncanonical ABI words without asserting getter absence", async () => {
    for (const raw of ["0x", OWNER, "0x01" + OWNER_WORD.slice(4), OWNER_WORD + "00"]) {
        const { observation } = await observeContract(fixture({ call: async () => raw }).reader, REQUEST);
        assert.deepEqual(observation.ownerProbe.result, { kind: "noncanonical-return", raw });
    }
});

test("invalid and oversized responses are distinct from ABI mismatch", async () => {
    for (const raw of [null, 42, "0xabc", "0xgg", "0x" + "aa".repeat(4097)]) {
        const { observation } = await observeContract(fixture({ call: async () => raw }).reader, REQUEST);
        assert.deepEqual(observation.ownerProbe.result, { kind: "invalid-response" });
    }
});

test("call failure is unavailable, not absence or proof of no owner", async () => {
    const { observation, evidenceJson } = await observeContract(fixture({ call: async () => { throw new Error("private diagnostic"); } }).reader, REQUEST);
    assert.deepEqual(observation.ownerProbe.result, { kind: "call-unavailable" });
    assert.equal(evidenceJson.includes("private diagnostic"), false);
});

test("wrong chain stops before data collection", async () => {
    const { reader, calls } = fixture({ chainId: async () => "0x66eee" });
    await assert.rejects(observeContract(reader, REQUEST), /Unexpected chain ID/);
    assert.deepEqual(calls, []);
});

test("supports historical height and rejects wrong returned height", async () => {
    const { reader, calls } = fixture();
    await observeContract(reader, { ...REQUEST, block: 32n });
    assert.deepEqual(calls[1], ["block", "0x20"]);
    await assert.rejects(observeContract(reader, { ...REQUEST, block: 31n }), /Unexpected block height/);
});

test("changed hash, height or timestamp invalidates entire observation", async () => {
    for (const modified of [{ hash: "0x" + "34".repeat(32) }, { number: "0x21" }, { timestamp: "0x101" }]) {
        let reads = 0;
        const { reader } = fixture({ block: async () => ++reads === 1 ? BLOCK : { ...BLOCK, ...modified } });
        await assert.rejects(observeContract(reader, REQUEST), /Block changed/);
    }
});

test("changed chain invalidates entire observation", async () => {
    let reads = 0;
    await assert.rejects(observeContract(fixture({ chainId: async () => ++reads === 1 ? "0x2648" : "0x1" }).reader, REQUEST), /Chain changed/);
});

test("malformed quantities, header and bytecode fail closed", async () => {
    for (const reader of [
        fixture({ chainId: async () => "0x02648" }).reader,
        fixture({ block: async () => null }).reader,
        fixture({ block: async () => ({ ...BLOCK, hash: "0x12" }) }).reader,
        fixture({ code: async () => "0x1" }).reader,
        fixture({ code: async () => "0x" + "ab".repeat(131073) }).reader,
    ]) await assert.rejects(observeContract(reader, REQUEST));
});

test("code acquisition failure cannot become empty-code evidence", async () => {
    await assert.rejects(observeContract(fixture({ code: async () => { throw new Error("unavailable"); } }).reader, REQUEST), /unavailable/);
});

test("invalid input stops before RPC access", async () => {
    for (const request of [{ ...REQUEST, address: "0xabc" }, { ...REQUEST, chainId: 0n }, { ...REQUEST, block: -1n }, { ...REQUEST, sourceId: "https://secret.example/token" }]) {
        const { reader, calls } = fixture();
        await assert.rejects(observeContract(reader, request));
        assert.deepEqual(calls, []);
    }
});

test("portable across explicit chain IDs, without assuming Diana or a wallet", async () => {
    const { observation } = await observeContract(fixture({ chainId: async () => "0x66eee" }).reader, { ...REQUEST, chainId: 421614n, sourceId: "arbitrum-fixture" });
    assert.equal(observation.chainId, "421614");
});
