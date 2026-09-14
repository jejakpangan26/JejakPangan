// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract BatchRegistry is AccessControl {
    bytes32 public constant RECORDER_ROLE = keccak256("RECORDER_ROLE");

    struct Batch {
        bytes32 dataHash;
        string ipfsCID;
        uint256 timestamp;
        bool exists;
    }

    struct Handoff {
        address distributor;
        uint256 timestamp;
    }

    struct Rejection {
        address distributor;
        string reason;
        string evidenceCID;
        uint256 timestamp;
    }

    mapping(bytes32 => Batch) private batches;
    mapping(bytes32 => Handoff[]) private handoffs;
    mapping(bytes32 => Rejection[]) private rejections;

    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);

    event BatchRecorded(bytes32 indexed batchKey, string batchId, bytes32 dataHash, string ipfsCID, uint256 timestamp);
    event HandoffRecorded(bytes32 indexed batchKey, string batchId, address distributor, uint256 timestamp);
    event RejectionRecorded(
        bytes32 indexed batchKey, string batchId, address distributor, string reason, string evidenceCID, uint256 timestamp
    );

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (batches[key].exists) revert BatchAlreadyExists(batchId);

        batches[key] = Batch({dataHash: dataHash, ipfsCID: ipfsCID, timestamp: timestamp, exists: true});

        emit BatchRecorded(key, batchId, dataHash, ipfsCID, timestamp);
    }

    function verifyBatch(string calldata batchId)
        external
        view
        returns (bytes32 hash, uint256 ts, bool exists)
    {
        Batch storage b = batches[keccak256(bytes(batchId))];
        return (b.dataHash, b.timestamp, b.exists);
    }

    function getBatch(string calldata batchId)
        external
        view
        returns (bytes32 dataHash, string memory ipfsCID, uint256 timestamp, bool exists)
    {
        Batch storage b = batches[keccak256(bytes(batchId))];
        return (b.dataHash, b.ipfsCID, b.timestamp, b.exists);
    }

    function addHandoff(string calldata batchId, address distributor, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (!batches[key].exists) revert BatchNotFound(batchId);

        handoffs[key].push(Handoff({distributor: distributor, timestamp: timestamp}));

        emit HandoffRecorded(key, batchId, distributor, timestamp);
    }

    function getHandoffs(string calldata batchId) external view returns (Handoff[] memory) {
        return handoffs[keccak256(bytes(batchId))];
    }

    function addRejection(
        string calldata batchId,
        address distributor,
        string calldata reason,
        string calldata evidenceCID,
        uint256 timestamp
    )
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (!batches[key].exists) revert BatchNotFound(batchId);

        rejections[key].push(
            Rejection({distributor: distributor, reason: reason, evidenceCID: evidenceCID, timestamp: timestamp})
        );

        emit RejectionRecorded(key, batchId, distributor, reason, evidenceCID, timestamp);
    }

    function getRejections(string calldata batchId) external view returns (Rejection[] memory) {
        return rejections[keccak256(bytes(batchId))];
    }
}
