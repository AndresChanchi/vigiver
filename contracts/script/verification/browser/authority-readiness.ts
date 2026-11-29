import { enableEvidenceCopy } from "./evidence-copy";

// SPDX-License-Identifier: MIT OR Apache-2.0

import {
    encodeAuthorization,
    frameAuthorization,
    authorizationId,
    type AuthorizationEnvelope
} from "../../../../core/authorization/authorization-v1";

import deployment from "../../../deployments/diana/authorization-v1.json";

const RPC = "https://evm-testnet.qore.host";
const CHAIN = "qorechain-diana";

const NATIVE_AUTHORITY =
    "qor1sh5qnq6rxlhn24cptvfqa5g759mf94gfhzcep9";

const STATUS =
    "0x0000000000000000000000000000000000000a02";

const VERIFY =
    "0x0000000000000000000000000000000000000a01";

const target =
    deployment.contracts.controlledAdministrativeTarget;

const controller =
    deployment.contracts.protectedAuthorizationController;

const authority = controller.configuration.authority;
const executor = target.initialState.owner;
const keyHash = controller.initialState.admittedKeySha256;

const output = document.querySelector<HTMLPreElement>("#output")!;
const button = document.querySelector<HTMLButtonElement>("#run")!;

function log(message: string) {
    output.textContent += message + "\n";
    console.log(message);
}

function require(
    condition: unknown,
    message: string
): asserts condition {
    if (!condition) throw new Error(message);
}

function pass(message: string) {
    log("[PASS] " + message);
}

function hex(bytes: Uint8Array): string {
    return Array.from(
        bytes,
        value => value.toString(16).padStart(2, "0")
    ).join("");
}

function word(value: bigint): string {
    return value.toString(16).padStart(64, "0");
}

function addressWord(address: string): string {
    return address.slice(2).toLowerCase().padStart(64, "0");
}

function bytes(value: string): Uint8Array {
    require(
        /^0x(?:[0-9a-fA-F]{2})*$/.test(value),
        "Invalid hexadecimal representation"
    );

    return Uint8Array.from(
        value.slice(2).match(/../g) ?? [],
        byte => parseInt(byte, 16)
    );
}

function base64(value: string): Uint8Array {
    return Uint8Array.from(
        atob(value),
        character => character.charCodeAt(0)
    );
}

async function sha256(value: Uint8Array): Promise<string> {
    return "0x" + hex(
        new Uint8Array(
            await crypto.subtle.digest("SHA-256", value)
        )
    );
}

function readWord(value: Uint8Array, index: number): bigint {
    return BigInt(
        "0x" + hex(
            value.slice(index * 32, (index + 1) * 32)
        )
    );
}

async function rpc(method: string, params: unknown[] = []) {
    require(
        [
            "eth_chainId",
            "eth_blockNumber",
            "eth_getBlockByNumber",
            "eth_getCode",
            "eth_call"
        ].includes(method),
        "Unsupported read-only RPC method"
    );

    const response = await fetch(RPC, {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method,
            params
        }),
        signal: AbortSignal.timeout(30000)
    });

    require(response.ok, `HTTP ${response.status}`);

    const body = await response.json();

    require(
        body.jsonrpc === "2.0" && body.id === 1,
        "Unexpected RPC response"
    );

    if (body.error) {
        throw new Error(JSON.stringify(body.error));
    }

    require(
        body.result !== undefined && body.result !== null,
        "Missing RPC result"
    );

    return body.result;
}

async function call(
    to: string,
    data: string,
    block: string
): Promise<string> {
    return rpc("eth_call", [
        {to, data, gas: "0x2dc6c0"},
        block
    ]);
}

async function run() {
    const native = (window as any).qorex?.native;

    require(
        native && typeof native.signArbitrary === "function",
        "QoreX native provider unavailable"
    );

    const response = await fetch("./plan.json", {
        cache: "no-store"
    });

    require(response.ok, "Cannot load generated plan");

    const plan = await response.json();

    require(
        deployment.network.evmChainId === 9800 &&
        deployment.network.nativeChainId === CHAIN &&
        await rpc("eth_chainId") === "0x2648",
        "Unexpected network"
    );

    async function assertIdentity() {
        const key = await native.getKey(CHAIN);

        require(
            key.bech32Address === NATIVE_AUTHORITY &&
            key.algo === "secp256k1",
            "Select the original coin-118 authority"
        );
    }

    await native.enable(CHAIN);
    await assertIdentity();

    pass("Native coin-118 authority selected");

    async function registeredKey(
        account: string,
        block: string
    ): Promise<Uint8Array> {
        const raw = bytes(
            await call(
                STATUS,
                plan.statusSelector + addressWord(account),
                block
            )
        );

        require(
            raw.length === 160 + 2592,
            "Unexpected registry response length"
        );

        require(
            readWord(raw, 0) === 1n &&
            readWord(raw, 1) === 1n &&
            readWord(raw, 2) === 128n &&
            readWord(raw, 3) === 1n &&
            readWord(raw, 4) === 2592n,
            "Registered key is not eligible"
        );

        return raw.slice(160);
    }

    async function assertState(height: string) {
        const owner = await call(
            target.address,
            plan.ownerSelector,
            height
        );

        require(
            owner === "0x" + addressWord(executor),
            "Unexpected target owner"
        );

        const parameter = await call(
            target.address,
            plan.parameterSelector,
            height
        );

        require(
            parameter === "0x" + word(10n),
            "Unexpected target parameter"
        );

        for (const check of plan.controllerChecks) {
            const actual = await call(
                controller.address,
                check.data,
                height
            );

            require(
                actual.toLowerCase() === check.expected,
                "Unexpected controller state: " + check.name
            );
        }
    }

    const height = await rpc("eth_blockNumber");

    const block = await rpc(
        "eth_getBlockByNumber",
        [height, false]
    );

    require(block.number === height, "Block mismatch");

    const timestamp = BigInt(block.timestamp);

    require(timestamp > 120n, "Invalid block timestamp");

    const publicKey = await registeredKey(authority, height);

    pass("Registered authority key");

    require(
        await sha256(publicKey) === keyHash,
        "Authority key commitment changed"
    );

    pass("Authority key matches controller commitment");

    for (const contract of [target, controller]) {
        const historicalHeight =
            "0x" + BigInt(contract.blockNumber).toString(16);

        const historicalCode = await rpc("eth_getCode", [
            contract.address,
            historicalHeight
        ]);

        const currentCode = await rpc("eth_getCode", [
            contract.address,
            height
        ]);

        require(
            historicalCode !== "0x" &&
            historicalCode === currentCode,
            "Deployment runtime changed"
        );
    }

    pass("Deployment runtime continuity");

    await assertState(height);

    pass("Target and controller state verified");

    const evidenceHash = await sha256(
        new TextEncoder().encode(
            "vigiver-authority-readiness-v1|" +
            controller.address + "|" + block.hash
        )
    );

    const envelope: AuthorizationEnvelope = {
        chainId: 9800n,
        controller: controller.address,
        authority,
        executor,
        target: target.address,
        action: 1n,
        argument: 11n,
        value: 0n,
        expectedState: plan.expectedState,
        keyHash,
        policyEpoch: 1n,
        nonce: 0n,
        validAfter: timestamp - 120n,
        validBefore: timestamp - 60n,
        evidenceHash
    };

    const message = encodeAuthorization(envelope);
    const framed = frameAuthorization(envelope);
    const id = await authorizationId(envelope);

    require(
        envelope.validBefore < timestamp,
        "Readiness authorization must be expired"
    );

    require(
        await sha256(framed) === id,
        "Authorization ID mismatch"
    );

    log("\n=== EXPIRED READINESS AUTHORIZATION ===");
    log(message);
    log("Authorization ID: " + id);

    require(
        window.confirm(
            "Sign an EXPIRED Vigiver authorization?\n\n" +
            "Diana TESTNET\n" +
            "SET_PARAMETER: 10 to 11\n\n" +
            "Already expired. No transaction will be sent.\n" +
            "Ownership will not change."
        ),
        "Signature cancelled"
    );

    await assertIdentity();

    const signed = await native.signArbitrary(
        CHAIN,
        NATIVE_AUTHORITY,
        message
    );

    await assertIdentity();

    require(
        signed.signatureType === "ml-dsa-87-hybrid" &&
        signed.classical.keyType === "secp256k1" &&
        signed.pq.algorithmId === 1,
        "Unexpected signature format"
    );

    const signature = base64(signed.pq.signature);

    require(
        signature.length === 4627 &&
        base64(signed.classical.signature).length === 64 &&
        base64(signed.classical.publicKey).length === 33,
        "Unexpected hybrid signature lengths"
    );

    pass("QoreX hybrid signature format");

    function dynamic(value: Uint8Array): string {
        const padded = Math.ceil(value.length / 32) * 64;

        return (
            word(BigInt(value.length)) +
            hex(value).padEnd(padded, "0")
        );
    }

    async function verify(
        candidateSignature: Uint8Array,
        candidateMessage: Uint8Array
    ): Promise<boolean> {
        const keyTail = dynamic(publicKey);
        const signatureTail = dynamic(candidateSignature);
        const messageTail = dynamic(candidateMessage);

        const data =
            plan.verifySelector +
            word(96n) +
            word(96n + BigInt(keyTail.length / 2)) +
            word(
                96n +
                BigInt(keyTail.length / 2) +
                BigInt(signatureTail.length / 2)
            ) +
            keyTail +
            signatureTail +
            messageTail;

        require(
            (data.length - 2) / 2 <= 16384,
            "Verification exceeds observed input limit"
        );

        const result = await call(VERIFY, data, height);

        require(
            result === "0x" + word(0n) ||
            result === "0x" + word(1n),
            "Noncanonical verification response"
        );

        return result === "0x" + word(1n);
    }

    const checks: Record<string, boolean> = {};

    async function check(
        name: string,
        expected: boolean,
        candidateSignature: Uint8Array,
        candidateMessage: Uint8Array
    ) {
        const actual = await verify(
            candidateSignature,
            candidateMessage
        );

        require(
            actual === expected,
            "Unexpected verification result: " + name
        );

        checks[name] = actual;

        pass(name);
    }

    await check(
        "Canonical authorization verified",
        true,
        signature,
        framed
    );

    await check(
        "Modified authorization rejected",
        false,
        signature,
        frameAuthorization({...envelope, argument: 12n})
    );

    const modifiedSignature = signature.slice();

    modifiedSignature[0] ^= 1;

    await check(
        "Modified signature rejected",
        false,
        modifiedSignature,
        framed
    );

    await check(
        "Missing signing domain rejected",
        false,
        signature,
        new TextEncoder().encode(message)
    );

    await check(
        "Wrong signing domain rejected",
        false,
        signature,
        new TextEncoder().encode(
            "qorechain-msg-v1|qorechain-vladi|" + message
        )
    );

    const finalHeight = await rpc("eth_blockNumber");

    require(
        await sha256(
            await registeredKey(authority, finalHeight)
        ) === keyHash,
        "Authority key changed during signing"
    );

    await assertState(finalHeight);

    pass("Authority and contract state unchanged after signing");

    const finalBlock = await rpc(
        "eth_getBlockByNumber",
        [height, false]
    );

    require(
        finalBlock.hash === block.hash,
        "Pinned block changed"
    );

    const summary = {
        result: "PASS",
        network: CHAIN,
        authority,
        executor,
        controller: controller.address,
        target: target.address,
        verificationBlock: BigInt(height).toString(),
        verificationBlockHash: block.hash,
        blockTimestamp: timestamp.toString(),
        validAfter: envelope.validAfter.toString(),
        validBefore: envelope.validBefore.toString(),
        expiredAtVerification: true,
        prospectiveTargetState: envelope.expectedState,
        authorizationId: id,
        authorityKeyHash: keyHash,
        signatureType: signed.signatureType,
        publicKeyBytes: publicKey.length,
        pqSignatureBytes: signature.length,
        messageBytes: new TextEncoder().encode(message).length,
        framedBytes: framed.length,
        pqSignatureSha256: await sha256(signature),
        checks,
        signaturesRequested: 1,
        transactionsBroadcast: 0,
        ownershipMigrationPerformed: false
    };

    log("\n=== AUTHORITY READINESS VERIFIED ===");
    log(JSON.stringify(summary, null, 2));

    const evidence = {
        summary,
        canonicalMessage: message,
        framedMessageHex: "0x" + hex(framed),
        publicKeyHex: "0x" + hex(publicKey),
        signature: signed
    };

    const save = document.querySelector<HTMLButtonElement>(
        "#save"
    )!;

    enableEvidenceCopy(save, () => evidence);
}

button.onclick = async () => {
    button.disabled = true;

    try {
        await run();
    } catch (error) {
        log(
            "[STOP] " +
            (error instanceof Error ? error.message : String(error))
        );
    }
};

log("[READY] Probe loaded. No signatures requested.");
