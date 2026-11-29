// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Vm} from "forge-std/Vm.sol";

import {AuthorizationMessage} from "../../../src/authorization/AuthorizationMessage.sol";

import {
    ProtectedAuthorizationController
} from "../../../src/authorization/ProtectedAuthorizationController.sol";

import {
    ControlledAdministrativeTarget
} from "../../../src/authorization/ControlledAdministrativeTarget.sol";

import {QorePqcKeyRegistry} from "../../../src/cryptography/qorechain/QorePqcKeyRegistry.sol";

import {
    IQorePqcKeyStatusPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";

import {
    IQorePqcVerifyPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcVerifyPrecompile.sol";

/// @title AuthorizationHandler
/// @notice Exercises Authorization v1 against an independent state model.
/// @dev Test-only harness. Native cryptographic verification is mocked.
contract AuthorizationHandler {
    /*//////////////////////////////////////////////////////////////
                                 ERRORS
    //////////////////////////////////////////////////////////////*/

    error UnexpectedOutcome(
        bool expectedSuccess, bool actualSuccess, bytes expectedResponse, bytes actualResponse
    );

    error ModelMismatch(bytes32 property);

    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    Vm private constant VM = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    uint256 private constant DIANA_CHAIN_ID = 9800;
    uint64 private constant NOW = 1_800_000_000;

    uint8 private constant SET_PARAMETER = 1;
    uint8 private constant INVALIDATE = 2;
    uint8 private constant SYNC_KEY = 3;
    uint8 private constant REVOKE = 4;

    uint8 public constant FAULT_COUNT = 12;

    address private constant ORIGINAL_OWNER = address(0xA11CE);
    address private constant AUTHORITY = address(0xA071);
    address private constant EXECUTOR = address(0xB0B);

    address private constant PQC_VERIFY = address(0x0A01);
    address private constant PQC_KEY_STATUS = address(0x0A02);

    /*//////////////////////////////////////////////////////////////
                                 TYPES
    //////////////////////////////////////////////////////////////*/

    struct Attempt {
        AuthorizationMessage.Envelope envelope;
        bytes approvedMessage;
        address caller;
        bool rotatedKey;
        bytes expectedError;
    }

    /*//////////////////////////////////////////////////////////////
                          FIXTURE CONFIGURATION
    //////////////////////////////////////////////////////////////*/

    ControlledAdministrativeTarget public immutable i_target;
    ProtectedAuthorizationController public immutable i_controller;

    bytes32 public immutable i_targetCodeHash;
    bytes32 public immutable i_keyHash;
    bytes32 public immutable i_rotatedKeyHash;

    bytes private s_publicKey;
    bytes private s_rotatedKey;
    bytes private s_signature;

    /*//////////////////////////////////////////////////////////////
                             REFERENCE MODEL
    //////////////////////////////////////////////////////////////*/

    uint64 public s_time = NOW;
    bool public s_keyRotated;

    uint256 public s_nonce;
    uint256 public s_epoch = 1;
    uint256 public s_parameter = 10;
    bool public s_revoked;

    uint256 public s_rejections;
    uint256 public s_directRejections;
    uint256 public s_replaySkips;

    AuthorizationMessage.Envelope private s_lastAuthorization;

    AuthorizationMessage.Envelope private s_pendingAuthorization;
    bytes private s_pendingMessage;

    bool public s_hasPending;
    uint256 public s_pendingSkips;

    /*//////////////////////////////////////////////////////////////
                               BOOTSTRAP
    //////////////////////////////////////////////////////////////*/

    constructor() {
        VM.chainId(DIANA_CHAIN_ID);
        VM.warp(NOW);

        s_publicKey = new bytes(2592);
        s_publicKey[0] = 0x01;

        s_rotatedKey = new bytes(2592);
        s_rotatedKey[0] = 0x02;

        s_signature = new bytes(4627);
        s_signature[0] = 0x03;

        i_keyHash = sha256(s_publicKey);
        i_rotatedKeyHash = sha256(s_rotatedKey);

        _configureMocks(false, bytes(""));

        i_target = new ControlledAdministrativeTarget(ORIGINAL_OWNER, 10);
        i_targetCodeHash = address(i_target).codehash;

        i_controller =
            new ProtectedAuthorizationController(AUTHORITY, address(i_target), i_targetCodeHash);

        VM.prank(ORIGINAL_OWNER);
        i_target.transferOwnership(address(i_controller));

        assertModel();
    }

    /*//////////////////////////////////////////////////////////////
                          AUTHORIZED OPERATIONS
    //////////////////////////////////////////////////////////////*/

    function setParameter(uint256 value) external {
        _submitAuthorized(SET_PARAMETER, value);
    }

    function invalidate() external {
        _submitAuthorized(INVALIDATE, 0);
    }

    function revoke() external {
        _submitAuthorized(REVOKE, 0);
    }

    /*//////////////////////////////////////////////////////////////
                         ADVERSARIAL OPERATIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Exercises one independently selected authorization fault.
    function reject(uint8 fault, uint256 value) external {
        fault %= FAULT_COUNT;

        Attempt memory a;

        a.envelope = _envelope(SET_PARAMETER, value);
        a.caller = EXECUTOR;

        if (fault == 0) {
            // No valid signature is approved.
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidSignature.selector);
        } else if (fault == 1) {
            a.caller = ORIGINAL_OWNER;
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidExecutor.selector);
        } else if (fault == 2) {
            a.envelope.nonce = s_nonce + 1;
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidNonce.selector);
        } else if (fault == 3) {
            a.envelope.policyEpoch = s_epoch - 1;
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidEpoch.selector);
        } else if (fault == 4) {
            a.envelope.validAfter = s_time - 3600;
            a.envelope.validBefore = s_time;
            a.expectedError = abi.encodeWithSelector(
                ProtectedAuthorizationController.AuthorizationNotActive.selector
            );
        } else if (fault == 5) {
            a.envelope.validAfter = s_time + 1;
            a.envelope.validBefore = s_time + 3600;
            a.expectedError = abi.encodeWithSelector(
                ProtectedAuthorizationController.AuthorizationNotActive.selector
            );
        } else if (fault == 6) {
            // Preserve the approved bytes before changing the operation.
            a.approvedMessage = AuthorizationMessage.framed(a.envelope);
            a.envelope.argument ^= 1;
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidSignature.selector);
        } else if (fault == 7) {
            a.envelope.expectedState ^= bytes32(uint256(1));
            a.expectedError = abi.encodeWithSelector(
                ProtectedAuthorizationController.ExpectedStateMismatch.selector
            );
        } else if (fault == 8) {
            a.rotatedKey = true;
            a.expectedError = abi.encodeWithSelector(
                QorePqcKeyRegistry.KeyCommitmentMismatch.selector, i_keyHash, i_rotatedKeyHash
            );
        } else if (fault == 9) {
            a.envelope.action = SYNC_KEY;
            a.envelope.target = address(i_controller);
            a.envelope.argument = 0;
            a.envelope.expectedState = _modelControlState();
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.UnsupportedAction.selector);
        } else if (fault == 10) {
            a.envelope.chainId = DIANA_CHAIN_ID + 1;
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidNetwork.selector);
        } else {
            a.envelope.controller = address(0xBAD);
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidController.selector);
        }

        // All faults except missing approval and modified signed bytes
        // receive approval for the submitted message.
        if (fault != 0 && fault != 6) {
            a.approvedMessage = AuthorizationMessage.framed(a.envelope);
        }

        _run(a);
    }

    /// @notice Prepares an authorization without executing it.
    /// @dev The approved message remains unchanged until replaced.
    function stageParameter(uint256 value, uint16 lifetimeSeed) external {
        uint64 lifetime = uint64(lifetimeSeed % 3600) + 1;

        AuthorizationMessage.Envelope memory e = _envelope(SET_PARAMETER, value);

        e.validBefore = e.validAfter + lifetime;

        s_pendingAuthorization = e;
        s_pendingMessage = AuthorizationMessage.framed(e);
        s_hasPending = true;

        assertModel();
    }

    /// @notice Submits the original pending authorization.
    function submitPending() external {
        if (!s_hasPending) {
            ++s_pendingSkips;
            assertModel();
            return;
        }

        Attempt memory a;

        a.envelope = s_pendingAuthorization;
        a.approvedMessage = s_pendingMessage;
        a.caller = EXECUTOR;

        // Predict the result without regenerating signed fields.
        if (a.envelope.policyEpoch != s_epoch) {
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidEpoch.selector);
        } else if (a.envelope.nonce != s_nonce) {
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidNonce.selector);
        } else if (s_time < a.envelope.validAfter || s_time >= a.envelope.validBefore) {
            a.expectedError = abi.encodeWithSelector(
                ProtectedAuthorizationController.AuthorizationNotActive.selector
            );
        }

        _run(a);
    }

    /// @notice Models monotonic advancement of consensus time.
    function advanceTime(uint32 secondsToAdvance) external {
        s_time += uint64(secondsToAdvance % 7201);

        VM.warp(s_time);

        assertModel();
    }

    /// @notice Models a persistent change of the registered native key.
    /// @dev Does not imply that native rotation has been exercised.
    function rotateKey() external {
        s_keyRotated = true;

        _configureMocks(true, bytes(""));

        assertModel();
    }

    /// @notice Reuses the most recently accepted authorization.
    function replay() external {
        if (s_nonce == 0) {
            ++s_replaySkips;
            assertModel();
            return;
        }

        Attempt memory a;

        a.envelope = s_lastAuthorization;
        a.approvedMessage = AuthorizationMessage.framed(a.envelope);
        a.caller = EXECUTOR;

        // Epoch validation precedes nonce validation.
        if (a.envelope.policyEpoch != s_epoch) {
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidEpoch.selector);
        } else {
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.InvalidNonce.selector);
        }

        _run(a);
    }

    /// @notice Attempts to bypass the controller through the target.
    function directCall(bool useOriginalOwner, bool transferOwnership, uint256 value) external {
        address caller = useOriginalOwner ? ORIGINAL_OWNER : EXECUTOR;

        bytes memory callData;

        if (transferOwnership) {
            callData = abi.encodeCall(ControlledAdministrativeTarget.transferOwnership, (caller));
        } else {
            callData = abi.encodeCall(ControlledAdministrativeTarget.setParameter, (value));
        }

        VM.prank(caller);

        (bool success, bytes memory response) = address(i_target).call(callData);

        _checkOutcome(
            success,
            response,
            abi.encodeWithSelector(ControlledAdministrativeTarget.UnauthorizedOwner.selector)
        );

        ++s_directRejections;

        assertModel();
    }

    /*//////////////////////////////////////////////////////////////
                            MODEL ASSERTIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Compares committed contract state with the reference model.
    function assertModel() public view {
        if (VM.getBlockTimestamp() != s_time) {
            revert ModelMismatch("consensus time");
        }

        if (i_controller.s_nextNonce() != s_nonce) {
            revert ModelMismatch("nonce");
        }

        if (i_controller.s_policyEpoch() != s_epoch) {
            revert ModelMismatch("epoch");
        }

        if (i_controller.s_revoked() != s_revoked) {
            revert ModelMismatch("revocation");
        }

        if (i_controller.s_admittedKeyHash() != i_keyHash) {
            revert ModelMismatch("admitted key");
        }

        if (!i_controller.s_previouslyAdmittedKeys(i_keyHash)) {
            revert ModelMismatch("initial key history");
        }

        if (i_controller.s_previouslyAdmittedKeys(i_rotatedKeyHash)) {
            revert ModelMismatch("rotated key history");
        }

        if (i_controller.i_authority() != AUTHORITY) {
            revert ModelMismatch("authority");
        }

        if (i_controller.i_target() != address(i_target)) {
            revert ModelMismatch("target");
        }

        if (i_controller.i_targetCodeHash() != i_targetCodeHash) {
            revert ModelMismatch("target commitment");
        }

        if (address(i_target).codehash != i_targetCodeHash) {
            revert ModelMismatch("target runtime");
        }

        if (i_target.owner() != address(i_controller)) {
            revert ModelMismatch("target ownership");
        }

        if (i_target.parameter() != s_parameter) {
            revert ModelMismatch("target parameter");
        }

        if (i_controller.controlState() != _modelControlState()) {
            revert ModelMismatch("control state");
        }

        if (i_controller.targetState() != _modelTargetState()) {
            revert ModelMismatch("target state");
        }
    }

    /*//////////////////////////////////////////////////////////////
                           EXECUTION AND MODEL
    //////////////////////////////////////////////////////////////*/

    function _submitAuthorized(uint8 action, uint256 value) private {
        Attempt memory a;

        a.envelope = _envelope(action, value);
        a.approvedMessage = AuthorizationMessage.framed(a.envelope);
        a.caller = EXECUTOR;

        _run(a);
    }

    function _run(Attempt memory a) private {
        // Revocation dominates every protected authorization.
        if (s_revoked) {
            a.expectedError =
                abi.encodeWithSelector(ProtectedAuthorizationController.ControllerRevoked.selector);
        }

        // Registry eligibility is checked before signature validity.
        // Preserve earlier validation errors and terminal revocation.
        if (
            !s_revoked && s_keyRotated
                && (a.expectedError.length == 0
                    || keccak256(a.expectedError)
                        == keccak256(
                            abi.encodeWithSelector(
                                ProtectedAuthorizationController.InvalidSignature.selector
                            )
                        ))
        ) {
            a.expectedError = abi.encodeWithSelector(
                QorePqcKeyRegistry.KeyCommitmentMismatch.selector, i_keyHash, i_rotatedKeyHash
            );
        }

        _configureMocks(a.rotatedKey || s_keyRotated, a.approvedMessage);

        bytes memory callData =
            abi.encodeCall(ProtectedAuthorizationController.execute, (a.envelope, s_signature));

        VM.prank(a.caller);

        (bool success, bytes memory response) = address(i_controller).call(callData);

        _checkOutcome(success, response, a.expectedError);

        // Advance the model according to the predicted transition,
        // never by copying the controller's resulting state.
        if (a.expectedError.length == 0) {
            _advanceModel(a.envelope);
        } else {
            ++s_rejections;
        }

        // Restore persistent registry state and discard transient approval.
        _configureMocks(s_keyRotated, bytes(""));

        assertModel();
    }

    function _advanceModel(AuthorizationMessage.Envelope memory e) private {
        ++s_nonce;

        if (e.action == SET_PARAMETER) {
            s_parameter = e.argument;
        } else if (e.action == INVALIDATE) {
            ++s_epoch;
        } else if (e.action == REVOKE) {
            ++s_epoch;
            s_revoked = true;
        } else {
            revert ModelMismatch("unsupported transition");
        }

        s_lastAuthorization = e;
    }

    function _checkOutcome(bool success, bytes memory response, bytes memory expectedError)
        private
        pure
    {
        bool expectedSuccess = expectedError.length == 0;

        if (success != expectedSuccess || keccak256(response) != keccak256(expectedError)) {
            revert UnexpectedOutcome(expectedSuccess, success, expectedError, response);
        }
    }

    /*//////////////////////////////////////////////////////////////
                          INDEPENDENT COMMITMENTS
    //////////////////////////////////////////////////////////////*/

    function _modelControlState() private view returns (bytes32) {
        return keccak256(abi.encode(AUTHORITY, i_keyHash, s_epoch, s_nonce, s_revoked));
    }

    function _modelTargetState() private view returns (bytes32) {
        return keccak256(
            abi.encode(address(i_target), i_targetCodeHash, address(i_controller), s_parameter)
        );
    }

    function _envelope(uint8 action, uint256 argument)
        private
        view
        returns (AuthorizationMessage.Envelope memory e)
    {
        e.chainId = DIANA_CHAIN_ID;
        e.controller = address(i_controller);
        e.authority = AUTHORITY;
        e.executor = EXECUTOR;

        e.target = action == SET_PARAMETER ? address(i_target) : address(i_controller);

        e.action = action;
        e.argument = argument;

        e.expectedState = action == SET_PARAMETER ? _modelTargetState() : _modelControlState();

        e.keyHash = i_keyHash;
        e.policyEpoch = s_epoch;
        e.nonce = s_nonce;

        e.validAfter = s_time;
        e.validBefore = s_time + 3600;

        e.evidenceHash = sha256(bytes("stateful-authorization"));
    }

    /*//////////////////////////////////////////////////////////////
                             NATIVE TEST DOUBLES
    //////////////////////////////////////////////////////////////*/

    function _configureMocks(bool rotatedKey, bytes memory approvedMessage) private {
        // Prevent approvals from earlier operations leaking into
        // the current verification scenario.
        VM.clearMockedCalls();

        bytes memory currentKey = rotatedKey ? s_rotatedKey : s_publicKey;

        VM.mockCall(
            PQC_KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (AUTHORITY)),
            abi.encode(true, uint8(1), currentKey, true)
        );

        VM.mockCall(
            PQC_VERIFY,
            abi.encodePacked(IQorePqcVerifyPrecompile.pqcVerify.selector),
            abi.encode(false)
        );

        if (approvedMessage.length != 0) {
            VM.mockCall(
                PQC_VERIFY,
                abi.encodeCall(
                    IQorePqcVerifyPrecompile.pqcVerify, (currentKey, s_signature, approvedMessage)
                ),
                abi.encode(true)
            );
        }
    }
}
