import { config } from '../../config.js';

// Adapter Polygon sungguhan. Belum aktif -- menunggu tiga hal dari tim
// blockchain (lihat butir no.03 & no.04 dokumen review):
//
//   1. Alamat contract hasil deploy ke Amoy (chainId 80002).
//      CATATAN: Mumbai sudah dimatikan Polygon sejak April 2024.
//   2. RPC URL dari provider (Alchemy/Infura), bukan RPC publik.
//   3. Kesepakatan pola role: recordBatch/addHandoff dijalankan hot wallet
//      ber-role RECORDER, sementara multi-sig memegang grantRole/revokeRole/
//      pause/upgrade.
//
// Begitu ketiganya ada: `npm install ethers --workspace Backend`, isi fungsi
// di bawah, set CHAIN_MODE=polygon. Tidak ada file lain yang perlu disentuh.

const notReady = (fn) => {
  const missing = [
    !config.CHAIN_RPC_URL && 'CHAIN_RPC_URL',
    !config.CHAIN_CONTRACT_ADDRESS && 'CHAIN_CONTRACT_ADDRESS',
    !config.CHAIN_RECORDER_PRIVATE_KEY && 'CHAIN_RECORDER_PRIVATE_KEY',
  ].filter(Boolean);

  return new Error(
    `Adapter Polygon belum siap dipakai untuk ${fn}(). ` +
      (missing.length
        ? `Env berikut masih kosong: ${missing.join(', ')}.`
        : 'Implementasi ethers.js belum diisi.') +
      ` Untuk sementara jalankan dengan CHAIN_MODE=simulated.`
  );
};

export const mode = 'polygon';

export async function recordBatch() {
  throw notReady('recordBatch');
}

export async function addHandoff() {
  throw notReady('addHandoff');
}

export async function verifyBatch() {
  throw notReady('verifyBatch');
}
