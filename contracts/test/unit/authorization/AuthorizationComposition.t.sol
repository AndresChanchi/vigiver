// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";

import {AuthorizationMessage} from "../../../src/authorization/AuthorizationMessage.sol";

import {
    ProtectedAuthorizationController
} from "../../../src/authorization/ProtectedAuthorizationController.sol";

import {
    ControlledAdministrativeTarget
} from "../../../src/authorization/ControlledAdministrativeTarget.sol";

import {
    IQorePqcKeyStatusPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";

import {
    IQorePqcVerifyPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcVerifyPrecompile.sol";

import {
    AuthorizationCompositionExecutor
} from "../../helpers/authorization/AuthorizationCompositionExecutor.sol";

contract AuthorizationCompositionTest is Test {
    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    uint256 private constant DIANA_CHAIN_ID = 9800;
    uint64 private constant NOW = 1_800_000_000;

    uint8 private constant SET_PARAMETER = 1;
    uint8 private constant INVALIDATE = 2;
    uint8 private constant REVOKE = 4;

    address private constant ORIGINAL_OWNER = address(0xA11CE);
    address private constant AUTHORITY = address(0xA071);
    address private constant SUBMITTER = address(0xB0B);

    address private constant PQC_VERIFY = address(0x0A01);
    address private constant PQC_KEY_STATUS = address(0x0A02);

    /*//////////////////////////////////////////////////////////////
                                 STATE
    //////////////////////////////////////////////////////////////*/

    ControlledAdministrativeTarget private s_target;
    ProtectedAuthorizationController private s_controller;
    AuthorizationCompositionExecutor private s_executor;

    bytes private s_publicKey;
    bytes private s_signature;

    bytes32 private s_keyHash;
    bytes32 private s_targetCodeHash;

    /*//////////////////////////////////////////////////////////////
                                 SETUP
    //////////////////////////////////////////////////////////////*/

    function setUp() public {
        vm.chainId(DIANA_CHAIN_ID);
        vm.warp(NOW);

        s_publicKey = new bytes(2592);
        s_publicKey[0] = 0x01;

        s_signature = new bytes(4627);
        s_signature[0] = 0x02;

        s_keyHash = sha256(s_publicKey);

        vm.mockCall(
            PQC_KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (AUTHORITY)),
            abi.encode(true, uint8(1), s_publicKey, true)
        );

        vm.mockCall(
            PQC_VERIFY,
            abi.encodePacked(IQorePqcVerifyPrecompile.pqcVerify.selector),
            abi.encode(false)
        );

        s_target = new ControlledAdministrativeTarget(ORIGINAL_OWNER, 10);

        s_targetCodeHash = address(s_target).codehash;

        s_controller =
            new ProtectedAuthorizationController(AUTHORITY, address(s_target), s_targetCodeHash);

        s_executor = new AuthorizationCompositionExecutor(s_controller);

        vm.prank(ORIGINAL_OWNER);
        s_target.transferOwnership(address(s_controller));

        _assertState(0, 1, 10, false);
    }

    /*//////////////////////////////////////////////////////////////
                         SUCCESSFUL COMPOSITION
    //////////////////////////////////////////////////////////////*/

    function testExecutesSequentialAuthorizationsAtomically() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        vm.prank(SUBMITTER);
        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 6);

        _assertParameterLogs(logs, 0, first, 10);
        _assertParameterLogs(logs, 3, second, 200);

        _assertState(2, 1, 300, false);
    }

    function testInvalidationThenCurrentEpochOperation() public {
        AuthorizationCompositionExecutor.Operation memory first = _control(INVALIDATE, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 1, 2);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 5);

        _assertAuthorizationLog(logs[0], first);

        _assertControlLog(logs[1], first, keccak256("PolicyInvalidated(bytes32,uint256)"), 2);

        _assertParameterLogs(logs, 2, second, 10);

        _assertState(2, 2, 300, false);
    }

    function testParameterChangeThenPermanentRevocation() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _control(REVOKE, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 5);

        _assertParameterLogs(logs, 0, first, 10);
        _assertAuthorizationLog(logs[3], second);

        _assertControlLog(logs[4], second, keccak256("PermanentRevocation(bytes32,uint256)"), 2);

        _assertState(2, 2, 200, true);
    }

    /*//////////////////////////////////////////////////////////////
                          ATOMIC ROLLBACK
    //////////////////////////////////////////////////////////////*/

    function testRollsBackEntireBatchWhenSecondApprovalMissing() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.InvalidSignature.selector
        );

        _assertState(0, 1, 10, false);

        // The reverted batch did not consume either authorization.
        _approve(second);

        vm.recordLogs();

        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 6);

        _assertParameterLogs(logs, 0, first, 10);
        _assertParameterLogs(logs, 3, second, 200);

        _assertState(2, 1, 300, false);
    }

    function testRollsBackCompetingAuthorizationsWithSameNonce() public {
        // Both authorizations were prepared against the same state.
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 0, 1);

        _approve(first);
        _approve(second);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.InvalidNonce.selector
        );

        _assertState(0, 1, 10, false);
    }

    function testRollsBackWhenSecondTargetStateIsStale() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        // The nonce is correct, but the expected parameter is stale.
        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 1, 1);

        _approve(first);
        _approve(second);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.ExpectedStateMismatch.selector
        );

        _assertState(0, 1, 10, false);
    }

    function testRollsBackInvalidationWhenSecondEpochIsObsolete() public {
        AuthorizationCompositionExecutor.Operation memory first = _control(INVALIDATE, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 1, 1);

        _approve(first);
        _approve(second);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.InvalidEpoch.selector
        );

        _assertState(0, 1, 10, false);
    }

    function testRollsBackUncommittedRevocationWhenLaterOperationFails() public {
        AuthorizationCompositionExecutor.Operation memory first = _control(REVOKE, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 1, 2);

        _approve(first);
        _approve(second);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.ControllerRevoked.selector
        );

        // Revocation was never committed.
        _assertState(0, 1, 10, false);
    }

    /*//////////////////////////////////////////////////////////////
                          PARTIAL EXECUTION
    //////////////////////////////////////////////////////////////*/

    function testCaughtFailurePreservesFirstOperation() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);

        vm.recordLogs();

        (bool success, bytes memory response) = s_executor.executeBestEffort(first, second);

        assertFalse(success);

        assertEq(
            response,
            abi.encodeWithSelector(ProtectedAuthorizationController.InvalidSignature.selector)
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);

        _assertParameterLogs(logs, 0, first, 10);

        _assertState(1, 1, 200, false);
    }

    /*//////////////////////////////////////////////////////////////
                           EXECUTOR BINDING
    //////////////////////////////////////////////////////////////*/

    function testAuthorizationForDirectExecutorCannotBeForwarded() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        first.envelope.executor = SUBMITTER;

        _approve(first);
        _approve(second);

        _assertAtomicRejection(
            first, second, ProtectedAuthorizationController.InvalidExecutor.selector
        );

        _assertState(0, 1, 10, false);
    }

    /*//////////////////////////////////////////////////////////////
                         COMPOSITION EDGE CASES
    //////////////////////////////////////////////////////////////*/

    function testBestEffortCommitsBothSuccessfulOperations() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        (bool success, bytes memory response) = s_executor.executeBestEffort(first, second);

        assertTrue(success);
        assertEq(response.length, 0);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 6);
        _assertParameterLogs(logs, 0, first, 10);
        _assertParameterLogs(logs, 3, second, 200);

        _assertState(2, 1, 300, false);
    }

    function testBestEffortStopsWhenFirstOperationReverts() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        // The second operation would be valid independently.
        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 0, 1);

        _approve(second);

        vm.recordLogs();

        vm.expectRevert(ProtectedAuthorizationController.InvalidSignature.selector);

        s_executor.executeBestEffort(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 0);

        _assertState(0, 1, 10, false);
    }

    function testCaughtFailurePreservesCommittedRevocation() public {
        AuthorizationCompositionExecutor.Operation memory first = _control(REVOKE, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 1, 2);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        (bool success, bytes memory response) = s_executor.executeBestEffort(first, second);

        assertFalse(success);

        assertEq(
            response,
            abi.encodeWithSelector(ProtectedAuthorizationController.ControllerRevoked.selector)
        );

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 2);

        _assertAuthorizationLog(logs[0], first);

        _assertControlLog(logs[1], first, keccak256("PermanentRevocation(bytes32,uint256)"), 2);

        _assertState(1, 2, 10, true);
    }

    function testSeparateSubmissionsCompeteForSameNonce() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(10, 300, 0, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        vm.prank(SUBMITTER);

        (bool success, bytes memory response) = s_executor.executeLimited(first, 5_000_000);

        assertTrue(success);
        assertEq(response.length, 0);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);
        _assertParameterLogs(logs, 0, first, 10);

        _assertState(1, 1, 200, false);

        // Another outer submitter presents an approved proposal
        // through the same signed contractual executor.
        vm.recordLogs();

        vm.prank(ORIGINAL_OWNER);

        (success, response) = s_executor.executeLimited(second, 5_000_000);

        assertFalse(success);

        assertEq(
            response, abi.encodeWithSelector(ProtectedAuthorizationController.InvalidNonce.selector)
        );

        logs = vm.getRecordedLogs();

        assertEq(logs.length, 0);

        _assertState(1, 1, 200, false);
    }

    function testFuzzAtomicCompositionPreservesExactValues(uint256 firstValue, uint256 secondValue)
        public
    {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, firstValue, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second =
            _parameter(firstValue, secondValue, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 6);

        _assertParameterLogs(logs, 0, first, 10);
        _assertParameterLogs(logs, 3, second, firstValue);

        _assertState(2, 1, secondValue, false);
    }

    /*//////////////////////////////////////////////////////////////
                           RESOURCE CONSTRAINTS
    //////////////////////////////////////////////////////////////*/

    function testInsufficientGasDoesNotConsumeAuthorization() public {
        AuthorizationCompositionExecutor.Operation memory op = _parameter(10, 200, 0, 1);

        _approve(op);

        vm.recordLogs();

        // One gas unit cannot execute the controller entry point.
        (bool success, bytes memory response) = s_executor.executeLimited(op, 1);

        assertFalse(success);
        assertEq(response.length, 0);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 0);

        _assertState(0, 1, 10, false);

        // Retry the exact same operation with sufficient gas.
        vm.recordLogs();

        (success, response) = s_executor.executeLimited(op, 5_000_000);

        assertTrue(success);
        assertEq(response.length, 0);

        logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);
        _assertParameterLogs(logs, 0, op, 10);

        _assertState(1, 1, 200, false);
    }

    function testRollsBackAtomicBatchOnInsufficientSecondGas() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        vm.expectRevert(
            abi.encodeWithSelector(
                AuthorizationCompositionExecutor.SecondOperationFailed.selector, bytes("")
            )
        );

        s_executor.executeAtomicLimited(first, second, 10_000);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 0);

        _assertState(0, 1, 10, false);

        // Identical authorizations, sufficient resource budget.
        vm.recordLogs();

        s_executor.executeAtomicLimited(first, second, 5_000_000);

        logs = vm.getRecordedLogs();

        assertEq(logs.length, 6);

        _assertParameterLogs(logs, 0, first, 10);
        _assertParameterLogs(logs, 3, second, 200);

        _assertState(2, 1, 300, false);
    }

    function testCaughtGasExhaustionPreservesFirstTransition() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        _approve(first);
        _approve(second);

        vm.recordLogs();

        (bool success, bytes memory response) =
            s_executor.executeBestEffortLimited(first, second, 10_000);

        assertFalse(success);
        assertEq(response.length, 0);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);
        _assertParameterLogs(logs, 0, first, 10);

        _assertState(1, 1, 200, false);

        // Only the unconsumed second operation can be retried.
        vm.recordLogs();

        (success, response) = s_executor.executeLimited(second, 5_000_000);

        assertTrue(success);
        assertEq(response.length, 0);

        logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);
        _assertParameterLogs(logs, 0, second, 200);

        _assertState(2, 1, 300, false);
    }

    /*//////////////////////////////////////////////////////////////
                            RESOURCE PROFILING
    //////////////////////////////////////////////////////////////*/

    function testProfilesCalldataAndAtomicExecution() public {
        AuthorizationCompositionExecutor.Operation memory first = _parameter(10, 200, 0, 1);

        AuthorizationCompositionExecutor.Operation memory second = _parameter(200, 300, 1, 1);

        bytes memory single = abi.encodeCall(
            ProtectedAuthorizationController.execute, (first.envelope, first.signature)
        );

        bytes memory sparseBatch =
            abi.encodeCall(AuthorizationCompositionExecutor.executeAtomic, (first, second));

        assertEq(first.signature.length, 4627);
        assertEq(second.signature.length, 4627);

        assertEq(single.length, 5188);
        assertEq(sparseBatch.length, 10_436);

        // Dense synthetic fixture, not a valid ML-DSA signature.
        bytes memory denseSignature = new bytes(4627);

        for (uint256 i; i < denseSignature.length; ++i) {
            denseSignature[i] = bytes1(0xab);
        }

        first.signature = denseSignature;
        second.signature = denseSignature;

        bytes memory denseBatch =
            abi.encodeCall(AuthorizationCompositionExecutor.executeAtomic, (first, second));

        assertEq(denseBatch.length, sparseBatch.length);

        uint256 sparseNonzero = _countNonzeroBytes(sparseBatch);
        uint256 denseNonzero = _countNonzeroBytes(denseBatch);

        assertEq(denseNonzero - sparseNonzero, 2 * (4627 - 1));

        emit log_named_uint("Single controller calldata bytes", single.length);

        emit log_named_uint("Atomic batch calldata bytes", denseBatch.length);

        emit log_named_uint("Sparse batch nonzero bytes", sparseNonzero);

        emit log_named_uint("Dense batch nonzero bytes", denseNonzero);

        // Ethereum reference calculation, not a Diana fee quote.
        emit log_named_uint(
            "Sparse EIP-7623 transaction floor", _calldataFloor(sparseBatch.length, sparseNonzero)
        );

        emit log_named_uint(
            "Dense EIP-7623 transaction floor", _calldataFloor(denseBatch.length, denseNonzero)
        );

        // Configure approvals outside the measured execution.
        _approve(first);
        _approve(second);

        uint256 gasBefore = gasleft();

        s_executor.executeAtomic(first, second);

        uint256 executionGas = gasBefore - gasleft();

        assertGt(executionGas, 0);

        emit log_named_uint("Local atomic call gas delta", executionGas);

        _assertState(2, 1, 300, false);
    }

    /*//////////////////////////////////////////////////////////////
                          AUTHORIZATION FIXTURES
    //////////////////////////////////////////////////////////////*/

    function _base(uint8 action, uint256 nonce, uint256 epoch)
        internal
        view
        returns (AuthorizationCompositionExecutor.Operation memory op)
    {
        op.envelope.chainId = DIANA_CHAIN_ID;
        op.envelope.controller = address(s_controller);
        op.envelope.authority = AUTHORITY;
        op.envelope.executor = address(s_executor);
        op.envelope.action = action;
        op.envelope.keyHash = s_keyHash;
        op.envelope.nonce = nonce;
        op.envelope.policyEpoch = epoch;
        op.envelope.validAfter = NOW;
        op.envelope.validBefore = NOW + 3600;

        op.envelope.evidenceHash = sha256(bytes("authorization-composition"));

        op.signature = s_signature;
    }

    function _parameter(uint256 previousValue, uint256 newValue, uint256 nonce, uint256 epoch)
        internal
        view
        returns (AuthorizationCompositionExecutor.Operation memory op)
    {
        op = _base(SET_PARAMETER, nonce, epoch);

        op.envelope.target = address(s_target);
        op.envelope.argument = newValue;

        op.envelope.expectedState = keccak256(
            abi.encode(address(s_target), s_targetCodeHash, address(s_controller), previousValue)
        );
    }

    function _control(uint8 action, uint256 nonce, uint256 epoch)
        internal
        view
        returns (AuthorizationCompositionExecutor.Operation memory op)
    {
        op = _base(action, nonce, epoch);

        op.envelope.target = address(s_controller);

        op.envelope.expectedState = keccak256(abi.encode(AUTHORITY, s_keyHash, epoch, nonce, false));
    }

    function _approve(AuthorizationCompositionExecutor.Operation memory op) internal {
        vm.mockCall(
            PQC_VERIFY,
            abi.encodeCall(
                IQorePqcVerifyPrecompile.pqcVerify,
                (s_publicKey, op.signature, AuthorizationMessage.framed(op.envelope))
            ),
            abi.encode(true)
        );
    }

    /*//////////////////////////////////////////////////////////////
                           STATE ASSERTIONS
    //////////////////////////////////////////////////////////////*/

    function _assertState(uint256 nonce, uint256 epoch, uint256 parameter, bool revoked)
        internal
        view
    {
        assertEq(s_controller.s_nextNonce(), nonce);
        assertEq(s_controller.s_policyEpoch(), epoch);
        assertEq(s_controller.s_revoked(), revoked);

        assertEq(s_controller.s_admittedKeyHash(), s_keyHash);
        assertTrue(s_controller.s_previouslyAdmittedKeys(s_keyHash));

        assertEq(s_controller.i_authority(), AUTHORITY);
        assertEq(s_controller.i_target(), address(s_target));

        assertEq(s_controller.i_targetCodeHash(), s_targetCodeHash);
        assertEq(address(s_target).codehash, s_targetCodeHash);

        assertEq(s_target.parameter(), parameter);
        assertEq(s_target.owner(), address(s_controller));

        assertEq(
            s_controller.controlState(),
            keccak256(abi.encode(AUTHORITY, s_keyHash, epoch, nonce, revoked))
        );

        assertEq(
            s_controller.targetState(),
            keccak256(
                abi.encode(address(s_target), s_targetCodeHash, address(s_controller), parameter)
            )
        );
    }

    function _assertAtomicRejection(
        AuthorizationCompositionExecutor.Operation memory first,
        AuthorizationCompositionExecutor.Operation memory second,
        bytes4 expectedError
    ) internal {
        vm.recordLogs();

        vm.expectRevert(expectedError);

        s_executor.executeAtomic(first, second);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 0);
    }

    /*//////////////////////////////////////////////////////////////
                           EVENT ASSERTIONS
    //////////////////////////////////////////////////////////////*/

    function _assertAuthorizationLog(
        Vm.Log memory entry,
        AuthorizationCompositionExecutor.Operation memory op
    ) internal view {
        AuthorizationMessage.Envelope memory e = op.envelope;

        assertEq(entry.emitter, address(s_controller));
        assertEq(entry.topics.length, 4);

        assertEq(
            entry.topics[0],
            keccak256(
                "AuthorizationExecuted(bytes32,address,address,uint8,address,uint256,uint256,bytes32)"
            )
        );

        assertEq(entry.topics[1], sha256(AuthorizationMessage.framed(e)));

        assertEq(entry.topics[2], bytes32(uint256(uint160(AUTHORITY))));

        assertEq(entry.topics[3], bytes32(uint256(uint160(address(s_executor)))));

        assertEq(entry.data, abi.encode(e.action, e.target, e.nonce, e.policyEpoch, e.evidenceHash));
    }

    function _assertParameterLogs(
        Vm.Log[] memory logs,
        uint256 offset,
        AuthorizationCompositionExecutor.Operation memory op,
        uint256 previousValue
    ) internal view {
        _assertAuthorizationLog(logs[offset], op);

        Vm.Log memory controllerLog = logs[offset + 1];
        Vm.Log memory targetLog = logs[offset + 2];

        assertEq(controllerLog.emitter, address(s_controller));
        assertEq(controllerLog.topics.length, 2);

        assertEq(controllerLog.topics[0], keccak256("ParameterChanged(bytes32,uint256,uint256)"));

        assertEq(controllerLog.topics[1], sha256(AuthorizationMessage.framed(op.envelope)));

        bytes memory transition = abi.encode(previousValue, op.envelope.argument);

        assertEq(controllerLog.data, transition);

        assertEq(targetLog.emitter, address(s_target));
        assertEq(targetLog.topics.length, 1);

        assertEq(targetLog.topics[0], keccak256("ParameterUpdated(uint256,uint256)"));

        assertEq(targetLog.data, transition);
    }

    function _assertControlLog(
        Vm.Log memory entry,
        AuthorizationCompositionExecutor.Operation memory op,
        bytes32 eventSignature,
        uint256 newEpoch
    ) internal view {
        assertEq(entry.emitter, address(s_controller));
        assertEq(entry.topics.length, 2);
        assertEq(entry.topics[0], eventSignature);

        assertEq(entry.topics[1], sha256(AuthorizationMessage.framed(op.envelope)));

        assertEq(entry.data, abi.encode(newEpoch));
    }

    /*//////////////////////////////////////////////////////////////
                           RESOURCE HELPERS
    //////////////////////////////////////////////////////////////*/

    function _countNonzeroBytes(bytes memory data) private pure returns (uint256 count) {
        for (uint256 i; i < data.length; ++i) {
            if (data[i] != bytes1(0)) {
                ++count;
            }
        }
    }

    function _calldataFloor(uint256 length, uint256 nonzero) private pure returns (uint256) {
        uint256 zero = length - nonzero;
        uint256 tokens = zero + 4 * nonzero;

        return 21_000 + 10 * tokens;
    }
}
