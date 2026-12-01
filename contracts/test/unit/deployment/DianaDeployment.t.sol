// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {DeployVigiver} from "../../../script/deploy/DeployVigiver.s.sol";
import {DianaPreflight} from "../../../script/helpers/DianaPreflight.sol";

import {
    ControlledAdministrativeTarget
} from "../../../src/authorization/ControlledAdministrativeTarget.sol";

import {
    ProtectedAuthorizationController
} from "../../../src/authorization/ProtectedAuthorizationController.sol";

import {QorePqcKeyRegistry} from "../../../src/cryptography/qorechain/QorePqcKeyRegistry.sol";

import {
    IQorePqcKeyStatusPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";

contract DianaDeploymentHarness is DeployVigiver {
    mapping(bytes32 => bytes) private s_responses;

    function setResponse(address from, address to, bytes memory input, bytes memory response)
        external
    {
        s_responses[keccak256(abi.encode(from, to, input))] = response;
    }

    function _remoteCall(address from, address to, bytes memory input)
        internal
        view
        override
        returns (bytes memory)
    {
        return s_responses[keccak256(abi.encode(from, to, input))];
    }
}

contract DianaDeploymentTest is Test {
    address private constant DEPLOYER = address(0xD3);
    address private constant AUTHORITY = address(0xA11CE);
    address private constant KEY_STATUS = address(0x0A02);

    uint256 private constant INITIAL_PARAMETER = 10;

    DianaDeploymentHarness private s_script;

    bytes private s_authorityKey;
    bytes private s_deployerKey;
    bytes32 private s_authorityKeyHash;

    function setUp() public {
        vm.chainId(9800);

        s_script = new DianaDeploymentHarness();

        s_authorityKey = new bytes(2592);
        s_authorityKey[0] = 0x01;

        s_deployerKey = new bytes(2592);
        s_deployerKey[0] = 0x02;

        s_authorityKeyHash = sha256(s_authorityKey);

        _setKeyResponse(DEPLOYER, abi.encode(true, uint8(1), s_deployerKey, true));

        _setKeyResponse(AUTHORITY, abi.encode(true, uint8(1), s_authorityKey, true));

        _setTargetResponse(type(ControlledAdministrativeTarget).runtimeCode);
    }

    function testRemoteTargetRuntimeMatchesLocalCreation() public {
        ControlledAdministrativeTarget target = _deployTarget();

        assertEq(target.owner(), DEPLOYER);
        assertEq(target.parameter(), INITIAL_PARAMETER);

        assertEq(
            address(target).codehash, keccak256(type(ControlledAdministrativeTarget).runtimeCode)
        );
    }

    function testRejectsEmptyRemoteKeyResponse() public {
        _setKeyResponse(DEPLOYER, new bytes(0));

        vm.expectRevert(
            abi.encodeWithSelector(
                DianaPreflight.InvalidRemoteKeyResponse.selector, DEPLOYER, uint256(0)
            )
        );

        _deployTarget();
    }

    function testRejectsNoncanonicalRemoteKeyResponse() public {
        bytes memory response = abi.encode(true, uint8(1), s_authorityKey, true);

        assembly ("memory-safe") {
            mstore(add(response, 96), 160)
        }

        _setKeyResponse(AUTHORITY, response);

        vm.expectRevert(QorePqcKeyRegistry.InvalidPqcKeyStatusResponse.selector);

        _deployTarget();
    }

    function testRejectsUnregisteredRemoteAuthority() public {
        _setKeyResponse(AUTHORITY, abi.encode(false, uint8(0), new bytes(0), false));

        vm.expectRevert(QorePqcKeyRegistry.KeyNotRegistered.selector);

        _deployTarget();
    }

    function testRejectsRemoteAuthorityWithoutPossession() public {
        _setKeyResponse(AUTHORITY, abi.encode(true, uint8(1), s_authorityKey, false));

        vm.expectRevert(QorePqcKeyRegistry.PossessionNotProven.selector);

        _deployTarget();
    }

    function testRejectsChangedRemoteAuthorityCommitment() public {
        bytes memory replacement = new bytes(2592);
        replacement[0] = 0x03;

        _setKeyResponse(AUTHORITY, abi.encode(true, uint8(1), replacement, true));

        vm.expectRevert(
            abi.encodeWithSelector(
                QorePqcKeyRegistry.KeyCommitmentMismatch.selector,
                s_authorityKeyHash,
                sha256(replacement)
            )
        );

        _deployTarget();
    }

    function testRejectsRemoteTargetRuntimeMismatch() public {
        _setTargetResponse(hex"00");

        vm.expectRevert(DianaPreflight.RemoteRuntimeMismatch.selector);

        _deployTarget();
    }

    function testRejectsEmptyRemoteCreationResult() public {
        _setTargetResponse(new bytes(0));

        vm.expectRevert(DianaPreflight.RemoteRuntimeMismatch.selector);

        _deployTarget();
    }

    function testRejectsUnsupportedNetwork() public {
        vm.chainId(421_614);

        vm.expectRevert(DeployVigiver.UnsupportedNetwork.selector);

        _deployTarget();
    }

    function testControllerUsesOriginalConstructorAndPreservesOwnership() public {
        ControlledAdministrativeTarget target = _deployTarget();

        bytes32 targetCodeHash = address(target).codehash;

        // Construct a reference runtime using the original controller.
        vm.mockCall(
            KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (AUTHORITY)),
            abi.encode(true, uint8(1), s_authorityKey, true)
        );

        ProtectedAuthorizationController referenceController =
            new ProtectedAuthorizationController(AUTHORITY, address(target), targetCodeHash);

        bytes memory referenceRuntime = address(referenceController).code;

        vm.clearMockedCalls();

        _setControllerResponse(address(target), targetCodeHash, referenceRuntime);

        ProtectedAuthorizationController controller = _deployController(address(target));

        assertEq(address(controller).codehash, keccak256(referenceRuntime));

        assertEq(controller.i_authority(), AUTHORITY);
        assertEq(controller.i_target(), address(target));
        assertEq(controller.s_admittedKeyHash(), s_authorityKeyHash);
        assertEq(controller.s_policyEpoch(), 1);
        assertEq(controller.s_nextNonce(), 0);
        assertFalse(controller.s_revoked());

        assertEq(target.owner(), DEPLOYER);
        assertEq(target.parameter(), INITIAL_PARAMETER);
    }

    function testRejectsRemoteControllerRuntimeMismatch() public {
        ControlledAdministrativeTarget target = _deployTarget();

        _setControllerResponse(address(target), address(target).codehash, hex"00");

        vm.expectRevert(DianaPreflight.RemoteRuntimeMismatch.selector);

        _deployController(address(target));
    }

    function _deployTarget() private returns (ControlledAdministrativeTarget) {
        return s_script.runTargetDiana(DEPLOYER, AUTHORITY, s_authorityKeyHash, INITIAL_PARAMETER);
    }

    function _deployController(address target) private returns (ProtectedAuthorizationController) {
        return s_script.runControllerDiana(
            DEPLOYER, AUTHORITY, s_authorityKeyHash, target, INITIAL_PARAMETER
        );
    }

    function _setKeyResponse(address account, bytes memory response) private {
        s_script.setResponse(
            DEPLOYER,
            KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (account)),
            response
        );
    }

    function _setTargetResponse(bytes memory runtime) private {
        s_script.setResponse(
            DEPLOYER,
            address(0),
            abi.encodePacked(
                type(ControlledAdministrativeTarget).creationCode,
                abi.encode(DEPLOYER, INITIAL_PARAMETER)
            ),
            runtime
        );
    }

    function _setControllerResponse(address target, bytes32 targetCodeHash, bytes memory runtime)
        private
    {
        s_script.setResponse(
            DEPLOYER,
            address(0),
            abi.encodePacked(
                type(ProtectedAuthorizationController).creationCode,
                abi.encode(AUTHORITY, target, targetCodeHash)
            ),
            runtime
        );
    }
}
