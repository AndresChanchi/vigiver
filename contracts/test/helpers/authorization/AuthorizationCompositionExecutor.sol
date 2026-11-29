// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {AuthorizationMessage} from "../../../src/authorization/AuthorizationMessage.sol";

import {
    ProtectedAuthorizationController
} from "../../../src/authorization/ProtectedAuthorizationController.sol";

/// @title AuthorizationCompositionExecutor
/// @notice Exercises typed authorization composition in local tests.
/// @dev Test-only executor. Not intended for production deployment.
contract AuthorizationCompositionExecutor {
    /*//////////////////////////////////////////////////////////////
                                 ERRORS
    //////////////////////////////////////////////////////////////*/

    error SecondOperationFailed(bytes reason);

    /*//////////////////////////////////////////////////////////////
                                 TYPES
    //////////////////////////////////////////////////////////////*/

    struct Operation {
        AuthorizationMessage.Envelope envelope;
        bytes signature;
    }

    /*//////////////////////////////////////////////////////////////
                            CONFIGURATION
    //////////////////////////////////////////////////////////////*/

    ProtectedAuthorizationController public immutable i_controller;

    constructor(ProtectedAuthorizationController controller) {
        i_controller = controller;
    }

    /*//////////////////////////////////////////////////////////////
                           ATOMIC COMPOSITION
    //////////////////////////////////////////////////////////////*/

    /// @notice Executes two independently authorized operations.
    /// @dev Failure of either operation reverts the complete call.
    function executeAtomic(Operation calldata first, Operation calldata second) external {
        i_controller.execute(first.envelope, first.signature);

        i_controller.execute(second.envelope, second.signature);
    }

    /*//////////////////////////////////////////////////////////////
                         BEST-EFFORT COMPOSITION
    //////////////////////////////////////////////////////////////*/

    /// @notice Executes the first operation and catches the second failure.
    /// @dev Demonstrates the distinction between call and batch atomicity.
    function executeBestEffort(Operation calldata first, Operation calldata second)
        external
        returns (bool secondSuccess, bytes memory response)
    {
        i_controller.execute(first.envelope, first.signature);

        try i_controller.execute(second.envelope, second.signature) {
            return (true, bytes(""));
        } catch (bytes memory reason) {
            return (false, reason);
        }
    }

    /*//////////////////////////////////////////////////////////////
                          RESOURCE-LIMITED EXECUTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Executes one operation with an explicit gas budget.
    function executeLimited(Operation calldata op, uint256 gasLimit)
        external
        returns (bool success, bytes memory response)
    {
        return _callLimited(op, gasLimit);
    }

    /// @notice Preserves atomicity when the second call is gas-limited.
    function executeAtomicLimited(
        Operation calldata first,
        Operation calldata second,
        uint256 secondGasLimit
    ) external {
        i_controller.execute(first.envelope, first.signature);

        (bool success, bytes memory response) = _callLimited(second, secondGasLimit);

        if (!success) {
            revert SecondOperationFailed(response);
        }
    }

    /// @notice Retains the first transition if the second call fails.
    function executeBestEffortLimited(
        Operation calldata first,
        Operation calldata second,
        uint256 secondGasLimit
    ) external returns (bool success, bytes memory response) {
        i_controller.execute(first.envelope, first.signature);

        return _callLimited(second, secondGasLimit);
    }

    function _callLimited(Operation calldata op, uint256 gasLimit)
        private
        returns (bool success, bytes memory response)
    {
        return address(i_controller).call{gas: gasLimit}(
            abi.encodeCall(ProtectedAuthorizationController.execute, (op.envelope, op.signature))
        );
    }
}
