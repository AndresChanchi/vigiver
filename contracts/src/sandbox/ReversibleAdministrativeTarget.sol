// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

interface ISandboxActivation {
    function activate(address user, bytes32 expectedKeyHash) external;
}

/// @notice Isolated, reusable administrative target for a public testnet workspace.
/// @dev Only the hub that created this target may restore conventional control.
contract ReversibleAdministrativeTarget {
    /*//////////////////////////////////////////////////////////////
                              ERRORS
    //////////////////////////////////////////////////////////////*/

    error UnauthorizedOwner();
    error InvalidTransition();
    error InvalidUser();

    /*//////////////////////////////////////////////////////////////
                              STATE
    //////////////////////////////////////////////////////////////*/

    address public immutable i_user;
    address public immutable i_hub;
    address public owner;
    uint256 public parameter;

    /*//////////////////////////////////////////////////////////////
                              EVENTS
    //////////////////////////////////////////////////////////////*/

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ParameterUpdated(uint256 previousValue, uint256 newValue);

    /*//////////////////////////////////////////////////////////////
                            BOOTSTRAP
    //////////////////////////////////////////////////////////////*/

    constructor(address user, uint256 initialParameter) {
        if (user == address(0) || user == msg.sender) revert InvalidUser();
        i_user = user;
        i_hub = msg.sender;
        owner = user;
        parameter = initialParameter;
        emit OwnershipTransferred(address(0), user);
    }

    /*//////////////////////////////////////////////////////////////
                    ADMINISTRATIVE OPERATIONS
    //////////////////////////////////////////////////////////////*/

    function setParameter(uint256 newValue) external {
        if (msg.sender != owner) revert UnauthorizedOwner();
        uint256 previous = parameter;
        parameter = newValue;
        emit ParameterUpdated(previous, newValue);
    }

    /// @notice Atomically admit the user's key and migrate ownership to the hub.
    function enableProtection(bytes32 expectedKeyHash) external {
        if (msg.sender != owner) revert UnauthorizedOwner();
        if (owner != i_user) revert InvalidTransition();
        owner = i_hub;
        emit OwnershipTransferred(i_user, i_hub);

        // The registered hub checks the new owner. Failure rolls back both the
        // ownership transition and its event in the same transaction.
        ISandboxActivation(i_hub).activate(i_user, expectedKeyHash);
    }

    /// @notice Called only by the hub following exact PQ authorization.
    function restoreConventionalControl() external {
        if (msg.sender != i_hub || owner != i_hub) revert UnauthorizedOwner();
        owner = i_user;
        emit OwnershipTransferred(i_hub, i_user);
    }
}
