// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {PublicResilienceSandbox} from "../../src/sandbox/PublicResilienceSandbox.sol";

/// @notice Deploy one public hub; the broadcasting account gets no role.
contract DeployPublicResilienceSandbox is Script {
    error InvalidDeploymentContext();

    function run(address broadcaster) external returns (PublicResilienceSandbox hub) {
        if (block.chainid != 9800 || broadcaster == address(0)) revert InvalidDeploymentContext();
        vm.broadcast(broadcaster);
        hub = new PublicResilienceSandbox();
    }
}
