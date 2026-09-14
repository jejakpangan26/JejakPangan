// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {BatchRegistry} from "./BatchRegistry.sol";

contract BatchRegistryTest is Test {
    BatchRegistry registry;
    address recorder = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        registry = new BatchRegistry();
        registry.grantRole(registry.RECORDER_ROLE(), recorder);
    }

    function test_RecordBatch_StoresDataAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.BatchRecorded(keccak256(bytes("batch-1")), "batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("batch-1");
        assertEq(hash, bytes32(uint256(1)));
        assertEq(ts, 1000);
        assertTrue(exists);
    }

    function test_RecordBatch_RevertsOnDuplicate() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchAlreadyExists.selector, "batch-1"));
        registry.recordBatch("batch-1", bytes32(uint256(2)), "cid-2", 2000);
        vm.stopPrank();
    }

    function test_RecordBatch_RevertsWhenUnauthorized() public {
        vm.prank(stranger);
        vm.expectRevert();
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
    }

    function test_VerifyBatch_ReturnsNotExistsForUnknownBatch() public view {
        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("unknown");
        assertEq(hash, bytes32(0));
        assertEq(ts, 0);
        assertFalse(exists);
    }

    function testFuzz_RecordBatch_SucceedsForArbitraryBatchId(string memory batchId, bytes32 dataHash, uint256 timestamp)
        public
    {
        vm.assume(bytes(batchId).length > 0 && bytes(batchId).length < 200);

        vm.prank(recorder);
        registry.recordBatch(batchId, dataHash, "cid", timestamp);

        (bytes32 hash,, bool exists) = registry.verifyBatch(batchId);
        assertEq(hash, dataHash);
        assertTrue(exists);
    }
}
