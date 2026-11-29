// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {AuthorizationHandler} from "../../helpers/authorization/AuthorizationHandler.sol";

/// @dev Restricts invariant fuzzing to explicitly modeled operations.
abstract contract AuthorizationInvariantBase is Test {
    /*//////////////////////////////////////////////////////////////
                                 STATE
    //////////////////////////////////////////////////////////////*/

    AuthorizationHandler internal s_handler;

    /*//////////////////////////////////////////////////////////////
                           CAMPAIGN CONFIGURATION
    //////////////////////////////////////////////////////////////*/

    function _configureCampaign(bool includeRevocation, bool includeRotation) internal {
        s_handler = new AuthorizationHandler();

        uint256 selectorCount = 8;

        if (includeRevocation) ++selectorCount;
        if (includeRotation) ++selectorCount;

        bytes4[] memory selectors = new bytes4[](selectorCount);

        selectors[0] = AuthorizationHandler.setParameter.selector;
        selectors[1] = AuthorizationHandler.invalidate.selector;
        selectors[2] = AuthorizationHandler.reject.selector;
        selectors[3] = AuthorizationHandler.replay.selector;
        selectors[4] = AuthorizationHandler.directCall.selector;
        selectors[5] = AuthorizationHandler.stageParameter.selector;
        selectors[6] = AuthorizationHandler.submitPending.selector;
        selectors[7] = AuthorizationHandler.advanceTime.selector;

        uint256 nextIndex = 8;

        if (includeRevocation) {
            selectors[nextIndex] = AuthorizationHandler.revoke.selector;
            ++nextIndex;
        }

        if (includeRotation) {
            selectors[nextIndex] = AuthorizationHandler.rotateKey.selector;
        }

        targetContract(address(s_handler));

        targetSelector(FuzzSelector({addr: address(s_handler), selectors: selectors}));

        s_handler.assertModel();
    }

    /*//////////////////////////////////////////////////////////////
                             GLOBAL PROPERTY
    //////////////////////////////////////////////////////////////*/

    /// @notice Every reachable committed state matches the reference model.
    function invariant_ModelMatchesCommittedState() public view {
        s_handler.assertModel();
    }
}

/// @notice Explores active states without early terminal revocation.
contract ActiveAuthorizationInvariantTest is AuthorizationInvariantBase {
    function setUp() public {
        _configureCampaign(false, false);
    }
}

/// @notice Explores the irreversible revocation transition.
contract RevocationAuthorizationInvariantTest is AuthorizationInvariantBase {
    function setUp() public {
        _configureCampaign(true, false);
    }
}

/// @notice Explores persistent native key changes without implicit admission.
contract RotationAuthorizationInvariantTest is AuthorizationInvariantBase {
    function setUp() public {
        _configureCampaign(false, true);
    }
}
