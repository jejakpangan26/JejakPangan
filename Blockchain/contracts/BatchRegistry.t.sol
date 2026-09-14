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

    // --- recordBatch / verifyBatch ---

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

    function test_GetBatch_ReturnsFullDataForExistingBatch() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        (bytes32 dataHash, string memory ipfsCID, uint256 timestamp, bool exists) = registry.getBatch("batch-1");
        assertEq(dataHash, bytes32(uint256(1)));
        assertEq(ipfsCID, "cid-1");
        assertEq(timestamp, 1000);
        assertTrue(exists);
    }

    function test_GetBatch_ReturnsNotExistsForUnknownBatch() public view {
        (bytes32 dataHash, string memory ipfsCID, uint256 timestamp, bool exists) = registry.getBatch("unknown");
        assertEq(dataHash, bytes32(0));
        assertEq(ipfsCID, "");
        assertEq(timestamp, 0);
        assertFalse(exists);
    }

    // --- addHandoff / getHandoffs ---

    function test_AddHandoff_StoresEntryAndEmitsEvent() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.HandoffRecorded(keccak256(bytes("batch-1")), "batch-1", address(0xD157), 2000);

        vm.prank(recorder);
        registry.addHandoff("batch-1", address(0xD157), 2000);

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 1);
        assertEq(result[0].distributor, address(0xD157));
        assertEq(result[0].timestamp, 2000);
    }

    function test_AddHandoff_AccumulatesMultipleEntries() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
        registry.addHandoff("batch-1", address(0xD157), 2000);
        registry.addHandoff("batch-1", address(0xD158), 3000);
        vm.stopPrank();

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 2);
        assertEq(result[1].distributor, address(0xD158));
    }

    function test_AddHandoff_RevertsWhenBatchNotFound() public {
        vm.prank(recorder);
        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchNotFound.selector, "unknown"));
        registry.addHandoff("unknown", address(0xD157), 2000);
    }

    function test_AddHandoff_RevertsWhenUnauthorized() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(stranger);
        vm.expectRevert();
        registry.addHandoff("batch-1", address(0xD157), 2000);
    }

    function test_GetHandoffs_ReturnsEmptyArrayForUnknownBatch() public view {
        BatchRegistry.Handoff[] memory result = registry.getHandoffs("unknown");
        assertEq(result.length, 0);
    }

    // --- addRejection / getRejections ---

    function test_AddRejection_StoresEntryAndEmitsEvent() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.RejectionRecorded(
            keccak256(bytes("batch-1")), "batch-1", address(0xD157), "Beras berbau tidak normal", "evidence-cid", 2000
        );

        vm.prank(recorder);
        registry.addRejection("batch-1", address(0xD157), "Beras berbau tidak normal", "evidence-cid", 2000);

        BatchRegistry.Rejection[] memory result = registry.getRejections("batch-1");
        assertEq(result.length, 1);
        assertEq(result[0].distributor, address(0xD157));
        assertEq(result[0].reason, "Beras berbau tidak normal");
        assertEq(result[0].evidenceCID, "evidence-cid");
        assertEq(result[0].timestamp, 2000);
    }

    function test_AddRejection_RevertsWhenBatchNotFound() public {
        vm.prank(recorder);
        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchNotFound.selector, "unknown"));
        registry.addRejection("unknown", address(0xD157), "reason", "cid", 2000);
    }

    function test_AddRejection_RevertsWhenUnauthorized() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(stranger);
        vm.expectRevert();
        registry.addRejection("batch-1", address(0xD157), "reason", "cid", 2000);
    }

    function test_GetRejections_ReturnsEmptyArrayForUnknownBatch() public view {
        BatchRegistry.Rejection[] memory result = registry.getRejections("unknown");
        assertEq(result.length, 0);
    }
}
