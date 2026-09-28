// ABI JejakPanganBatch (Blockchain/contracts/JejakPanganBatch.sol) dalam format
// human-readable ethers.
//
// Ditulis di sini, bukan diimpor dari Blockchain/artifacts, supaya deploy
// Backend tidak ikut membutuhkan build Hardhat. Test
// test/chain-abi.test.js memastikan daftar ini tetap cocok dengan hasil compile.
export const JEJAKPANGAN_BATCH_ABI = [
  'function MINTER_ROLE() view returns (bytes32)',
  'function hasRole(bytes32 role, address account) view returns (bool)',
  'function mintBatch(uint256 batchId, uint256 unitCount, bytes32 dataHash, string ipfsCID) returns (uint256)',
  'function verifyBatch(uint256 batchId) view returns (bytes32 dataHash, string ipfsCID, uint256 timestamp, bool exists)',
  'function addHandoff(uint256 batchId, address to, uint256 amount)',
  'function recordReceipt(uint256 batchId, address holder, uint8 condition, bytes32 reportHash)',
  'function handoffCount(uint256 batchId) view returns (uint256)',
  'function getHandoff(uint256 batchId, uint256 index) view returns (tuple(address to, uint256 amount, uint8 condition, bytes32 reportHash, uint256 handedAt, uint256 confirmedAt))',
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function uri(uint256 batchId) view returns (string)',
  'event BatchMinted(uint256 indexed batchId, uint256 unitCount, bytes32 dataHash, string ipfsCID)',
  'event HandoffRecorded(uint256 indexed batchId, address indexed to, uint256 amount, uint256 timestamp)',
  'event ReceiptConfirmed(uint256 indexed batchId, address indexed by, uint8 condition, bytes32 reportHash)',
  'error BatchAlreadyMinted(uint256 batchId)',
  'error BatchNotFound(uint256 batchId)',
  'error ZeroUnitCount()',
  'error EmptyDataHash()',
  'error EmptyIpfsCid()',
  'error ZeroAddress()',
  'error InvalidCondition()',
  'error NotBatchHolder(uint256 batchId, address account)',
  'error NoPendingHandoff(uint256 batchId, address holder)',
  'error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)',
];

// enum ReceiptCondition { Pending, OK, Defect }
export const RECEIPT_CONDITION = { Pending: 0, OK: 1, Defect: 2 };
