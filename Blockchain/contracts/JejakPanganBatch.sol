// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
// OpenZeppelin v5 memindahkan ReentrancyGuard dari security/ ke utils/.
// Path security/ yang tertulis di PRD v1.2 tidak ada lagi dan gagal compile.
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title JejakPanganBatch — satu token ERC-1155 per batch beras
/// @notice Hanya hash dan CID metadata yang disimpan on-chain; data lengkap
///         ada di database dan IPFS (PRD v1.2 §5.2 "hash on-chain, data off-chain").
///         tokenId = batchId publik (nomor urut yang tercetak di QR),
///         amount  = jumlah unit kemasan dalam batch.
contract JejakPanganBatch is ERC1155, AccessControl, ReentrancyGuard {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");

    struct BatchRecord {
        bytes32 dataHash;
        string ipfsCID;
        uint256 timestamp;
        bool exists;
    }

    enum ReceiptCondition {
        Pending,
        OK,
        Defect
    }

    struct HandoffRecord {
        address to;
        uint256 amount;
        ReceiptCondition condition;
        // Hash laporan serah terima (kondisi, alasan, foto bukti). Nol selama Pending.
        bytes32 reportHash;
        uint256 handedAt;
        uint256 confirmedAt;
    }

    mapping(uint256 => BatchRecord) public batchRecords;
    mapping(uint256 => HandoffRecord[]) private _handoffs;

    event BatchMinted(uint256 indexed batchId, uint256 unitCount, bytes32 dataHash, string ipfsCID);
    event HandoffRecorded(uint256 indexed batchId, address indexed to, uint256 amount, uint256 timestamp);
    event ReceiptConfirmed(uint256 indexed batchId, address indexed by, ReceiptCondition condition, bytes32 reportHash);

    error BatchAlreadyMinted(uint256 batchId);
    error BatchNotFound(uint256 batchId);
    error ZeroUnitCount();
    error EmptyDataHash();
    error EmptyIpfsCid();
    error ZeroAddress();
    error InvalidCondition();
    error NotBatchHolder(uint256 batchId, address account);
    error NoPendingHandoff(uint256 batchId, address holder);

    /// @param admin  pemegang DEFAULT_ADMIN_ROLE (grant/revoke role). Sebaiknya multi-sig.
    /// @param minter wallet operasional backend yang memanggil mintBatch/addHandoff/recordReceipt.
    ///               PRD v1.2 memakai satu alamat untuk keduanya; dipisah supaya kunci panas
    ///               di server tidak bisa memberi role ke alamat lain kalau bocor.
    constructor(address admin, address minter) ERC1155("") {
        if (admin == address(0) || minter == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MINTER_ROLE, minter);
    }

    // ─── F-03: pencatatan batch ────────────────────────────────────────────

    function mintBatch(uint256 batchId, uint256 unitCount, bytes32 dataHash, string calldata ipfsCID)
        external
        onlyRole(MINTER_ROLE)
        nonReentrant
        returns (uint256)
    {
        if (batchRecords[batchId].exists) revert BatchAlreadyMinted(batchId);
        if (unitCount == 0) revert ZeroUnitCount();
        if (dataHash == bytes32(0)) revert EmptyDataHash();
        if (bytes(ipfsCID).length == 0) revert EmptyIpfsCid();

        // Record ditulis sebelum _mint: _mint memanggil onERC1155Received pada
        // penerima yang berupa contract, jadi state harus sudah final lebih dulu.
        batchRecords[batchId] = BatchRecord(dataHash, ipfsCID, block.timestamp, true);
        _mint(msg.sender, batchId, unitCount, "");

        emit BatchMinted(batchId, unitCount, dataHash, ipfsCID);
        return batchId;
    }

    function verifyBatch(uint256 batchId)
        external
        view
        returns (bytes32 dataHash, string memory ipfsCID, uint256 timestamp, bool exists)
    {
        BatchRecord memory r = batchRecords[batchId];
        return (r.dataHash, r.ipfsCID, r.timestamp, r.exists);
    }

    // ─── F-06 / F-10: serah terima ke distributor ──────────────────────────
    //
    // PRD v1.2 mendefinisikan addHandoff dua kali dengan parameter yang sama
    // (gagal compile). Di sini digabung jadi satu: transfer token, lalu catat
    // riwayatnya dengan kondisi Pending.

    function addHandoff(uint256 batchId, address to, uint256 amount) external onlyRole(MINTER_ROLE) nonReentrant {
        if (!batchRecords[batchId].exists) revert BatchNotFound(batchId);
        if (to == address(0)) revert ZeroAddress();

        _handoffs[batchId].push(HandoffRecord(to, amount, ReceiptCondition.Pending, bytes32(0), block.timestamp, 0));
        _safeTransferFrom(msg.sender, to, batchId, amount, "");

        emit HandoffRecorded(batchId, to, amount, block.timestamp);
    }

    /// @notice Konfirmasi oleh distributor yang memegang wallet sendiri (PRD v1.2).
    function confirmReceipt(uint256 batchId, ReceiptCondition condition, bytes32 reportHash) external {
        if (balanceOf(msg.sender, batchId) == 0) revert NotBatchHolder(batchId, msg.sender);
        _confirm(batchId, msg.sender, condition, reportHash);
    }

    /// @notice Konfirmasi yang dicatat backend atas nama distributor.
    /// @dev Tambahan di luar PRD: confirmReceipt mensyaratkan msg.sender memegang
    ///      token, artinya distributor wajib punya wallet dan POL untuk gas.
    ///      F-06 justru membuat distributor login lewat akun biasa dan backend
    ///      yang memanggil contract. Penolakan (F-10) = condition Defect.
    function recordReceipt(uint256 batchId, address holder, ReceiptCondition condition, bytes32 reportHash)
        external
        onlyRole(MINTER_ROLE)
    {
        _confirm(batchId, holder, condition, reportHash);
    }

    function _confirm(uint256 batchId, address holder, ReceiptCondition condition, bytes32 reportHash) private {
        if (condition == ReceiptCondition.Pending) revert InvalidCondition();

        HandoffRecord[] storage h = _handoffs[batchId];
        for (uint256 i = h.length; i > 0; i--) {
            HandoffRecord storage rec = h[i - 1];
            if (rec.to == holder && rec.condition == ReceiptCondition.Pending) {
                rec.condition = condition;
                rec.reportHash = reportHash;
                rec.confirmedAt = block.timestamp;
                emit ReceiptConfirmed(batchId, holder, condition, reportHash);
                return;
            }
        }
        revert NoPendingHandoff(batchId, holder);
    }

    function handoffCount(uint256 batchId) external view returns (uint256) {
        return _handoffs[batchId].length;
    }

    function getHandoff(uint256 batchId, uint256 index) external view returns (HandoffRecord memory) {
        return _handoffs[batchId][index];
    }

    // ─── Metadata ──────────────────────────────────────────────────────────

    function uri(uint256 batchId) public view override returns (string memory) {
        BatchRecord storage r = batchRecords[batchId];
        if (!r.exists) return "";
        return string.concat("ipfs://", r.ipfsCID);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC1155, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
