// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Vm} from "forge-std/Vm.sol";

import {Test} from "forge-std/Test.sol";

import {
    ControlledAdministrativeTarget
} from "../../../src/authorization/ControlledAdministrativeTarget.sol";

import {
    ProtectedAuthorizationController
} from "../../../src/authorization/ProtectedAuthorizationController.sol";

import {AuthorizationMessage} from "../../../src/authorization/AuthorizationMessage.sol";

import {
    IQorePqcKeyStatusPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";

import {
    IQorePqcVerifyPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcVerifyPrecompile.sol";

contract ControlledTargetMigrationTest is Test {
    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    uint256 private constant DIANA_CHAIN_ID = 9800;
    uint64 private constant NOW = 1_800_000_000;

    address private constant ORIGINAL_OWNER = address(0xA11CE);
    address private constant AUTHORITY = address(0xA071);
    address private constant EXECUTOR = address(0xB0B);
    address private constant DEPLOYER = address(0xD3);

    address private constant PQC_VERIFY = address(0x0A01);
    address private constant PQC_KEY_STATUS = address(0x0A02);

    /*//////////////////////////////////////////////////////////////
                                  STATE
    //////////////////////////////////////////////////////////////*/

    ControlledAdministrativeTarget private s_target;
    ProtectedAuthorizationController private s_controller;

    bytes private s_publicKey;
    bytes private s_signature;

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

        vm.mockCall(
            PQC_KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (AUTHORITY)),
            abi.encode(true, uint8(1), s_publicKey, true)
        );

        // Reject every verification unless explicitly approved.
        vm.mockCall(
            PQC_VERIFY,
            abi.encodePacked(IQorePqcVerifyPrecompile.pqcVerify.selector),
            abi.encode(false)
        );

        vm.prank(DEPLOYER);

        s_target = new ControlledAdministrativeTarget(ORIGINAL_OWNER, 10);

        vm.prank(DEPLOYER);

        s_controller = new ProtectedAuthorizationController(
            AUTHORITY, address(s_target), address(s_target).codehash
        );
    }

    /*//////////////////////////////////////////////////////////////
                          MIGRATION PROPERTIES
    //////////////////////////////////////////////////////////////*/

    function testDeploymentDoesNotEstablishTargetAuthority() public {
        assertEq(s_target.owner(), ORIGINAL_OWNER);
        assertEq(s_controller.s_nextNonce(), 0);

        vm.expectRevert(ProtectedAuthorizationController.TargetOwnershipMismatch.selector);

        s_controller.targetState();
    }

    function testAuthorizedExecutionRequiresOwnershipMigration() public {
        AuthorizationMessage.Envelope memory e = _authorization(200);

        _approve(e);

        vm.expectRevert(ProtectedAuthorizationController.TargetOwnershipMismatch.selector);

        vm.prank(EXECUTOR);

        s_controller.execute(e, s_signature);

        assertEq(s_target.parameter(), 10);
        assertEq(s_controller.s_nextNonce(), 0);

        _migrate();

        vm.prank(EXECUTOR);

        s_controller.execute(e, s_signature);

        assertEq(s_target.parameter(), 200);
        assertEq(s_target.owner(), address(s_controller));
        assertEq(s_controller.s_nextNonce(), 1);
        assertEq(s_controller.s_policyEpoch(), 1);
    }

    function testEmitsExactComposedTransition() public {
        _migrate();

        AuthorizationMessage.Envelope memory e = _authorization(200);

        _approve(e);

        bytes32 authorizationId = sha256(AuthorizationMessage.framed(e));

        vm.recordLogs();

        vm.prank(EXECUTOR);

        s_controller.execute(e, s_signature);

        Vm.Log[] memory logs = vm.getRecordedLogs();

        assertEq(logs.length, 3);

        // The target emits its actual state transition last.
        assertEq(logs[2].emitter, address(s_target));
        assertEq(logs[2].topics.length, 1);
        assertEq(logs[2].topics[0], keccak256("ParameterUpdated(uint256,uint256)"));
        assertEq(logs[2].data, abi.encode(uint256(10), e.argument));

        // The controller emits the authorization event first.
        assertEq(logs[0].emitter, address(s_controller));
        assertEq(logs[0].topics.length, 4);
        assertEq(
            logs[0].topics[0],
            keccak256(
                "AuthorizationExecuted(bytes32,address,address,uint8,address,uint256,uint256,bytes32)"
            )
        );
        assertEq(logs[0].topics[1], authorizationId);
        assertEq(logs[0].topics[2], bytes32(uint256(uint160(AUTHORITY))));
        assertEq(logs[0].topics[3], bytes32(uint256(uint160(EXECUTOR))));
        assertEq(
            logs[0].data, abi.encode(e.action, e.target, e.nonce, e.policyEpoch, e.evidenceHash)
        );

        // The controller emits the parameter event second.
        assertEq(logs[1].emitter, address(s_controller));
        assertEq(logs[1].topics.length, 2);
        assertEq(logs[1].topics[0], keccak256("ParameterChanged(bytes32,uint256,uint256)"));
        assertEq(logs[1].topics[1], authorizationId);
        assertEq(logs[1].data, abi.encode(uint256(10), e.argument));

        assertEq(s_target.parameter(), 200);
        assertEq(s_target.owner(), address(s_controller));
        assertEq(s_controller.s_nextNonce(), 1);
        assertEq(s_controller.s_policyEpoch(), 1);
        assertFalse(s_controller.s_revoked());
    }

    function testFormerOwnerCannotBypassControllerAfterMigration() public {
        _migrate();

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(ORIGINAL_OWNER);

        s_target.setParameter(200);

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(ORIGINAL_OWNER);

        s_target.transferOwnership(ORIGINAL_OWNER);

        assertEq(s_target.owner(), address(s_controller));
        assertEq(s_target.parameter(), 10);
        assertEq(s_controller.s_nextNonce(), 0);
    }

    function testExecutorCannotBypassControllerAfterMigration() public {
        _migrate();

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(EXECUTOR);

        s_target.setParameter(200);

        assertEq(s_target.parameter(), 10);
        assertEq(s_controller.s_nextNonce(), 0);
    }

    function testConventionalCredentialCannotReplacePqcAuthorization() public {
        _migrate();

        AuthorizationMessage.Envelope memory e = _authorization(200);

        e.executor = ORIGINAL_OWNER;

        vm.expectRevert(ProtectedAuthorizationController.InvalidSignature.selector);

        vm.prank(ORIGINAL_OWNER);

        s_controller.execute(e, s_signature);

        assertEq(s_target.parameter(), 10);
        assertEq(s_target.owner(), address(s_controller));
        assertEq(s_controller.s_nextNonce(), 0);
    }

    function testRejectsStaleProposalAfterOwnershipMigration() public {
        AuthorizationMessage.Envelope memory e = _authorization(200);

        _approve(e);

        // The legitimate owner modifies the target before migrating.
        vm.prank(ORIGINAL_OWNER);

        s_target.setParameter(11);

        _migrate();

        vm.expectRevert(ProtectedAuthorizationController.ExpectedStateMismatch.selector);

        vm.prank(EXECUTOR);

        s_controller.execute(e, s_signature);

        assertEq(s_target.parameter(), 11);
        assertEq(s_target.owner(), address(s_controller));
        assertEq(s_controller.s_nextNonce(), 0);
    }

    /*//////////////////////////////////////////////////////////////
                                 HELPERS
    //////////////////////////////////////////////////////////////*/

    function _migrate() internal {
        vm.prank(ORIGINAL_OWNER);

        s_target.transferOwnership(address(s_controller));
    }

    function _authorization(uint256 newValue)
        internal
        view
        returns (AuthorizationMessage.Envelope memory e)
    {
        e.chainId = DIANA_CHAIN_ID;
        e.controller = address(s_controller);
        e.authority = AUTHORITY;
        e.executor = EXECUTOR;

        e.target = address(s_target);
        e.action = 1;
        e.argument = newValue;

        e.expectedState = keccak256(
            abi.encode(
                address(s_target),
                address(s_target).codehash,
                address(s_controller),
                s_target.parameter()
            )
        );

        e.keyHash = sha256(s_publicKey);
        e.policyEpoch = 1;
        e.nonce = 0;

        e.validAfter = NOW;
        e.validBefore = NOW + 3600;

        e.evidenceHash = sha256(bytes("controlled-target-migration"));
    }

    function _approve(AuthorizationMessage.Envelope memory e) internal {
        vm.mockCall(
            PQC_VERIFY,
            abi.encodeCall(
                IQorePqcVerifyPrecompile.pqcVerify,
                (s_publicKey, s_signature, AuthorizationMessage.framed(e))
            ),
            abi.encode(true)
        );
    }
}
