// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {IProtectedTarget} from "./interfaces/IProtectedTarget.sol";

/// @title ControlledAdministrativeTarget
/// @notice Reference administrative target for Vigiver Authorization v1.
/// @dev Directly deployed, non-upgradeable target with one administrative
///      authority. Ownership migration must be explicitly authorized by
///      the current owner.
/// @custom:security-contact See SECURITY.md in the repository root.
contract ControlledAdministrativeTarget is IProtectedTarget {
    /*//////////////////////////////////////////////////////////////
                                 ERRORS
    //////////////////////////////////////////////////////////////*/

    error UnauthorizedOwner();
    error InvalidOwner();

    /*//////////////////////////////////////////////////////////////
                                  STATE
    //////////////////////////////////////////////////////////////*/

    address private s_owner;

    uint256 private s_parameter;

    /*//////////////////////////////////////////////////////////////
                                  EVENTS
    //////////////////////////////////////////////////////////////*/

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    event ParameterUpdated(uint256 previousValue, uint256 newValue);

    /*//////////////////////////////////////////////////////////////
                                 MODIFIERS
    //////////////////////////////////////////////////////////////*/

    modifier onlyOwner() {
        if (msg.sender != s_owner) {
            revert UnauthorizedOwner();
        }

        _;
    }

    /*//////////////////////////////////////////////////////////////
                                 BOOTSTRAP
    //////////////////////////////////////////////////////////////*/

    /// @notice Establishes the explicitly selected initial owner and state.
    /// @param initialOwner The initial administrative authority.
    /// @param initialParameter The initial administrative parameter.
    constructor(address initialOwner, uint256 initialParameter) {
        if (initialOwner == address(0)) {
            revert InvalidOwner();
        }

        s_owner = initialOwner;
        s_parameter = initialParameter;

        emit OwnershipTransferred(address(0), initialOwner);
    }

    /*//////////////////////////////////////////////////////////////
                                READ OPERATIONS
    //////////////////////////////////////////////////////////////*/

    /// @inheritdoc IProtectedTarget
    function owner() external view override returns (address) {
        return s_owner;
    }

    /// @inheritdoc IProtectedTarget
    function parameter() external view override returns (uint256) {
        return s_parameter;
    }

    /*//////////////////////////////////////////////////////////////
                           ADMINISTRATIVE OPERATIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Transfers administrative authority to a new owner.
    /// @dev The transfer is immediate. The current owner must verify
    ///      the recipient's identity and capabilities before migration.
    /// @param newOwner The next administrative authority.
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) {
            revert InvalidOwner();
        }

        address previousOwner = s_owner;

        s_owner = newOwner;

        emit OwnershipTransferred(previousOwner, newOwner);
    }

    /// @inheritdoc IProtectedTarget
    function setParameter(uint256 newValue) external override onlyOwner {
        uint256 previousValue = s_parameter;

        s_parameter = newValue;

        emit ParameterUpdated(previousValue, newValue);
    }
}
