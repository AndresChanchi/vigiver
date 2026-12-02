// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {QorePqcKeyRegistry} from "../../../src/cryptography/qorechain/QorePqcKeyRegistry.sol";
import {PublicResilienceSandbox} from "../../../src/sandbox/PublicResilienceSandbox.sol";
import {
    ReversibleAdministrativeTarget
} from "../../../src/sandbox/ReversibleAdministrativeTarget.sol";
import {AuthorizationMessage} from "../../../src/authorization/AuthorizationMessage.sol";
import {
    IQorePqcKeyStatusPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";
import {
    IQorePqcVerifyPrecompile
} from "../../../src/cryptography/qorechain/interfaces/IQorePqcVerifyPrecompile.sol";

contract PublicResilienceSandboxTest is Test {
    address private constant ALICE = address(0xA11CE);
    address private constant BOB = address(0xB0B);
    address private constant RELAYER = address(0xC0FFEE);
    address private constant DEPLOYER = address(0xD3);
    address private constant STATUS = address(0x0A02);
    address private constant VERIFY = address(0x0A01);
    uint64 private constant NOW = 1_800_000_000;

    PublicResilienceSandbox private s_hub;
    ReversibleAdministrativeTarget private s_alice;
    ReversibleAdministrativeTarget private s_bob;
    bytes private s_aliceKey;
    bytes private s_bobKey;
    bytes private s_signature;
    bytes32 private s_aliceKeyHash;
    bytes32 private s_bobKeyHash;

    function setUp() public {
        vm.chainId(9800);
        vm.warp(NOW);
        s_aliceKey = new bytes(2592);
        s_bobKey = new bytes(2592);
        s_aliceKey[0] = 0x01;
        s_bobKey[0] = 0x02;
        // SHA-256 is an EVM precompile call; compute before one-shot cheatcodes.
        s_aliceKeyHash = sha256(s_aliceKey);
        s_bobKeyHash = sha256(s_bobKey);
        s_signature = new bytes(4627);
        s_signature[0] = 0x03;
        _mockKey(ALICE, s_aliceKey, true);
        _mockKey(BOB, s_bobKey, true);
        vm.mockCall(
            VERIFY, abi.encodePacked(IQorePqcVerifyPrecompile.pqcVerify.selector), abi.encode(false)
        );
        vm.prank(DEPLOYER);
        s_hub = new PublicResilienceSandbox();
        vm.prank(ALICE);
        s_alice = ReversibleAdministrativeTarget(s_hub.createWorkspace(10));
        vm.prank(BOB);
        s_bob = ReversibleAdministrativeTarget(s_hub.createWorkspace(20));
    }

    function testPermissionlessAndIsolated() public {
        assertEq(s_alice.owner(), ALICE);
        assertEq(s_bob.owner(), BOB);
        assertNotEq(address(s_alice), address(s_bob));
        assertEq(s_hub.targetOf(DEPLOYER), address(0));
        vm.prank(DEPLOYER);
        vm.expectRevert(ReversibleAdministrativeTarget.UnauthorizedOwner.selector);
        s_alice.setParameter(99);
        vm.prank(BOB);
        vm.expectRevert(ReversibleAdministrativeTarget.UnauthorizedOwner.selector);
        s_alice.enableProtection(s_bobKeyHash);
        vm.prank(ALICE);
        vm.expectRevert(PublicResilienceSandbox.WorkspaceExists.selector);
        s_hub.createWorkspace(99);
        assertEq(s_bob.parameter(), 20);
    }

    function testProtectionAndReleaseAndReactivationReuseTarget() public {
        _enableAlice();
        assertEq(s_alice.owner(), address(s_hub));
        vm.prank(ALICE);
        vm.expectRevert(ReversibleAdministrativeTarget.UnauthorizedOwner.selector);
        s_alice.setParameter(11);
        AuthorizationMessage.Envelope memory update = _envelope(ALICE, RELAYER, 1, 11);
        _execute(update, s_aliceKey);
        assertEq(s_alice.parameter(), 11);
        AuthorizationMessage.Envelope memory release = _envelope(ALICE, RELAYER, 5, 0);
        _execute(release, s_aliceKey);
        assertEq(s_alice.owner(), ALICE);
        assertEq(s_alice.parameter(), 11);
        assertEq(s_hub.workspace(ALICE).nextNonce, 2);
        assertEq(s_hub.workspace(ALICE).keyHash, bytes32(0));
        vm.prank(ALICE);
        s_alice.setParameter(10);
        _enableAlice();
        assertEq(s_hub.workspace(ALICE).policyEpoch, 2);
        assertEq(s_hub.workspace(ALICE).nextNonce, 2);
        assertEq(s_hub.targetOf(ALICE), address(s_alice));
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidAuthorization.selector);
        s_hub.execute(release, s_signature);
        assertEq(s_bob.owner(), BOB);
        assertEq(s_bob.parameter(), 20);
    }

    function testEnableFailsAtomicallyWithWrongKey() public {
        bytes memory expected = abi.encodeWithSelector(
            QorePqcKeyRegistry.KeyCommitmentMismatch.selector, s_bobKeyHash, s_aliceKeyHash
        );
        vm.prank(ALICE);
        vm.expectRevert(expected);
        s_alice.enableProtection(s_bobKeyHash);
        assertEq(s_alice.owner(), ALICE);
        assertEq(s_hub.workspace(ALICE).policyEpoch, 0);
        assertEq(s_hub.workspace(ALICE).keyHash, bytes32(0));
    }

    function testEnableFailsWithoutPossessionProof() public {
        _mockKey(ALICE, s_aliceKey, false);
        vm.prank(ALICE);
        vm.expectRevert(QorePqcKeyRegistry.PossessionNotProven.selector);
        s_alice.enableProtection(s_aliceKeyHash);
        assertEq(s_hub.workspace(ALICE).keyHash, bytes32(0));
        assertEq(s_hub.workspace(ALICE).policyEpoch, 0);
        assertEq(s_alice.owner(), ALICE);
    }

    function testCannotActivateOrReleaseDirectly() public {
        vm.prank(ALICE);
        vm.expectRevert(PublicResilienceSandbox.InvalidTransition.selector);
        s_hub.activate(ALICE, s_aliceKeyHash);
        _enableAlice();
        vm.prank(ALICE);
        vm.expectRevert(ReversibleAdministrativeTarget.UnauthorizedOwner.selector);
        s_alice.restoreConventionalControl();
        vm.prank(DEPLOYER);
        vm.expectRevert(ReversibleAdministrativeTarget.UnauthorizedOwner.selector);
        s_alice.restoreConventionalControl();
    }

    function testInvalidSignatureCannotReleaseOrConsumeNonce() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 5, 0);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidSignature.selector);
        s_hub.execute(e, s_signature);
        assertEq(s_alice.owner(), address(s_hub));
        assertEq(s_hub.workspace(ALICE).nextNonce, 0);
    }

    function testCannotReuseAuthorizationAcrossUsersOrExecutors() public {
        _enableAlice();
        vm.prank(BOB);
        s_bob.enableProtection(s_bobKeyHash);
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 1, 11);
        _approve(e, s_aliceKey);
        vm.prank(BOB);
        vm.expectRevert(PublicResilienceSandbox.InvalidAuthorization.selector);
        s_hub.execute(e, s_signature);
        e = _envelope(BOB, RELAYER, 1, 11);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidSignature.selector);
        s_hub.execute(e, s_signature);
        assertEq(s_bob.parameter(), 20);
    }

    function testWrongTargetOrControllerRejected() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 1, 11);
        e.target = address(s_bob);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidAuthorization.selector);
        s_hub.execute(e, s_signature);
        e.target = address(s_alice);
        e.controller = address(0x1234);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidAuthorization.selector);
        s_hub.execute(e, s_signature);
    }

    function testWrongStateAndExpiredAuthorizationRejected() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 1, 11);
        e.expectedState = bytes32(uint256(1));
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.ExpectedStateMismatch.selector);
        s_hub.execute(e, s_signature);
        e = _envelope(ALICE, RELAYER, 1, 11);
        vm.warp(e.validBefore);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.AuthorizationNotActive.selector);
        s_hub.execute(e, s_signature);
    }

    function testReleaseCannotSpecifyAnotherRecipientOrOtherAction() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 5, uint256(uint160(BOB)));
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidOperation.selector);
        s_hub.execute(e, s_signature);
        e.action = 4;
        e.argument = 0;
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidOperation.selector);
        s_hub.execute(e, s_signature);
    }

    function testChangedRegisteredKeyCannotAuthorizeRelease() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 5, 0);
        _approve(e, s_aliceKey);
        _mockKey(ALICE, s_bobKey, true);
        bytes memory expected = abi.encodeWithSelector(
            QorePqcKeyRegistry.KeyCommitmentMismatch.selector, s_aliceKeyHash, s_bobKeyHash
        );
        vm.prank(RELAYER);
        vm.expectRevert(expected);
        s_hub.execute(e, s_signature);
        assertEq(s_hub.workspace(ALICE).nextNonce, 0);
        assertEq(s_hub.workspace(ALICE).keyHash, s_aliceKeyHash);
        assertEq(s_alice.owner(), address(s_hub));
    }

    function testReplayAndParameterRollbackRequireFreshSignature() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 1, 11);
        _execute(e, s_aliceKey);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.InvalidAuthorization.selector);
        s_hub.execute(e, s_signature);
        _execute(_envelope(ALICE, ALICE, 1, 10), s_aliceKey);
        assertEq(s_alice.parameter(), 10);
        assertEq(s_hub.workspace(ALICE).nextNonce, 2);
    }

    function testFuzzIndependentWorkspaceUpdates(uint256 aliceValue, uint256 bobValue) public {
        _enableAlice();
        vm.prank(BOB);
        s_bob.enableProtection(s_bobKeyHash);
        _execute(_envelope(ALICE, RELAYER, 1, aliceValue), s_aliceKey);
        _execute(_envelope(BOB, BOB, 1, bobValue), s_bobKey);
        _execute(_envelope(ALICE, ALICE, 5, 0), s_aliceKey);
        assertEq(s_alice.parameter(), aliceValue);
        assertEq(s_bob.parameter(), bobValue);
        assertEq(s_alice.owner(), ALICE);
        assertEq(s_bob.owner(), address(s_hub));
        assertEq(s_hub.workspace(BOB).nextNonce, 1);
    }

    function testRejectsZeroUserAtConstruction() public {
        vm.expectRevert(ReversibleAdministrativeTarget.InvalidUser.selector);
        new ReversibleAdministrativeTarget(address(0), 10);
    }

    function testActivationAndReleaseEventsFollowEffects() public {
        vm.recordLogs();
        _enableAlice();
        Vm.Log[] memory activation = vm.getRecordedLogs();
        assertEq(activation.length, 2);
        assertEq(activation[0].emitter, address(s_alice));
        assertEq(activation[0].topics[0], keccak256("OwnershipTransferred(address,address)"));
        assertEq(activation[1].emitter, address(s_hub));
        assertEq(
            activation[1].topics[0], keccak256("ProtectionEnabled(address,address,bytes32,uint256)")
        );
        assertEq(s_hub.workspace(ALICE).keyHash, s_aliceKeyHash);
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 5, 0);
        _approve(e, s_aliceKey);
        vm.recordLogs();
        vm.prank(RELAYER);
        s_hub.execute(e, s_signature);
        Vm.Log[] memory release = vm.getRecordedLogs();
        assertEq(release.length, 3);
        assertEq(release[0].emitter, address(s_hub));
        assertEq(
            release[0].topics[0],
            keccak256(
                "AuthorizationExecuted(bytes32,address,address,address,uint8,uint256,uint256,bytes32)"
            )
        );
        assertEq(release[1].emitter, address(s_hub));
        assertEq(release[1].topics[0], keccak256("ProtectionReleased(address,address,uint256)"));
        assertEq(release[2].emitter, address(s_alice));
        assertEq(release[2].topics[0], keccak256("OwnershipTransferred(address,address)"));
        assertEq(s_hub.workspace(ALICE).keyHash, bytes32(0));
        assertEq(s_hub.workspace(ALICE).nextNonce, 1);
        assertEq(s_alice.owner(), ALICE);
    }

    function testReleaseRevertRollsBackPolicyAndNonce() public {
        _enableAlice();
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 5, 0);
        _approve(e, s_aliceKey);
        vm.mockCallRevert(
            address(s_alice),
            abi.encodeCall(ReversibleAdministrativeTarget.restoreConventionalControl, ()),
            abi.encodeWithSelector(ReversibleAdministrativeTarget.InvalidTransition.selector)
        );
        vm.prank(RELAYER);
        vm.expectRevert(ReversibleAdministrativeTarget.InvalidTransition.selector);
        s_hub.execute(e, s_signature);
        assertEq(s_hub.stateCommitment(ALICE), e.expectedState);
        assertEq(s_hub.workspace(ALICE).nextNonce, 0);
        assertEq(s_hub.workspace(ALICE).keyHash, s_aliceKeyHash);
        assertEq(s_alice.owner(), address(s_hub));
    }

    function testReentrantTargetCannotCreateWorkspaceOrConsumeNonce() public {
        _enableAlice();
        // Test-only code substitution exercises the shared guard even if the
        // fixed factory target were malicious. No production upgrade path exists.
        ReentrantSandboxTarget probe = new ReentrantSandboxTarget(s_hub);
        vm.etch(address(s_alice), address(probe).code);
        AuthorizationMessage.Envelope memory e = _envelope(ALICE, RELAYER, 1, 99);
        _approve(e, s_aliceKey);
        vm.prank(RELAYER);
        vm.expectRevert(PublicResilienceSandbox.ReentrantExecution.selector);
        s_hub.execute(e, s_signature);
        assertEq(s_hub.stateCommitment(ALICE), e.expectedState);
        assertEq(s_hub.targetOf(address(s_alice)), address(0));
        assertEq(s_hub.workspace(ALICE).nextNonce, 0);
        assertEq(s_hub.workspace(BOB).parameter, 20);
    }

    function _enableAlice() private {
        vm.prank(ALICE);
        s_alice.enableProtection(s_aliceKeyHash);
    }

    function _mockKey(address user, bytes memory key, bool possession) private {
        vm.mockCall(
            STATUS,
            abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (user)),
            abi.encode(true, uint8(1), key, possession)
        );
    }

    function _envelope(address user, address executor, uint8 action, uint256 argument)
        private
        view
        returns (AuthorizationMessage.Envelope memory e)
    {
        PublicResilienceSandbox.WorkspaceView memory w = s_hub.workspace(user);
        e.chainId = 9800;
        e.controller = address(s_hub);
        e.authority = user;
        e.executor = executor;
        e.target = w.target;
        e.action = action;
        e.argument = argument;
        e.expectedState = s_hub.stateCommitment(user);
        e.keyHash = w.keyHash;
        e.policyEpoch = w.policyEpoch;
        e.nonce = w.nextNonce;
        e.validAfter = NOW;
        e.validBefore = NOW + 3600;
        e.evidenceHash = sha256(bytes("public-sandbox-review"));
    }

    function _approve(AuthorizationMessage.Envelope memory e, bytes memory key) private {
        vm.mockCall(
            VERIFY,
            abi.encodeCall(
                IQorePqcVerifyPrecompile.pqcVerify,
                (key, s_signature, AuthorizationMessage.framed(e))
            ),
            abi.encode(true)
        );
    }

    function _execute(AuthorizationMessage.Envelope memory e, bytes memory key) private {
        _approve(e, key);
        vm.prank(e.executor);
        s_hub.execute(e, s_signature);
    }
}

/// @dev Test-only adversarial runtime substituted at the registered target.
contract ReentrantSandboxTarget {
    PublicResilienceSandbox private immutable i_hub;

    constructor(PublicResilienceSandbox hub) {
        i_hub = hub;
    }

    function owner() external view returns (address) {
        return address(i_hub);
    }

    function parameter() external pure returns (uint256) {
        return 10;
    }

    function setParameter(uint256) external {
        i_hub.createWorkspace(99);
    }
}
