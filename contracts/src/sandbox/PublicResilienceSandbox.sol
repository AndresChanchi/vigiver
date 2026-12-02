// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {AuthorizationMessage} from "../authorization/AuthorizationMessage.sol";
import {QorePqcKeyRegistry} from "../cryptography/qorechain/QorePqcKeyRegistry.sol";
import {QorePqcVerifier} from "../cryptography/qorechain/QorePqcVerifier.sol";
import {ReversibleAdministrativeTarget} from "./ReversibleAdministrativeTarget.sol";

/// @notice Permissionless hub for isolated and reversible Diana testnet workspaces.
/// @dev No deployer role, shared admin key, arbitrary call or forced recovery.
contract PublicResilienceSandbox {
    /*//////////////////////////////////////////////////////////////
                              ERRORS
    //////////////////////////////////////////////////////////////*/

    error InvalidNetwork();
    error WorkspaceExists();
    error UnknownWorkspace();
    error InvalidTransition();
    error InvalidAuthorization();
    error InvalidSignature();
    error InvalidOperation();
    error ExpectedStateMismatch();
    error InvalidValidityInterval();
    error AuthorizationNotActive();
    error ReentrantExecution();

    /*//////////////////////////////////////////////////////////////
                            CONSTANTS
    //////////////////////////////////////////////////////////////*/

    uint256 public constant DIANA_CHAIN_ID = 9800;
    uint256 public constant MAX_VALIDITY_INTERVAL = 3600;
    uint8 public constant SET_PARAMETER = 1;
    uint8 public constant RELEASE_CONTROL = 5;

    /*//////////////////////////////////////////////////////////////
                              TYPES
    //////////////////////////////////////////////////////////////*/

    struct Workspace {
        ReversibleAdministrativeTarget target;
        bytes32 keyHash;
        uint256 policyEpoch;
        uint256 nextNonce;
    }

    struct WorkspaceView {
        address target;
        address owner;
        uint256 parameter;
        bytes32 keyHash;
        uint256 policyEpoch;
        uint256 nextNonce;
        bool protectedMode;
    }

    /*//////////////////////////////////////////////////////////////
                              STATE
    //////////////////////////////////////////////////////////////*/

    mapping(address user => Workspace workspaceData) private s_workspaces;
    bool private s_entered;

    /*//////////////////////////////////////////////////////////////
                              EVENTS
    //////////////////////////////////////////////////////////////*/

    event WorkspaceCreated(address indexed user, address indexed target, uint256 initialParameter);
    event ProtectionEnabled(
        address indexed user, address indexed target, bytes32 keyHash, uint256 policyEpoch
    );
    event AuthorizationExecuted(
        bytes32 indexed authorizationId,
        address indexed user,
        address indexed executor,
        address target,
        uint8 action,
        uint256 nonce,
        uint256 policyEpoch,
        bytes32 evidenceHash
    );
    event ProtectionReleased(address indexed user, address indexed target, uint256 policyEpoch);

    /*//////////////////////////////////////////////////////////////
                            MODIFIERS
    //////////////////////////////////////////////////////////////*/

    modifier nonReentrant() {
        if (s_entered) revert ReentrantExecution();
        s_entered = true;
        _;
        s_entered = false;
    }

    /*//////////////////////////////////////////////////////////////
                            BOOTSTRAP
    //////////////////////////////////////////////////////////////*/

    constructor() {
        if (block.chainid != DIANA_CHAIN_ID) revert InvalidNetwork();
    }

    /*//////////////////////////////////////////////////////////////
                        WORKSPACE CREATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Anyone may create their own target, without an allowlist.
    function createWorkspace(uint256 initialParameter) external nonReentrant returns (address) {
        if (address(s_workspaces[msg.sender].target) != address(0)) revert WorkspaceExists();
        ReversibleAdministrativeTarget target =
            new ReversibleAdministrativeTarget(msg.sender, initialParameter);
        s_workspaces[msg.sender].target = target;
        // The address is known only after CREATE. The fixed target constructor
        // makes no external calls; all hub mutators share the active lock.
        // forge-lint: disable-next-line(reentrancy-events)
        emit WorkspaceCreated(msg.sender, address(target), initialParameter);
        return address(target);
    }

    /*//////////////////////////////////////////////////////////////
                         READ OPERATIONS
    //////////////////////////////////////////////////////////////*/

    function targetOf(address user) external view returns (address) {
        return address(s_workspaces[user].target);
    }

    function workspace(address user) public view returns (WorkspaceView memory result) {
        Workspace storage w = _workspace(user);
        address currentOwner = w.target.owner();
        return WorkspaceView(
            address(w.target),
            currentOwner,
            w.target.parameter(),
            w.keyHash,
            w.policyEpoch,
            w.nextNonce,
            currentOwner == address(this)
        );
    }

    /// @notice Exact state commitment bound to the user's target and policy.
    function stateCommitment(address user) public view returns (bytes32) {
        WorkspaceView memory w = workspace(user);
        return keccak256(
            abi.encode(
                block.chainid,
                address(this),
                user,
                w.target,
                w.owner,
                w.parameter,
                w.keyHash,
                w.policyEpoch,
                w.nextNonce
            )
        );
    }

    /*//////////////////////////////////////////////////////////////
                      PROTECTION ACTIVATION
    //////////////////////////////////////////////////////////////*/

    /// @dev Only the registered target can call this in its atomic enable operation.
    function activate(address user, bytes32 expectedKeyHash) external nonReentrant {
        Workspace storage w = _workspace(user);
        if (
            msg.sender != address(w.target) || w.target.owner() != address(this)
                || w.keyHash != bytes32(0) || expectedKeyHash == bytes32(0)
        ) revert InvalidTransition();
        QorePqcKeyRegistry.requireMatchingKey(user, expectedKeyHash);
        w.keyHash = expectedKeyHash;
        ++w.policyEpoch;
        emit ProtectionEnabled(user, address(w.target), expectedKeyHash, w.policyEpoch);
    }

    /*//////////////////////////////////////////////////////////////
                       PROTECTED EXECUTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Execute only a signed parameter update or return to the original user.
    /// @dev The v1 envelope encoding is unchanged; action 5 is exclusive to this hub.
    function execute(AuthorizationMessage.Envelope calldata e, bytes calldata signature)
        external
        nonReentrant
    {
        Workspace storage w = _workspace(e.authority);
        _validate(e, w);
        bytes memory publicKey = QorePqcKeyRegistry.requireMatchingKey(e.authority, w.keyHash);
        bytes memory message = AuthorizationMessage.framed(e);
        if (!QorePqcVerifier.verify(publicKey, signature, message)) revert InvalidSignature();
        // Read all required state before applying effects.
        uint256 parameterBefore = w.target.parameter();
        ++w.nextNonce;
        if (e.action == RELEASE_CONTROL) {
            w.keyHash = bytes32(0);
        }
        emit AuthorizationExecuted(
            sha256(message),
            e.authority,
            msg.sender,
            e.target,
            e.action,
            e.nonce,
            e.policyEpoch,
            e.evidenceHash
        );
        if (e.action == SET_PARAMETER) {
            // The shared nonReentrant modifier is locked until postconditions
            // pass. Its final unlock is not a business-state effect.
            // forge-lint: disable-next-line(reentrancy-no-eth)
            w.target.setParameter(e.argument);
            if (w.target.owner() != address(this) || w.target.parameter() != e.argument) {
                revert InvalidTransition();
            }
        } else {
            emit ProtectionReleased(e.authority, e.target, w.policyEpoch);
            // Business-state effects and events precede the interaction.
            // Only the shared guard is unlocked after the postcondition reads.
            // forge-lint: disable-next-line(reentrancy-no-eth)
            w.target.restoreConventionalControl();
            if (w.target.owner() != e.authority || w.target.parameter() != parameterBefore) {
                revert InvalidTransition();
            }
        }
    }

    /*//////////////////////////////////////////////////////////////
                       INTERNAL VALIDATION
    //////////////////////////////////////////////////////////////*/

    function _workspace(address user) private view returns (Workspace storage w) {
        w = s_workspaces[user];
        if (address(w.target) == address(0)) revert UnknownWorkspace();
    }

    function _validate(AuthorizationMessage.Envelope calldata e, Workspace storage w) private view {
        if (block.chainid != DIANA_CHAIN_ID || e.chainId != block.chainid) revert InvalidNetwork();
        if (
            e.controller != address(this) || e.executor != msg.sender
                || e.target != address(w.target) || e.value != 0 || e.evidenceHash == bytes32(0)
        ) revert InvalidAuthorization();
        if (w.target.owner() != address(this) || w.keyHash == bytes32(0)) {
            revert InvalidTransition();
        }
        if (e.keyHash != w.keyHash || e.policyEpoch != w.policyEpoch || e.nonce != w.nextNonce) {
            revert InvalidAuthorization();
        }
        if (e.action != SET_PARAMETER && (e.action != RELEASE_CONTROL || e.argument != 0)) {
            revert InvalidOperation();
        }
        if (e.validBefore <= e.validAfter || e.validBefore - e.validAfter > MAX_VALIDITY_INTERVAL) {
            revert InvalidValidityInterval();
        }
        // Use consensus time, matching the existing canonical authorization protocol.
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < e.validAfter || block.timestamp >= e.validBefore) {
            revert AuthorizationNotActive();
        }
        if (e.expectedState != stateCommitment(e.authority)) revert ExpectedStateMismatch();
    }
}
