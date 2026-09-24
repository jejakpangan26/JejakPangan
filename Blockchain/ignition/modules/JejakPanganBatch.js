import { buildModule } from '@nomicfoundation/hardhat-ignition/modules';

// Deploy JejakPanganBatch.
//
// admin  = pemegang DEFAULT_ADMIN_ROLE. Untuk Amoy/mainnet sebaiknya alamat
//          multi-sig (Safe), bukan wallet yang kuncinya ada di server.
// minter = wallet operasional backend (CHAIN_RECORDER_PRIVATE_KEY di Backend/.env).
//
// Tanpa parameter, keduanya jatuh ke akun deployer -- cukup untuk localhost.
export default buildModule('JejakPanganBatchModule', (m) => {
  const deployer = m.getAccount(0);
  const admin = m.getParameter('admin', deployer);
  const minter = m.getParameter('minter', deployer);

  const jejakPanganBatch = m.contract('JejakPanganBatch', [admin, minter]);

  return { jejakPanganBatch };
});
