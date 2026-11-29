// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {AuthorizationHandler} from "../../helpers/authorization/AuthorizationHandler.sol";

contract AuthorizationHandlerTest is Test {
    /*//////////////////////////////////////////////////////////////
                                 STATE
    //////////////////////////////////////////////////////////////*/

    AuthorizationHandler private s_handler;

    /*//////////////////////////////////////////////////////////////
                                 SETUP
    //////////////////////////////////////////////////////////////*/

    function setUp() public {
        s_handler = new AuthorizationHandler();
    }

    /*//////////////////////////////////////////////////////////////
                           MODEL VALIDATION
    //////////////////////////////////////////////////////////////*/

    function testEstablishesIndependentModel() public view {
        assertEq(s_handler.s_nonce(), 0);
        assertEq(s_handler.s_epoch(), 1);
        assertEq(s_handler.s_parameter(), 10);
        assertFalse(s_handler.s_revoked());

        s_handler.assertModel();
    }

    function testModelTracksAcceptedTransitions() public {
        s_handler.setParameter(200);

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 1);
        assertEq(s_handler.s_parameter(), 200);

        s_handler.invalidate();

        assertEq(s_handler.s_nonce(), 2);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), 200);

        s_handler.setParameter(type(uint256).max);

        assertEq(s_handler.s_nonce(), 3);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), type(uint256).max);

        s_handler.assertModel();
    }

    function testRejectsEveryFaultWithActiveController() public {
        uint8 faultCount = s_handler.FAULT_COUNT();

        assertEq(faultCount, 12);

        for (uint8 fault; fault < faultCount; ++fault) {
            s_handler.reject(fault, 200);
        }

        assertEq(s_handler.s_rejections(), 12);
        assertEq(s_handler.s_nonce(), 0);
        assertEq(s_handler.s_epoch(), 1);
        assertEq(s_handler.s_parameter(), 10);

        // Rejected operations must not prevent later valid execution.
        s_handler.setParameter(200);

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_parameter(), 200);

        s_handler.assertModel();
    }

    function testRejectsReplayWithoutTargetStateChange() public {
        s_handler.setParameter(10);

        s_handler.replay();
        s_handler.replay();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_rejections(), 2);
        assertEq(s_handler.s_parameter(), 10);

        s_handler.assertModel();
    }

    function testRejectsReplayAfterPolicyInvalidation() public {
        s_handler.invalidate();

        s_handler.replay();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_rejections(), 1);

        s_handler.assertModel();
    }

    function testRejectsDirectTargetBypass() public {
        s_handler.directCall(true, false, 200);
        s_handler.directCall(false, false, 200);
        s_handler.directCall(true, true, 0);
        s_handler.directCall(false, true, 0);

        assertEq(s_handler.s_directRejections(), 4);
        assertEq(s_handler.s_nonce(), 0);
        assertEq(s_handler.s_parameter(), 10);

        s_handler.assertModel();
    }

    function testRevokedModelRemainsTerminal() public {
        s_handler.setParameter(200);
        s_handler.invalidate();
        s_handler.revoke();

        assertEq(s_handler.s_nonce(), 3);
        assertEq(s_handler.s_epoch(), 3);
        assertTrue(s_handler.s_revoked());

        s_handler.setParameter(300);
        s_handler.invalidate();
        s_handler.revoke();
        s_handler.replay();

        uint8 faultCount = s_handler.FAULT_COUNT();

        for (uint8 fault; fault < faultCount; ++fault) {
            s_handler.reject(fault, 400);
        }

        assertEq(s_handler.s_rejections(), 16);
        assertEq(s_handler.s_nonce(), 3);
        assertEq(s_handler.s_epoch(), 3);
        assertEq(s_handler.s_parameter(), 200);
        assertTrue(s_handler.s_revoked());

        s_handler.assertModel();
    }

    function testRejectsObsoleteEpochWithCurrentNonce() public {
        s_handler.invalidate();

        // Fault 3 changes only the policy epoch.
        // The nonce, target state and mocked approval remain valid.
        s_handler.reject(3, 200);

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 1);

        // A fresh authorization under the current epoch still succeeds.
        s_handler.setParameter(300);

        assertEq(s_handler.s_nonce(), 2);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), 300);

        s_handler.assertModel();
    }

    function testTracksReplayWithoutPriorAuthorization() public {
        s_handler.replay();

        assertEq(s_handler.s_replaySkips(), 1);
        assertEq(s_handler.s_rejections(), 0);
        assertEq(s_handler.s_nonce(), 0);

        s_handler.assertModel();
    }

    /*//////////////////////////////////////////////////////////////
                          AUTHORIZATION LIFECYCLE
    //////////////////////////////////////////////////////////////*/

    function testPendingAuthorizationAtLastValidSecond() public {
        // lifetimeSeed 3599 produces a validity interval of 3600 seconds.
        s_handler.stageParameter(200, 3599);

        s_handler.advanceTime(3599);
        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_parameter(), 200);
        assertEq(s_handler.s_rejections(), 0);

        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_rejections(), 1);

        s_handler.assertModel();
    }

    function testPendingAuthorizationExpiresAtExclusiveEnd() public {
        s_handler.stageParameter(200, 3599);

        s_handler.advanceTime(3600);
        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 0);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 1);

        // A newly authorized operation can still succeed.
        s_handler.setParameter(300);

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_parameter(), 300);

        s_handler.assertModel();
    }

    function testPendingAuthorizationCannotSurviveNonceConsumption() public {
        s_handler.stageParameter(200, 3599);

        // Consume the same nonce without changing the target commitment.
        s_handler.setParameter(10);

        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 1);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 1);

        s_handler.assertModel();
    }

    function testPendingAuthorizationCannotSurviveInvalidation() public {
        s_handler.stageParameter(200, 3599);

        s_handler.invalidate();
        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 1);

        s_handler.assertModel();
    }

    function testPendingAuthorizationCannotSurviveRevocation() public {
        s_handler.stageParameter(200, 3599);

        s_handler.revoke();
        s_handler.submitPending();

        assertEq(s_handler.s_nonce(), 1);
        assertEq(s_handler.s_epoch(), 2);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 1);
        assertTrue(s_handler.s_revoked());

        s_handler.assertModel();
    }

    function testPersistentRotationCannotGrantNewAuthority() public {
        s_handler.stageParameter(200, 3599);

        s_handler.rotateKey();

        s_handler.submitPending();
        s_handler.setParameter(300);
        s_handler.invalidate();
        s_handler.revoke();

        assertTrue(s_handler.s_keyRotated());
        assertFalse(s_handler.s_revoked());
        assertEq(s_handler.s_nonce(), 0);
        assertEq(s_handler.s_epoch(), 1);
        assertEq(s_handler.s_parameter(), 10);
        assertEq(s_handler.s_rejections(), 4);

        // Registry rotation must not alter the admitted commitment.
        s_handler.assertModel();
    }

    function testTracksSubmissionWithoutPendingAuthorization() public {
        s_handler.submitPending();

        assertEq(s_handler.s_pendingSkips(), 1);
        assertEq(s_handler.s_rejections(), 0);
        assertEq(s_handler.s_nonce(), 0);

        s_handler.assertModel();
    }
}
