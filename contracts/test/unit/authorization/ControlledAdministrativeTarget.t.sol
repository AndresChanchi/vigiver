// SPDX-License-Identifier: MIT OR Apache-2.0
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {
    ControlledAdministrativeTarget
} from "../../../src/authorization/ControlledAdministrativeTarget.sol";

contract ControlledAdministrativeTargetTest is Test {
    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    address private constant OWNER = address(0xA11CE);
    address private constant NEW_OWNER = address(0xB0B);
    address private constant DEPLOYER = address(0xD3);
    address private constant ATTACKER = address(0xBAD);

    uint256 private constant INITIAL_PARAMETER = 10;

    /*//////////////////////////////////////////////////////////////
                                  STATE
    //////////////////////////////////////////////////////////////*/

    ControlledAdministrativeTarget private s_target;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    event ParameterUpdated(uint256 previousValue, uint256 newValue);

    /*//////////////////////////////////////////////////////////////
                                 SETUP
    //////////////////////////////////////////////////////////////*/

    function setUp() public {
        vm.prank(DEPLOYER);

        s_target = new ControlledAdministrativeTarget(OWNER, INITIAL_PARAMETER);
    }

    /*//////////////////////////////////////////////////////////////
                               BOOTSTRAP
    //////////////////////////////////////////////////////////////*/

    function testEstablishesExplicitInitialState() public view {
        assertEq(s_target.owner(), OWNER);
        assertEq(s_target.parameter(), INITIAL_PARAMETER);

        assertNotEq(s_target.owner(), DEPLOYER);
    }

    function testRejectsZeroInitialOwner() public {
        vm.expectRevert(ControlledAdministrativeTarget.InvalidOwner.selector);

        new ControlledAdministrativeTarget(address(0), 10);
    }

    function testEmitsInitialOwnershipTransfer() public {
        vm.expectEmit(true, true, false, true);

        emit OwnershipTransferred(address(0), OWNER);

        new ControlledAdministrativeTarget(OWNER, 10);
    }

    /*//////////////////////////////////////////////////////////////
                           PARAMETER MANAGEMENT
    //////////////////////////////////////////////////////////////*/

    function testOwnerCanChangeParameter() public {
        vm.prank(OWNER);

        s_target.setParameter(200);

        assertEq(s_target.parameter(), 200);
        assertEq(s_target.owner(), OWNER);
    }

    function testEmitsParameterUpdate() public {
        vm.expectEmit(false, false, false, true, address(s_target));

        emit ParameterUpdated(INITIAL_PARAMETER, 200);

        vm.prank(OWNER);

        s_target.setParameter(200);
    }

    function testRejectsUnauthorizedParameterChange() public {
        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(ATTACKER);

        s_target.setParameter(200);

        assertEq(s_target.parameter(), INITIAL_PARAMETER);
        assertEq(s_target.owner(), OWNER);
    }

    function testDeployerHasNoImplicitAuthority() public {
        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(DEPLOYER);

        s_target.setParameter(200);

        assertEq(s_target.parameter(), INITIAL_PARAMETER);
    }

    /*//////////////////////////////////////////////////////////////
                           OWNERSHIP MIGRATION
    //////////////////////////////////////////////////////////////*/

    function testOwnerCanTransferOwnership() public {
        vm.expectEmit(true, true, false, true, address(s_target));

        emit OwnershipTransferred(OWNER, NEW_OWNER);

        vm.prank(OWNER);

        s_target.transferOwnership(NEW_OWNER);

        assertEq(s_target.owner(), NEW_OWNER);
        assertEq(s_target.parameter(), INITIAL_PARAMETER);
    }

    function testRejectsUnauthorizedOwnershipTransfer() public {
        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(ATTACKER);

        s_target.transferOwnership(ATTACKER);

        assertEq(s_target.owner(), OWNER);
    }

    function testRejectsZeroOwnershipTransfer() public {
        vm.expectRevert(ControlledAdministrativeTarget.InvalidOwner.selector);

        vm.prank(OWNER);

        s_target.transferOwnership(address(0));

        assertEq(s_target.owner(), OWNER);
    }

    function testFormerOwnerLosesAllAdministrativeAuthority() public {
        vm.prank(OWNER);

        s_target.transferOwnership(NEW_OWNER);

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(OWNER);

        s_target.setParameter(200);

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(OWNER);

        s_target.transferOwnership(OWNER);

        assertEq(s_target.owner(), NEW_OWNER);
        assertEq(s_target.parameter(), INITIAL_PARAMETER);
    }

    function testNewOwnerCanChangeParameter() public {
        vm.prank(OWNER);

        s_target.transferOwnership(NEW_OWNER);

        vm.prank(NEW_OWNER);

        s_target.setParameter(300);

        assertEq(s_target.parameter(), 300);
        assertEq(s_target.owner(), NEW_OWNER);
    }

    /*//////////////////////////////////////////////////////////////
                               PROPERTIES
    //////////////////////////////////////////////////////////////*/

    function testFuzzOwnerCanSetExactParameter(uint256 newValue) public {
        vm.prank(OWNER);

        s_target.setParameter(newValue);

        assertEq(s_target.parameter(), newValue);
        assertEq(s_target.owner(), OWNER);
    }

    function testFuzzRejectsNonOwner(address caller, uint256 newValue) public {
        vm.assume(caller != OWNER);

        vm.expectRevert(ControlledAdministrativeTarget.UnauthorizedOwner.selector);

        vm.prank(caller);

        s_target.setParameter(newValue);

        assertEq(s_target.parameter(), INITIAL_PARAMETER);
        assertEq(s_target.owner(), OWNER);
    }

    function testFuzzOwnershipTransferPreservesParameter(address newOwner, uint256 initialParameter)
        public
    {
        vm.assume(newOwner != address(0));

        ControlledAdministrativeTarget target =
            new ControlledAdministrativeTarget(OWNER, initialParameter);

        vm.prank(OWNER);

        target.transferOwnership(newOwner);

        assertEq(target.owner(), newOwner);
        assertEq(target.parameter(), initialParameter);
    }
}
