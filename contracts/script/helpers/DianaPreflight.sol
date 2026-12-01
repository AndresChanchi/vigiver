// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Script, console2} from "forge-std/Script.sol";

import {
    IQorePqcKeyStatusPrecompile
} from "../../src/cryptography/qorechain/interfaces/IQorePqcKeyStatusPrecompile.sol";

/// @title DianaPreflight
/// @notice Read-only remote preflight and local simulation adaptation.
/// @dev Never deploy this helper. Only read-only RPC methods are used.
///      Replayed precompile responses are not independent proofs of
///      consensus state and are not included in broadcast transactions.
abstract contract DianaPreflight is Script {
    error InvalidRemoteKeyResponse(address account, uint256 length);
    error RemoteRuntimeMismatch();

    address internal constant DIANA_KEY_STATUS = address(0x0A02);

    uint256 private constant EMPTY_KEY_RESPONSE = 160;
    uint256 private constant REGISTERED_KEY_RESPONSE = 2752;

    /// @dev Replay the actual node response for this specific account.
    ///      Semantic validation remains in QorePqcKeyRegistry.
    function _replayKeyStatus(address deployer, address account) internal {
        bytes memory input = abi.encodeCall(IQorePqcKeyStatusPrecompile.pqcKeyStatus, (account));

        bytes memory response = _remoteCall(deployer, DIANA_KEY_STATUS, input);

        if (response.length != EMPTY_KEY_RESPONSE && response.length != REGISTERED_KEY_RESPONSE) {
            revert InvalidRemoteKeyResponse(account, response.length);
        }

        vm.mockCall(DIANA_KEY_STATUS, input, response);

        console2.log("PQC response replayed for", account);
    }

    /// @dev The remote node executes the complete creation bytecode.
    function _remoteCreation(address deployer, bytes memory initCode)
        internal
        returns (bytes memory runtime)
    {
        runtime = _remoteCall(deployer, address(0), initCode);

        if (runtime.length == 0) {
            revert RemoteRuntimeMismatch();
        }
    }

    function _requireMatchingRuntime(address localContract, bytes memory remoteRuntime)
        internal
        view
    {
        if (
            remoteRuntime.length == 0 || localContract.code.length != remoteRuntime.length
                || localContract.codehash != keccak256(remoteRuntime)
        ) {
            revert RemoteRuntimeMismatch();
        }

        console2.log("Runtime comparison: PASS");
        console2.log("Runtime bytes", remoteRuntime.length);
        console2.logBytes32(keccak256(remoteRuntime));
    }

    /// @dev Zero destination denotes contract creation, not a call
    ///      to address zero. Query the block used by the local fork.
    function _remoteCall(address from, address to, bytes memory input)
        internal
        virtual
        returns (bytes memory)
    {
        string memory destination =
            to == address(0) ? "" : string.concat(',"to":"', vm.toString(to), '"');

        string memory params = string.concat(
            '[{"from":"',
            vm.toString(from),
            '"',
            destination,
            ',"value":"0x0","data":"',
            vm.toString(input),
            '"},"',
            _blockQuantity(),
            '"]'
        );

        return vm.rpc("eth_call", params);
    }

    /// @dev Encode an Ethereum JSON-RPC quantity without leading zeroes.
    function _blockQuantity() private view returns (string memory) {
        bytes16 digits = "0123456789abcdef";

        uint256 number = block.number;
        uint256 length = 1;

        for (uint256 n = number; n > 15; n >>= 4) {
            ++length;
        }

        bytes memory result = new bytes(length + 2);

        result[0] = "0";
        result[1] = "x";

        for (uint256 i = length + 2; i > 2;) {
            --i;
            result[i] = digits[number & 15];
            number >>= 4;
        }

        return string(result);
    }
}
