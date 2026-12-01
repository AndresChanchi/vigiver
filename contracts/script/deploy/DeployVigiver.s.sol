// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {DianaPreflight} from "../helpers/DianaPreflight.sol";

import {
    ControlledAdministrativeTarget
} from "../../src/authorization/ControlledAdministrativeTarget.sol";

import {
    ProtectedAuthorizationController
} from "../../src/authorization/ProtectedAuthorizationController.sol";

import {QorePqcKeyRegistry} from "../../src/cryptography/qorechain/QorePqcKeyRegistry.sol";

/// @title DeployVigiver
/// @notice Reproducible, explicitly staged Diana deployment.
/// @dev Each entry point prepares exactly one creation transaction.
///      Ownership migration is deliberately excluded.
contract DeployVigiver is DianaPreflight {
    /*//////////////////////////////////////////////////////////////
                                 ERRORS
    //////////////////////////////////////////////////////////////*/

    error UnsupportedNetwork();
    error InvalidConfiguration();
    error TargetRuntimeMismatch();
    error TargetStateMismatch();
    error ControllerStateMismatch();

    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    uint256 private constant DIANA_CHAIN_ID = 9800;

    /*//////////////////////////////////////////////////////////////
                              DEPLOY TARGET
    //////////////////////////////////////////////////////////////*/

    function runTarget(
        address deployer,
        address authority,
        bytes32 expectedAuthorityKeyHash,
        uint256 initialParameter
    ) public returns (ControlledAdministrativeTarget target) {
        _validateConfiguration(deployer, authority, expectedAuthorityKeyHash);

        vm.broadcast(deployer);

        target = new ControlledAdministrativeTarget(deployer, initialParameter);

        _validateTarget(target, deployer, initialParameter);
    }

    /*//////////////////////////////////////////////////////////////
                            DEPLOY CONTROLLER
    //////////////////////////////////////////////////////////////*/

    function runController(
        address deployer,
        address authority,
        bytes32 expectedAuthorityKeyHash,
        address targetAddress,
        uint256 initialParameter
    ) public returns (ProtectedAuthorizationController controller) {
        _validateConfiguration(deployer, authority, expectedAuthorityKeyHash);

        ControlledAdministrativeTarget target = ControlledAdministrativeTarget(targetAddress);

        _validateTarget(target, deployer, initialParameter);

        bytes32 expectedTargetCodeHash = keccak256(type(ControlledAdministrativeTarget).runtimeCode);

        vm.broadcast(deployer);

        controller =
            new ProtectedAuthorizationController(authority, targetAddress, expectedTargetCodeHash);

        _validateController(
            controller, authority, targetAddress, expectedTargetCodeHash, expectedAuthorityKeyHash
        );

        _validateTarget(target, deployer, initialParameter);
    }

    /*//////////////////////////////////////////////////////////////
                           DIANA REMOTE DEPLOYMENT
    //////////////////////////////////////////////////////////////*/

    /// @notice Prepare target creation using actual Diana RPC state.
    function runTargetDiana(
        address deployer,
        address authority,
        bytes32 expectedAuthorityKeyHash,
        uint256 initialParameter
    ) external returns (ControlledAdministrativeTarget target) {
        _prepareDiana(deployer, authority, expectedAuthorityKeyHash);

        bytes memory remoteRuntime = _remoteCreation(
            deployer,
            abi.encodePacked(
                type(ControlledAdministrativeTarget).creationCode,
                abi.encode(deployer, initialParameter)
            )
        );

        target = runTarget(deployer, authority, expectedAuthorityKeyHash, initialParameter);

        _requireMatchingRuntime(address(target), remoteRuntime);

        vm.clearMockedCalls();
    }

    /// @notice Prepare controller creation using actual Diana RPC state.
    function runControllerDiana(
        address deployer,
        address authority,
        bytes32 expectedAuthorityKeyHash,
        address targetAddress,
        uint256 initialParameter
    ) external returns (ProtectedAuthorizationController controller) {
        _prepareDiana(deployer, authority, expectedAuthorityKeyHash);

        _validateTarget(ControlledAdministrativeTarget(targetAddress), deployer, initialParameter);

        bytes memory remoteRuntime = _remoteCreation(
            deployer,
            abi.encodePacked(
                type(ProtectedAuthorizationController).creationCode,
                abi.encode(
                    authority,
                    targetAddress,
                    keccak256(type(ControlledAdministrativeTarget).runtimeCode)
                )
            )
        );

        controller = runController(
            deployer, authority, expectedAuthorityKeyHash, targetAddress, initialParameter
        );

        _requireMatchingRuntime(address(controller), remoteRuntime);

        vm.clearMockedCalls();
    }

    function _prepareDiana(address deployer, address authority, bytes32 expectedAuthorityKeyHash)
        private
    {
        _validateInputs(deployer, authority, expectedAuthorityKeyHash);

        _replayKeyStatus(deployer, deployer);
        _replayKeyStatus(deployer, authority);

        _validateConfiguration(deployer, authority, expectedAuthorityKeyHash);
    }

    /*//////////////////////////////////////////////////////////////
                             CONFIGURATION
    //////////////////////////////////////////////////////////////*/

    function _validateConfiguration(
        address deployer,
        address authority,
        bytes32 expectedAuthorityKeyHash
    ) private view {
        _validateInputs(deployer, authority, expectedAuthorityKeyHash);

        QorePqcKeyRegistry.requireEligibleKey(deployer);

        QorePqcKeyRegistry.requireMatchingKey(authority, expectedAuthorityKeyHash);
    }

    function _validateInputs(address deployer, address authority, bytes32 expectedAuthorityKeyHash)
        private
        view
    {
        if (block.chainid != DIANA_CHAIN_ID) {
            revert UnsupportedNetwork();
        }

        if (
            deployer == address(0) || authority == address(0) || deployer == authority
                || expectedAuthorityKeyHash == bytes32(0)
        ) {
            revert InvalidConfiguration();
        }
    }

    /*//////////////////////////////////////////////////////////////
                              VERIFICATION
    //////////////////////////////////////////////////////////////*/

    function _validateTarget(
        ControlledAdministrativeTarget target,
        address expectedOwner,
        uint256 expectedParameter
    ) private view {
        bytes32 expectedRuntimeHash = keccak256(type(ControlledAdministrativeTarget).runtimeCode);

        if (address(target).code.length == 0 || address(target).codehash != expectedRuntimeHash) {
            revert TargetRuntimeMismatch();
        }

        if (target.owner() != expectedOwner || target.parameter() != expectedParameter) {
            revert TargetStateMismatch();
        }
    }

    function _validateController(
        ProtectedAuthorizationController controller,
        address authority,
        address target,
        bytes32 expectedTargetCodeHash,
        bytes32 expectedAuthorityKeyHash
    ) private view {
        bytes32 expectedControlState = keccak256(
            abi.encode(authority, expectedAuthorityKeyHash, uint256(1), uint256(0), false)
        );

        if (
            controller.i_authority() != authority || controller.i_target() != target
                || controller.i_targetCodeHash() != expectedTargetCodeHash
                || controller.s_admittedKeyHash() != expectedAuthorityKeyHash
                || controller.s_policyEpoch() != 1 || controller.s_nextNonce() != 0
                || controller.s_revoked()
                || !controller.s_previouslyAdmittedKeys(expectedAuthorityKeyHash)
                || controller.controlState() != expectedControlState
        ) {
            revert ControllerStateMismatch();
        }
    }
}
