// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {DeployVigiver} from "../../../script/deploy/DeployVigiver.s.sol";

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

contract DeployVigiverTest is Test {
    address private constant AUTHORITY = address(0xA11CE);
    address private constant DEPLOYER = address(0xD3);
    address private constant KEY_STATUS = address(0x0A02);

    uint256 private constant INITIAL_PARAMETER = 10;

    DeployVigiver private s_script;

    bytes32 private s_authorityKeyHash;

    function setUp() public {
        vm.chainId(9800);

        s_script = new DeployVigiver();

        bytes memory authorityKey = new bytes(2592);
        authorityKey[0] = 0x01;

        bytes memory deployerKey = new bytes(2592);
        deployerKey[0] = 0x02;

        s_authorityKeyHash = sha256(authorityKey);

        _mockKey(AUTHORITY, authorityKey);
        _mockKey(DEPLOYER, deployerKey);
    }

    function testDeploysTargetWithExplicitInitialState() public {
        ControlledAdministrativeTarget target = _deployTarget();

        assertEq(target.owner(), DEPLOYER);
        assertEq(target.parameter(), INITIAL_PARAMETER);

        assertEq(
            address(target).codehash, keccak256(type(ControlledAdministrativeTarget).runtimeCode)
        );
    }

    function testDeploysControllerWithoutMigratingOwnership() public {
        ControlledAdministrativeTarget target = _deployTarget();

        ProtectedAuthorizationController controller = _deployController(target);

        assertEq(controller.i_authority(), AUTHORITY);
        assertEq(controller.i_target(), address(target));
        assertEq(controller.i_targetCodeHash(), address(target).codehash);

        assertEq(controller.s_admittedKeyHash(), s_authorityKeyHash);
        assertEq(controller.s_policyEpoch(), 1);
        assertEq(controller.s_nextNonce(), 0);

        assertFalse(controller.s_revoked());
        assertTrue(controller.s_previouslyAdmittedKeys(s_authorityKeyHash));

        assertEq(
            controller.controlState(),
            keccak256(abi.encode(AUTHORITY, s_authorityKeyHash, uint256(1), uint256(0), false))
        );

        assertEq(target.owner(), DEPLOYER);
        assertEq(target.parameter(), INITIAL_PARAMETER);
    }

    function testRejectsWrongNetworkForBothStages() public {
        ControlledAdministrativeTarget target = _deployTarget();

        vm.chainId(421_614);

        vm.expectRevert(DeployVigiver.UnsupportedNetwork.selector);
        _deployTarget();

        vm.expectRevert(DeployVigiver.UnsupportedNetwork.selector);
        _deployController(target);
    }

    function testRejectsIdenticalAuthorityAndDeployer() public {
        vm.expectRevert(DeployVigiver.InvalidConfiguration.selector);

        s_script.runTarget(AUTHORITY, AUTHORITY, s_authorityKeyHash, INITIAL_PARAMETER);
    }

    function testRejectsZeroAuthority() public {
        vm.expectRevert(DeployVigiver.InvalidConfiguration.selector);

        s_script.runTarget(DEPLOYER, address(0), s_authorityKeyHash, INITIAL_PARAMETER);
    }

    function testRejectsUnexpectedAuthorityKey() public {
        bytes32 wrongHash = bytes32(uint256(1));

        vm.expectRevert(
            abi.encodeWithSelector(
                QorePqcKeyRegistry.KeyCommitmentMismatch.selector, wrongHash, s_authorityKeyHash
            )
        );

        s_script.runTarget(DEPLOYER, AUTHORITY, wrongHash, INITIAL_PARAMETER);
    }

    function testRejectsUnregisteredDeployer() public {
        vm.mockCall(
            KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (DEPLOYER)),
            abi.encode(false, uint8(0), new bytes(0), false)
        );

        vm.expectRevert(QorePqcKeyRegistry.KeyNotRegistered.selector);

        _deployTarget();
    }

    function testRejectsAuthorityKeyChangeBetweenStages() public {
        ControlledAdministrativeTarget target = _deployTarget();

        bytes memory replacementKey = new bytes(2592);
        replacementKey[0] = 0x03;

        _mockKey(AUTHORITY, replacementKey);

        vm.expectRevert(
            abi.encodeWithSelector(
                QorePqcKeyRegistry.KeyCommitmentMismatch.selector,
                s_authorityKeyHash,
                sha256(replacementKey)
            )
        );

        _deployController(target);
    }

    function testRejectsUnknownTargetRuntime() public {
        vm.expectRevert(DeployVigiver.TargetRuntimeMismatch.selector);

        s_script.runController(
            DEPLOYER, AUTHORITY, s_authorityKeyHash, address(this), INITIAL_PARAMETER
        );
    }

    function testRejectsUnexpectedTargetOwner() public {
        ControlledAdministrativeTarget target =
            new ControlledAdministrativeTarget(address(this), INITIAL_PARAMETER);

        vm.expectRevert(DeployVigiver.TargetStateMismatch.selector);

        _deployController(target);
    }

    function testRejectsUnexpectedTargetParameter() public {
        ControlledAdministrativeTarget target =
            new ControlledAdministrativeTarget(DEPLOYER, INITIAL_PARAMETER + 1);

        vm.expectRevert(DeployVigiver.TargetStateMismatch.selector);

        _deployController(target);
    }

    function _deployTarget() private returns (ControlledAdministrativeTarget) {
        return s_script.runTarget(DEPLOYER, AUTHORITY, s_authorityKeyHash, INITIAL_PARAMETER);
    }

    function _deployController(ControlledAdministrativeTarget target)
        private
        returns (ProtectedAuthorizationController)
    {
        return s_script.runController(
            DEPLOYER, AUTHORITY, s_authorityKeyHash, address(target), INITIAL_PARAMETER
        );
    }

    function _mockKey(address account, bytes memory publicKey) private {
        vm.mockCall(
            KEY_STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (account)),
            abi.encode(true, uint8(1), publicKey, true)
        );
    }
}
