import { enableEvidenceCopy, displayValidity } from "./evidence-copy";

// SPDX-License-Identifier: MIT OR Apache-2.0

import {
    encodeAuthorization,
    authorizationId,
    type AuthorizationEnvelope
} from "../../../../core/authorization/authorization-v1";

import deployment from "../../../deployments/diana/authorization-v1.json";

const RPC = "https://evm-testnet.qore.host";
const CHAIN = "qorechain-diana";

const AUTHORITY_NATIVE =
    "qor1sh5qnq6rxlhn24cptvfqa5g759mf94gfhzcep9";

const EXECUTOR_NATIVE =
    "qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k";

const STATUS =
    "0x0000000000000000000000000000000000000a02";

const target = deployment.contracts.controlledAdministrativeTarget;
const controller = deployment.contracts.protectedAuthorizationController;

const authority = controller.configuration.authority;
const executor = target.initialState.owner;
const keyHash = controller.initialState.admittedKeySha256;

const output = document.querySelector<HTMLPreElement>("#output")!;
const runButton = document.querySelector<HTMLButtonElement>("#run")!;
const saveButton = document.querySelector<HTMLButtonElement>("#save")!;

const migrationButton = document.createElement("button");

migrationButton.textContent = "Migrate ownership — coin-60";
migrationButton.disabled = true;

runButton.after(migrationButton);

runButton.textContent = "Simulate authorization — coin-118";

document.title = "Vigiver — Ownership Migration";

document.querySelector("h1")!.textContent =
    "Vigiver — Ownership Migration";

const paragraphs = document.querySelectorAll("p");

paragraphs[0].textContent =
    "QoreChain Diana testnet";

paragraphs[1].textContent =
    "First simulate PQC authorization. Then explicitly approve " +
    "irreversible ownership migration.";

const evidence: Record<string, unknown> = {};

let plan: any;
let simulatedUntil: bigint | null = null;
let submissionAttempted = false;
let submittedHash: string | null = null;

function require(
    condition: unknown,
    message: string
): asserts condition {
    if (!condition) throw new Error(message);
}

function log(message: string) {
    output.textContent += message + "\n";
    console.log(message);
}

function pass(message: string) {
    log("[PASS] " + message);
}

function word(value: bigint): string {
    require(
        value >= 0n && value < (1n << 256n),
        "Invalid ABI word"
    );

    return value.toString(16).padStart(64, "0");
}

function addressWord(address: string): string {
    require(
        /^0x[0-9a-fA-F]{40}$/.test(address),
        "Invalid address"
    );

    return address.slice(2).toLowerCase().padStart(64, "0");
}

function hex(value: Uint8Array): string {
    return Array.from(
        value,
        byte => byte.toString(16).padStart(2, "0")
    ).join("");
}

function bytes(value: string): Uint8Array {
    require(
        /^0x(?:[0-9a-fA-F]{2})*$/.test(value),
        "Invalid hex representation"
    );

    return Uint8Array.from(
        value.slice(2).match(/../g) ?? [],
        byte => parseInt(byte, 16)
    );
}

function base64(value: string): Uint8Array {
    return Uint8Array.from(
        atob(value),
        char => char.charCodeAt(0)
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

function equal(actual: string, expected: string): boolean {
    return (
        typeof actual === "string" &&
        actual.toLowerCase() === expected.toLowerCase()
    );
}

async function rpc(
    method: string,
    params: unknown[] = [],
    expectedError?: string
): Promise<any> {
    require(
        [
            "eth_chainId",
            "eth_blockNumber",
            "eth_getBlockByNumber",
            "eth_getCode",
            "eth_call",
            "eth_estimateGas",
            "eth_gasPrice",
            "eth_getBalance",
            "eth_getTransactionByHash",
            "eth_getTransactionReceipt"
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
        "Invalid RPC envelope"
    );

    if (expectedError !== undefined) {
        require(
            body.error,
            "Expected contract rejection, received success"
        );

        const data =
            typeof body.error.data === "string"
                ? body.error.data
                : body.error.data?.data;

        require(
            equal(data, expectedError),
            "Unexpected rejection: " +
                JSON.stringify(body.error)
        );

        return data;
    }

    if (body.error) {
        throw new Error(JSON.stringify(body.error));
    }

    require(
        Object.hasOwn(body, "result"),
        "Missing RPC result"
    );

    return body.result;
}

async function call(
    to: string,
    data: string,
    block: string,
    from?: string,
    expectedError?: string
): Promise<string> {
    return rpc(
        "eth_call",
        [
            {
                to,
                data,
                gas: "0x2dc6c0",
                ...(from ? {from} : {})
            },
            block
        ],
        expectedError
    );
}

async function snapshot() {
    require(
        await rpc("eth_chainId") === "0x2648",
        "Unexpected RPC network"
    );

    const height = await rpc("eth_blockNumber");

    const block = await rpc(
        "eth_getBlockByNumber",
        [height, false]
    );

    require(
        block && block.number === height,
        "Invalid block snapshot"
    );

    return block;
}

async function assertHeader(block: any) {
    const current = await rpc(
        "eth_getBlockByNumber",
        [block.number, false]
    );

    require(
        current && equal(current.hash, block.hash),
        "Observed block changed"
    );
}

async function assertRegisteredKey(
    account: string,
    expectedHash: string,
    height: string
) {
    const raw = bytes(
        await call(
            STATUS,
            plan.statusSelector + addressWord(account),
            height
        )
    );

    require(
        raw.length === 160 + 2592 &&
        readWord(raw, 0) === 1n &&
        readWord(raw, 1) === 1n &&
        readWord(raw, 2) === 128n &&
        readWord(raw, 3) === 1n &&
        readWord(raw, 4) === 2592n,
        "Ineligible registered key: " + account
    );

    require(
        await sha256(raw.slice(160)) === expectedHash,
        "Registered key commitment changed: " + account
    );
}

async function assertState(
    height: string,
    expectedOwner: string,
    expectedParameter: bigint = 10n,
    expectedNonce: bigint = 0n
) {
    for (const [contract, runtime] of [
        [target.address, plan.runtimes.target],
        [controller.address, plan.runtimes.controller]
    ]) {
        require(
            equal(
                await rpc("eth_getCode", [contract, height]),
                runtime
            ),
            "Contract runtime mismatch: " + contract
        );
    }

    require(
        equal(
            await call(
                target.address,
                plan.ownerSelector,
                height
            ),
            "0x" + addressWord(expectedOwner)
        ),
        "Unexpected target owner"
    );

    require(
        equal(
            await call(
                target.address,
                plan.parameterSelector,
                height
            ),
            "0x" + word(expectedParameter)
        ),
        "Unexpected target parameter"
    );

    for (const check of plan.controllerChecks) {
        let expected = check.expected;

        if (check.name === "s_nextNonce()") {
            expected = "0x" + word(expectedNonce);
        }

        if (
            check.name === "controlState()" &&
            expectedNonce === 1n
        ) {
            expected = plan.nextControlState;
        }

        require(
            equal(
                await call(
                    controller.address,
                    check.data,
                    height
                ),
                expected
            ),
            "Controller state mismatch: " + check.name
        );
    }

    await assertRegisteredKey(
        authority,
        keyHash,
        height
    );

    await assertRegisteredKey(
        executor,
        plan.executorKeyHash,
        height
    );
}

function executeCalldata(
    e: AuthorizationEnvelope,
    signature: Uint8Array
): string {
    // The Envelope tuple contains fifteen static ABI words.
    // The sixteenth head word points to the signature tail.
    const head = [
        word(e.chainId),
        addressWord(e.controller),
        addressWord(e.authority),
        addressWord(e.executor),
        addressWord(e.target),
        word(e.action),
        word(e.argument),
        word(e.value),
        e.expectedState.slice(2),
        e.keyHash.slice(2),
        word(e.policyEpoch),
        word(e.nonce),
        word(e.validAfter),
        word(e.validBefore),
        e.evidenceHash.slice(2),
        word(512n)
    ].join("");

    const tail =
        word(BigInt(signature.length)) +
        hex(signature).padEnd(
            Math.ceil(signature.length / 32) * 64,
            "0"
        );

    return plan.executeSelector + head + tail;
}

function controlEnvelope(
    validAfter: bigint,
    validBefore: bigint,
    evidenceHash: string
): AuthorizationEnvelope {
    return {
        chainId: 9800n,
        controller: controller.address,
        authority,
        executor,
        target: controller.address,
        action: 2n,
        argument: 0n,
        value: 0n,
        expectedState: controller.initialState.controlState,
        keyHash,
        policyEpoch: 1n,
        nonce: 0n,
        validAfter,
        validBefore,
        evidenceHash
    };
}

async function assertNativeIdentity(
    expectedAddress: string,
    expectedAlgorithm: string
) {
    const native = (window as any).qorex?.native;

    require(native, "QoreX native provider unavailable");

    const key = await native.getKey(CHAIN);

    require(
        key.bech32Address === expectedAddress &&
        key.algo === expectedAlgorithm,
        "Incorrect selected QoreX account"
    );

    return native;
}

async function assertExecutorIdentity() {
    const evm = (window as any).qorex?.evm;

    require(evm, "QoreX EVM provider unavailable");

    require(
        await evm.request({
            method: "eth_chainId"
        }) === "0x2648",
        "Incorrect QoreX network"
    );

    await assertNativeIdentity(
        EXECUTOR_NATIVE,
        "ethsecp256k1"
    );

    const accounts = await evm.request({
        method: "eth_accounts"
    });

    require(
        accounts.length === 1 &&
        equal(accounts[0], executor),
        "Incorrect EVM executor"
    );

    return evm;
}

function enableEvidenceDownload() {
    enableEvidenceCopy(saveButton, () => evidence);
}

async function simulateAuthorization() {
    const response = await fetch("./plan.json", {
        cache: "no-store"
    });

    require(response.ok, "Cannot load migration plan");

    plan = await response.json();

    require(
        deployment.network.evmChainId === 9800 &&
        deployment.network.nativeChainId === CHAIN,
        "Unexpected deployment manifest"
    );

    const fixture = controlEnvelope(1n, 2n, keyHash);

    require(
        equal(
            executeCalldata(
                fixture,
                Uint8Array.of(1, 2, 3)
            ),
            plan.abiFixture
        ),
        "Browser ABI encoding differs from Foundry"
    );

    pass("Browser ABI encoding matches Foundry");

    const native = (window as any).qorex?.native;

    require(native, "QoreX unavailable");

    await native.enable(CHAIN);

    await assertNativeIdentity(
        AUTHORITY_NATIVE,
        "secp256k1"
    );

    const initial = await snapshot();

    await assertState(initial.number, executor);
    await assertHeader(initial);

    pass("Both registered keys and deployed contracts verified");

    const timestamp = BigInt(initial.timestamp);

    const evidenceHash = await sha256(
        new TextEncoder().encode(
            "vigiver-control-simulation-v1|" +
            initial.hash
        )
    );

    const envelope = controlEnvelope(
        timestamp,
        timestamp + 180n,
        evidenceHash
    );

    const message = encodeAuthorization(envelope);
    const id = await authorizationId(envelope);

    log("\n=== SIMULATION AUTHORIZATION ===");
    log(message);
    log("Authorization ID: " + id);

    require(
        window.confirm(
            "Sign INVALIDATE for a read-only simulation?\n\n" +
            "Diana TESTNET.\n" +
            "This authorization will be temporarily valid.\n" +
            "No transaction will be submitted.\n" +
            "Migration requires its expiration."
        ),
        "Simulation signature cancelled"
    );

    await assertNativeIdentity(
        AUTHORITY_NATIVE,
        "secp256k1"
    );

    const signed = await native.signArbitrary(
        CHAIN,
        AUTHORITY_NATIVE,
        message
    );

    require(
        signed.signatureType === "ml-dsa-87-hybrid" &&
        signed.pq.algorithmId === 1,
        "Unexpected signature format"
    );

    const signature = base64(signed.pq.signature);

    require(
        signature.length === 4627,
        "Invalid ML-DSA-87 signature length"
    );

    const block = await snapshot();

    require(
        BigInt(block.timestamp) >= envelope.validAfter &&
        BigInt(block.timestamp) < envelope.validBefore,
        "Simulation authorization expired"
    );

    await assertState(block.number, executor);

    const data = executeCalldata(envelope, signature);

    const positive = await call(
        controller.address,
        data,
        block.number,
        executor
    );

    require(
        positive === "0x",
        "Unexpected successful execution output"
    );

    pass("Live controller accepted canonical PQC authorization");

    const modified = signature.slice();

    modified[0] ^= 1;

    await call(
        controller.address,
        executeCalldata(envelope, modified),
        block.number,
        executor,
        plan.invalidSignatureSelector
    );

    pass("Live controller rejected modified PQC signature");

    const final = await snapshot();

    await assertState(final.number, executor);

    await assertHeader(block);
    await assertHeader(final);

    simulatedUntil = envelope.validBefore;

    evidence.controllerSimulation = {
        result: "PASS",
        authorizationId: id,
        action: "INVALIDATE",
        canonicalMessage: message,
        verificationHeight: BigInt(block.number).toString(),
        verificationBlockHash: block.hash,
        validAfter: envelope.validAfter.toString(),
        validBefore: envelope.validBefore.toString(),
        signatureSha256: await sha256(signature),
        accepted: true,
        modifiedSignatureRejected: true,
        expectedRejection: "InvalidSignature()",
        applicationNonceUnchanged: true,
        policyEpochUnchanged: true,
        transactionsBroadcast: 0
    };

    enableEvidenceDownload();

    pass("Simulated execution did not change committed state");

    log("\n=== CONTROLLER READINESS VERIFIED ===");
    log(JSON.stringify(evidence.controllerSimulation, null, 2));

    log(
        "\nSelect coin-60 in QoreX. " +
        "Migration is permitted only after the simulation expires."
    );

    migrationButton.disabled = true;

    displayValidity(
        envelope.validBefore,
        async () => BigInt((await snapshot()).timestamp),
        "Simulation authorization (180-second interval)",
        () => {
            migrationButton.disabled = false;

            log(
                "[PASS] Simulation authorization expired; " +
                "migration button enabled."
            );
        }
    );
}

async function migrateOwnership() {
    require(
        simulatedUntil !== null,
        "Complete controller simulation first"
    );

    require(
        !submissionAttempted,
        "Submission already attempted; inspect chain state"
    );

    const initial = await snapshot();

    require(
        BigInt(initial.timestamp) >= simulatedUntil,
        "Simulation authorization remains active"
    );

    pass("Simulation authorization expired");

    const native = (window as any).qorex?.native;
    const evm = (window as any).qorex?.evm;

    require(native && evm, "QoreX unavailable");

    await native.enable(CHAIN);

    await assertNativeIdentity(
        EXECUTOR_NATIVE,
        "ethsecp256k1"
    );

    await evm.request({
        method: "eth_requestAccounts"
    });

    await assertExecutorIdentity();

    const block = await snapshot();

    await assertState(block.number, executor);

    const tx = {
        from: executor,
        to: target.address,
        data: plan.transferCalldata,
        value: "0x0"
    };

    require(
        await rpc("eth_call", [tx, block.number]) === "0x",
        "Ownership migration simulation failed"
    );

    pass("Ownership transfer simulation");

    const estimate = BigInt(
        await rpc("eth_estimateGas", [tx])
    );

    const gasLimit =
        ((estimate * 5n + 39999n) / 40000n) * 10000n;

    const price = BigInt(await rpc("eth_gasPrice"));

    require(
        estimate > 0n &&
        gasLimit >= estimate &&
        gasLimit <= 150000n,
        "Migration gas outside planning budget"
    );

    require(
        price > 0n && price <= 150000000000n,
        "Gas price exceeds planning ceiling"
    );

    const maximumFee = gasLimit * price;

    const balance = BigInt(
        await rpc("eth_getBalance", [
            executor,
            block.number
        ])
    );

    require(
        balance >= maximumFee + 1000000000000000000n,
        "Insufficient EVM fee balance and operational reserve"
    );

    log(JSON.stringify({
        operation: "transferOwnership(address)",
        target: target.address,
        previousOwner: executor,
        newOwner: controller.address,
        estimate: estimate.toString(),
        gasLimit: gasLimit.toString(),
        gasPriceWei: price.toString(),
        maximumEvmFeeWei: maximumFee.toString(),
        valueWei: "0",
        irreversible: true
    }, null, 2));

    require(
        window.confirm(
            "IRREVERSIBLE OWNERSHIP MIGRATION\n\n" +
            "Diana TESTNET only.\n\n" +
            "Target: " + target.address + "\n\n" +
            "New owner: " + controller.address + "\n\n" +
            "The current controller has no ownership recovery " +
            "or successor-transfer operation.\n" +
            "Confirm only after reviewing these addresses."
        ),
        "Ownership migration cancelled"
    );

    await assertExecutorIdentity();

    const current = await snapshot();

    await assertState(current.number, executor);

    require(
        await rpc("eth_call", [tx, current.number]) === "0x",
        "Final ownership transfer simulation failed"
    );

    await assertHeader(current);

    submissionAttempted = true;

    // The only state-changing provider call in this page.
    submittedHash = await evm.request({
        method: "eth_sendTransaction",
        params: [{
            ...tx,
            gas: "0x" + gasLimit.toString(16),
            gasPrice: "0x" + price.toString(16)
        }]
    });

    require(
        typeof submittedHash === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(submittedHash),
        "Unexpected transaction hash"
    );

    log("Migration transaction: " + submittedHash);

    evidence.submission = {
        transactionHash: submittedHash,
        target: target.address,
        previousOwner: executor,
        newOwner: controller.address
    };

    enableEvidenceDownload();

    log("Do not submit this operation again.");

    let receipt = null;

    for (let i = 0; i < 30; i++) {
        receipt = await rpc(
            "eth_getTransactionReceipt",
            [submittedHash]
        );

        if (receipt !== null) break;

        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    require(receipt, "Receipt pending; preserve transaction hash");

    require(
        receipt.status === "0x1" &&
        equal(receipt.transactionHash, submittedHash) &&
        equal(receipt.from, executor) &&
        equal(receipt.to, target.address),
        "Unexpected migration receipt"
    );

    const mined = await rpc(
        "eth_getTransactionByHash",
        [submittedHash]
    );

    require(
        mined &&
        equal(mined.hash, submittedHash) &&
        equal(mined.from, executor) &&
        equal(mined.to, target.address) &&
        equal(mined.input, tx.data) &&
        equal(mined.blockHash, receipt.blockHash) &&
        mined.blockNumber === receipt.blockNumber &&
        BigInt(mined.value) === 0n &&
        BigInt(mined.gas) <= gasLimit &&
        BigInt(receipt.gasUsed) <= BigInt(mined.gas) &&
        BigInt(receipt.effectiveGasPrice) <= price,
        "Mined transaction differs from reviewed migration"
    );

    const events = receipt.logs.filter(
        (event: any) =>
            equal(event.address, target.address) &&
            equal(event.topics[0], plan.ownershipTopic)
    );

    require(
        events.length === 1,
        "Expected one OwnershipTransferred event"
    );

    const event = events[0];

    require(
        event.topics.length === 3 &&
        equal(event.topics[1], "0x" + addressWord(executor)) &&
        equal(event.topics[2], "0x" + addressWord(controller.address)) &&
        event.data === "0x",
        "OwnershipTransferred event mismatch"
    );

    pass("Exact OwnershipTransferred event verified");

    const height = receipt.blockNumber;

    await assertState(height, controller.address);

    const targetState = await call(
        controller.address,
        plan.targetStateSelector,
        height
    );

    require(
        equal(targetState, plan.expectedState),
        "Protected target commitment mismatch"
    );

    const header = await rpc(
        "eth_getBlockByNumber",
        [height, false]
    );

    require(
        equal(header.hash, receipt.blockHash),
        "Receipt block commitment mismatch"
    );

    const latest = await snapshot();

    await assertState(latest.number, controller.address);
    await assertHeader(latest);

    evidence.migration = {
        result: "PASS",
        network: CHAIN,
        transactionHash: submittedHash,
        blockNumber: BigInt(height).toString(),
        blockHash: receipt.blockHash,
        target: target.address,
        previousOwner: executor,
        newOwner: controller.address,
        parameter: "10",
        targetState,
        controlState: controller.initialState.controlState,
        applicationNonce: "0",
        policyEpoch: "1",
        revoked: false,
        gasUsed: BigInt(receipt.gasUsed).toString(),
        effectiveGasPriceWei:
            BigInt(receipt.effectiveGasPrice).toString(),
        feeWei: (
            BigInt(receipt.gasUsed) *
            BigInt(receipt.effectiveGasPrice)
        ).toString(),
        runtimeVerified: true,
        ownershipEventVerified: true,
        ownershipMigrated: true,
        protectedExecutionVerified: false
    };

    evidence.receipt = receipt;

    enableEvidenceDownload();

    log("\n=== OWNERSHIP MIGRATION VERIFIED ===");
    log(JSON.stringify(evidence.migration, null, 2));
}

/* ============================================================
                 PROTECTED EXECUTION VALIDATION
   ============================================================ */

const EXECUTION_VALIDITY = 600n;
const MINIMUM_REMAINING_VALIDITY = 60n;
const MAXIMUM_GAS_LIMIT = 3000000n;
const MAXIMUM_GAS_PRICE = 150000000000n;

const executionLock =
    "vigiver:diana:" +
    controller.address +
    ":set-parameter:nonce-0";

let activeAuthorization: {
    envelope: AuthorizationEnvelope;
    signature: Uint8Array;
    id: string;
    message: string;
    data: string;
} | null = null;

async function assertProtectedState(
    block: any,
    executed: boolean
) {
    await assertState(
        block.number,
        controller.address,
        executed ? 11n : 10n,
        executed ? 1n : 0n
    );

    require(
        equal(
            await call(
                controller.address,
                plan.targetStateSelector,
                block.number
            ),
            executed
                ? plan.nextTargetState
                : plan.expectedState
        ),
        "Protected target state commitment mismatch"
    );

    await assertHeader(block);
}

async function assertValidity(
    block: any,
    envelope: AuthorizationEnvelope,
    minimumRemaining: bigint = 0n
) {
    const timestamp = BigInt(block.timestamp);

    require(
        timestamp >= envelope.validAfter &&
        timestamp < envelope.validBefore &&
        envelope.validBefore - timestamp
            >= minimumRemaining,
        "Authorization inactive or insufficient remaining validity"
    );
}

async function prepareProtectedAuthorization() {
    require(
        !localStorage.getItem(executionLock),
        "Previous submission recorded. Inspect chain and wallet history."
    );

    require(
        equal(
            executeCalldata(
                controlEnvelope(1n, 2n, keyHash),
                Uint8Array.of(1, 2, 3)
            ),
            plan.abiFixture
        ),
        "Browser ABI encoding differs from Foundry"
    );

    pass("Browser ABI encoding matches Foundry");

    const native = (window as any).qorex?.native;

    require(native, "QoreX unavailable");

    await native.enable(CHAIN);

    await assertNativeIdentity(
        AUTHORITY_NATIVE,
        "secp256k1"
    );

    const initial = await snapshot();

    await assertProtectedState(initial, false);

    pass("Protected target and both registered keys verified");

    // The former owner must no longer control the target.
    await call(
        target.address,
        plan.directParameterCalldata,
        initial.number,
        executor,
        plan.unauthorizedOwnerSelector
    );

    pass("Former owner direct operation rejected");

    const timestamp = BigInt(initial.timestamp);

    const proposal = {
        schema: "vigiver-test-proposal-v1",
        network: CHAIN,
        controller: controller.address,
        target: target.address,
        executor,
        action: "SET_PARAMETER",
        previousParameter: "10",
        newParameter: "11",
        observationBlock: initial.number,
        observationBlockHash: initial.hash,
        expectedState: plan.expectedState
    };

    const proposalJson = JSON.stringify(proposal);

    const evidenceHash = await sha256(
        new TextEncoder().encode(proposalJson)
    );

    const envelope: AuthorizationEnvelope = {
        ...controlEnvelope(
            timestamp,
            timestamp + EXECUTION_VALIDITY,
            evidenceHash
        ),
        action: 1n,
        target: target.address,
        argument: 11n,
        expectedState: plan.expectedState
    };

    const message = encodeAuthorization(envelope);
    const id = await authorizationId(envelope);

    // Establish that conventional execution alone is insufficient.
    await call(
        controller.address,
        executeCalldata(envelope, new Uint8Array()),
        initial.number,
        executor,
        plan.invalidSignatureSelector
    );

    pass("Missing PQC signature rejected");

    log("\n=== PROTECTED OPERATION AUTHORIZATION ===");
    log(message);
    log("Authorization ID: " + id);

    require(
        window.confirm(
            "Sign SET_PARAMETER authorization?\n\n" +
            "Diana TESTNET only.\n" +
            "Current parameter: 10\n" +
            "New parameter: 11\n" +
            "Validity interval: 600 consensus seconds.\n\n" +
            "Signing alone will not submit a transaction.\n" +
            "The selected executor can submit this authorization."
        ),
        "Signature cancelled"
    );

    await assertNativeIdentity(
        AUTHORITY_NATIVE,
        "secp256k1"
    );

    const signed = await native.signArbitrary(
        CHAIN,
        AUTHORITY_NATIVE,
        message
    );

    await assertNativeIdentity(
        AUTHORITY_NATIVE,
        "secp256k1"
    );

    require(
        signed.signatureType === "ml-dsa-87-hybrid" &&
        signed.classical.keyType === "secp256k1" &&
        signed.pq.algorithmId === 1,
        "Unexpected hybrid signature format"
    );

    const signature = base64(signed.pq.signature);

    require(
        signature.length === 4627 &&
        base64(signed.classical.signature).length === 64 &&
        base64(signed.classical.publicKey).length === 33,
        "Unexpected signature component lengths"
    );

    const block = await snapshot();

    await assertProtectedState(block, false);

    await assertValidity(
        block,
        envelope,
        MINIMUM_REMAINING_VALIDITY
    );

    const data = executeCalldata(envelope, signature);

    require(
        await call(
            controller.address,
            data,
            block.number,
            executor
        ) === "0x",
        "Protected operation simulation failed"
    );

    pass("Canonical PQC authorization accepted by live controller");

    const alteredSignature = signature.slice();

    alteredSignature[0] ^= 1;

    await call(
        controller.address,
        executeCalldata(envelope, alteredSignature),
        block.number,
        executor,
        plan.invalidSignatureSelector
    );

    pass("Modified signature rejected");

    await call(
        controller.address,
        executeCalldata(
            {...envelope, argument: 12n},
            signature
        ),
        block.number,
        executor,
        plan.invalidSignatureSelector
    );

    pass("Modified operation argument rejected");

    const final = await snapshot();

    await assertProtectedState(final, false);

    await assertValidity(
        final,
        envelope,
        MINIMUM_REMAINING_VALIDITY
    );

    await assertHeader(block);

    pass("Simulations did not change committed state");

    activeAuthorization = {
        envelope,
        signature,
        id,
        message,
        data
    };

    evidence.preparation = {
        result: "PASS",
        authorizationId: id,
        proposal,
        proposalJson,
        evidenceHash,
        canonicalMessage: message,
        validAfter: envelope.validAfter.toString(),
        validBefore: envelope.validBefore.toString(),
        verificationHeight: BigInt(block.number).toString(),
        verificationBlockHash: block.hash,
        signatureType: signed.signatureType,
        pqSignatureBytes: signature.length,
        pqSignatureSha256: await sha256(signature),
        checks: {
            formerOwnerRejected: true,
            missingSignatureRejected: true,
            canonicalAuthorizationAccepted: true,
            modifiedSignatureRejected: true,
            modifiedArgumentRejected: true,
            committedStateUnchanged: true
        },
        transactionsBroadcast: 0
    };

    // Keep the live signature in page memory.
    // Do not export a still-executable authorization.
    log("\n=== PROTECTED AUTHORIZATION READY ===");
    log(JSON.stringify(evidence.preparation, null, 2));

    log(
        "\nSelect coin-60 and execute before the authorization expires."
    );

    migrationButton.disabled = false;

    displayValidity(
        envelope.validBefore,
        async () => BigInt((await snapshot()).timestamp),
        "Execution authorization (600-second interval)",
        () => {
            migrationButton.disabled = true;

            if (!submissionAttempted) {
                activeAuthorization = null;

                log(
                    "[STOP] Authorization expired. " +
                    "Reload and review state before signing again."
                );
            }
        }
    );
}

function assertEvent(
    event: any,
    address: string,
    topics: string[],
    data: string
) {
    require(
        event &&
        equal(event.address, address) &&
        event.topics.length === topics.length &&
        event.topics.every(
            (topic: string, index: number) =>
                equal(topic, topics[index])
        ) &&
        equal(event.data, data) &&
        event.removed !== true,
        "Unexpected committed event"
    );
}

async function executeProtectedOperation() {
    require(
        activeAuthorization !== null,
        "No prepared authorization"
    );

    require(
        !submissionAttempted &&
        !localStorage.getItem(executionLock),
        "Submission already attempted. Inspect chain state."
    );

    const authorization = activeAuthorization;
    const {envelope, data, id} = authorization;

    const native = (window as any).qorex?.native;
    const evm = (window as any).qorex?.evm;

    require(native && evm, "QoreX unavailable");

    await native.enable(CHAIN);

    await assertNativeIdentity(
        EXECUTOR_NATIVE,
        "ethsecp256k1"
    );

    await evm.request({
        method: "eth_requestAccounts"
    });

    await assertExecutorIdentity();

    const block = await snapshot();

    await assertProtectedState(block, false);

    await assertValidity(
        block,
        envelope,
        MINIMUM_REMAINING_VALIDITY
    );

    const tx = {
        from: executor,
        to: controller.address,
        data,
        value: "0x0"
    };

    require(
        await call(
            controller.address,
            data,
            block.number,
            executor
        ) === "0x",
        "Execution preflight failed"
    );

    const estimate = BigInt(
        await rpc("eth_estimateGas", [tx])
    );

    const gasLimit =
        ((estimate * 5n + 39999n) / 40000n) * 10000n;

    const price = BigInt(await rpc("eth_gasPrice"));

    require(
        estimate > 0n &&
        gasLimit >= estimate &&
        gasLimit <= MAXIMUM_GAS_LIMIT,
        "Protected execution gas exceeds planning ceiling"
    );

    require(
        price > 0n &&
        price <= MAXIMUM_GAS_PRICE,
        "Gas price exceeds planning ceiling"
    );

    const maximumFee = gasLimit * price;

    const balance = BigInt(
        await rpc("eth_getBalance", [
            executor,
            block.number
        ])
    );

    require(
        balance >= maximumFee + 1000000000000000000n,
        "Insufficient fee balance and operational reserve"
    );

    evidence.reviewedExecution = {
        authorizationId: id,
        from: executor,
        to: controller.address,
        previousParameter: "10",
        proposedParameter: "11",
        estimate: estimate.toString(),
        gasLimit: gasLimit.toString(),
        gasPriceWei: price.toString(),
        maximumEvmFeeWei: maximumFee.toString(),
        valueWei: "0"
    };

    log("\n=== EXECUTION REVIEW ===");
    log(JSON.stringify(evidence.reviewedExecution, null, 2));

    require(
        window.confirm(
            "EXECUTE PROTECTED OPERATION?\n\n" +
            "Diana TESTNET only.\n" +
            "Target parameter: 10 to 11.\n" +
            "Application nonce: 0 to 1.\n" +
            "Ownership remains unchanged.\n\n" +
            "Review the transaction and native window in QoreX."
        ),
        "Execution cancelled"
    );

    await assertExecutorIdentity();

    const current = await snapshot();

    await assertProtectedState(current, false);

    await assertValidity(
        current,
        envelope,
        MINIMUM_REMAINING_VALIDITY
    );

    require(
        await call(
            controller.address,
            data,
            current.number,
            executor
        ) === "0x",
        "Final protected execution simulation failed"
    );

    require(
        BigInt(await rpc("eth_gasPrice")) <= price,
        "Network gas price increased"
    );

    await assertHeader(current);

    // Persist the submission guard across page reloads.
    // Never persist a live signature in browser storage.
    localStorage.setItem(
        executionLock,
        JSON.stringify({
            authorizationId: id,
            status: "submission-attempted"
        })
    );

    submissionAttempted = true;

    submittedHash = await evm.request({
        method: "eth_sendTransaction",
        params: [{
            ...tx,
            gas: "0x" + gasLimit.toString(16),
            gasPrice: "0x" + price.toString(16)
        }]
    });

    require(
        typeof submittedHash === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(submittedHash),
        "Unexpected transaction hash"
    );

    localStorage.setItem(
        executionLock,
        JSON.stringify({
            authorizationId: id,
            transactionHash: submittedHash,
            status: "submitted"
        })
    );

    evidence.submission = {
        authorizationId: id,
        transactionHash: submittedHash
    };

    enableEvidenceDownload();

    log("Protected transaction: " + submittedHash);
    log("Do not submit this operation again.");

    let receipt: any = null;

    for (let i = 0; i < 60; i++) {
        receipt = await rpc(
            "eth_getTransactionReceipt",
            [submittedHash]
        );

        if (receipt !== null) break;

        await new Promise(
            resolve => setTimeout(resolve, 2000)
        );
    }

    require(
        receipt,
        "Receipt pending. Preserve transaction hash."
    );

    evidence.receipt = receipt;

    require(
        receipt.status === "0x1" &&
        equal(receipt.transactionHash, submittedHash) &&
        equal(receipt.from, executor) &&
        equal(receipt.to, controller.address),
        "Unexpected protected execution receipt"
    );

    const mined = await rpc(
        "eth_getTransactionByHash",
        [submittedHash]
    );

    require(
        mined &&
        equal(mined.hash, submittedHash) &&
        equal(mined.from, executor) &&
        equal(mined.to, controller.address) &&
        equal(mined.input, data) &&
        equal(mined.blockHash, receipt.blockHash) &&
        mined.blockNumber === receipt.blockNumber &&
        BigInt(mined.value) === 0n &&
        BigInt(mined.gas) <= gasLimit &&
        BigInt(receipt.gasUsed) <= BigInt(mined.gas) &&
        BigInt(receipt.effectiveGasPrice) <= price,
        "Mined execution differs from reviewed authorization"
    );

    pass("Exact protected transaction verified");

    require(
        receipt.logs.length === 3,
        "Expected exactly three transition events"
    );

    const authorizationEventData =
        "0x" +
        word(1n) +
        addressWord(target.address) +
        word(0n) +
        word(1n) +
        envelope.evidenceHash.slice(2);

    const parameterEventData =
        "0x" + word(10n) + word(11n);

    assertEvent(
        receipt.logs[0],
        controller.address,
        [
            plan.authorizationExecutedTopic,
            id,
            "0x" + addressWord(authority),
            "0x" + addressWord(executor)
        ],
        authorizationEventData
    );

    assertEvent(
        receipt.logs[1],
        controller.address,
        [
            plan.parameterChangedTopic,
            id
        ],
        parameterEventData
    );

    assertEvent(
        receipt.logs[2],
        target.address,
        [
            plan.parameterUpdatedTopic
        ],
        parameterEventData
    );

    pass("Exact AuthorizationExecuted event");
    pass("Exact ParameterChanged event");
    pass("Exact ParameterUpdated event");

    const height = receipt.blockNumber;

    const header = await rpc(
        "eth_getBlockByNumber",
        [height, false]
    );

    require(
        header &&
        equal(header.hash, receipt.blockHash),
        "Receipt block commitment mismatch"
    );

    await assertValidity(header, envelope);
    await assertProtectedState(header, true);

    pass("Parameter changed from 10 to 11");
    pass("Application nonce consumed exactly once");
    pass("Ownership, policy epoch and admitted key unchanged");

    // Replay the exact same calldata through eth_call.
    // The controller checks nonce before expiry and target state.
    await call(
        controller.address,
        data,
        height,
        executor,
        plan.invalidNonceSelector
    );

    pass("Exact authorization replay rejected: InvalidNonce()");

    await call(
        target.address,
        plan.directParameterCalldata,
        height,
        executor,
        plan.unauthorizedOwnerSelector
    );

    pass("Former owner remains unauthorized");

    const latest = await snapshot();

    await assertProtectedState(latest, true);
    await assertHeader(header);

    const fee =
        BigInt(receipt.gasUsed) *
        BigInt(receipt.effectiveGasPrice);

    evidence.execution = {
        result: "PASS",
        network: CHAIN,
        transactionHash: submittedHash,
        authorizationId: id,
        controller: controller.address,
        target: target.address,
        authority,
        executor,
        blockNumber: BigInt(height).toString(),
        blockHash: receipt.blockHash,
        blockTimestamp: BigInt(header.timestamp).toString(),
        previousParameter: "10",
        parameter: "11",
        previousNonce: "0",
        applicationNonce: "1",
        policyEpoch: "1",
        owner: controller.address,
        revoked: false,
        authorityKeyHash: keyHash,
        targetState: plan.nextTargetState,
        controlState: plan.nextControlState,
        gasEstimate: estimate.toString(),
        gasLimit: gasLimit.toString(),
        gasUsed: BigInt(receipt.gasUsed).toString(),
        effectiveGasPriceWei:
            BigInt(receipt.effectiveGasPrice).toString(),
        feeWei: fee.toString(),
        runtimeVerified: true,
        allTransitionEventsVerified: true,
        replayRejected: true,
        replayRejection: "InvalidNonce()",
        replayValidationMethod: "eth_call",
        replayTransactionsBroadcast: 0,
        successfulTransactionsBroadcast: 1
    };

    // The signature is now consumed in the observed chain history.
    // Its calldata is public in the mined transaction.
    evidence.minedTransaction = mined;

    evidence.consumedAuthorization = {
        canonicalMessage: authorization.message,
        signatureHex: "0x" + hex(authorization.signature),
        calldata: data
    };

    localStorage.setItem(
        executionLock,
        JSON.stringify({
            authorizationId: id,
            transactionHash: submittedHash,
            status: "verified"
        })
    );

    activeAuthorization = null;

    enableEvidenceDownload();

    log("\n=== PROTECTED EXECUTION VERIFIED ===");
    log(JSON.stringify(evidence.execution, null, 2));
}

/* ============================================================
                     BROWSER MODE DISPATCH
   ============================================================ */

runButton.onclick = async () => {
    runButton.disabled = true;

    try {
        if (plan.mode === "execution") {
            await prepareProtectedAuthorization();
        } else {
            await simulateAuthorization();
        }
    } catch (error) {
        log("[STOP] " + String(error));
    }
};

migrationButton.onclick = async () => {
    migrationButton.disabled = true;

    try {
        if (plan.mode === "execution") {
            await executeProtectedOperation();
        } else {
            await migrateOwnership();
        }
    } catch (error) {
        log("[STOP] " + String(error));

        if (submittedHash) {
            log(
                "Preserve transaction hash: " +
                submittedHash
            );
        }

        if (!submissionAttempted) {
            migrationButton.disabled =
                plan.mode === "execution" &&
                activeAuthorization === null;
        } else {
            log(
                "Inspect chain and wallet history. " +
                "Do not retry automatically."
            );
        }
    }
};

async function initializeWorkflow() {
    runButton.disabled = true;

    const response = await fetch("./plan.json", {
        cache: "no-store"
    });

    require(response.ok, "Cannot load workflow plan");

    plan = await response.json();

    require(
        plan.mode === "migration" ||
        plan.mode === "execution",
        "Unsupported browser workflow"
    );

    if (plan.mode === "execution") {
        document.title = "Vigiver — Protected Execution";

        document.querySelector("h1")!.textContent =
            document.title;

        paragraphs[1].textContent =
            "Sign SET_PARAMETER (10 to 11) using coin-118. " +
            "The authorization is valid for 600 consensus seconds. " +
            "Switch to coin-60 to execute it. " +
            "Replay verification uses eth_call only.";

        runButton.textContent =
            "Sign authorization — coin-118";

        migrationButton.textContent =
            "Execute protected operation — coin-60";

        log("[READY] Protected execution workflow loaded.");
    } else {
        paragraphs[1].textContent =
            "Simulate INVALIDATE with a 180-second validity interval. " +
            "The authorization must expire on-chain before migration " +
            "to prevent an outstanding executable simulation.";

        log(
            "[READY] Select coin-118 to simulate controller authorization."
        );
    }

    runButton.disabled = false;
}

void initializeWorkflow().catch(error => {
    log("[STOP] " + String(error));
});
