import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { AppError, badRequest, conflict } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { tolakSimulasi } from '../lib/pengamanSimulasi.js';
import { ambilBatch, catatEvent, LABEL_STATUS } from './batches.js';
import { cacheDel } from './cache.js';
import { chain } from './chain/index.js';
import { withBatchLock } from './locks.js';

// ═══════════════════════════════════════════════════════════════════════
// Burn batch: pembatalan permanen SETELAH batch tercatat on-chain
//
// Untuk batch yang tidak boleh beredar walau sudah di-mint, misalnya batch uji
// gladi. Hanya Admin Sistem yang boleh, dan hanya untuk batch "Tercatat di
// blockchain" yang belum diterima distributor, karena tokennya harus masih
// dipegang wallet recorder.
//
//   1. Seluruh unit token dikirim ke 0x...dEaD (chain/polygon.js burnBatch).
//      Catatan mint (hash + CID) tetap ada di contract karena blockchain tidak
//      bisa dihapus.
//   2. Status batch menjadi 'burned'. Batch hilang dari daftar, ringkasan, dan
//      laporan, dan halaman verifikasi hanya menampilkan "DIBATALKAN".
//
// Idempoten seperti commit: hash transaksi burn disimpan begitu terkirim, dan
// percobaan berikutnya memeriksa transaksi itu dulu.
// ═══════════════════════════════════════════════════════════════════════

/**
 * @param {string} ref  UUID atau tokenId
 * @param {{ reason: string, confirmTokenId: number, actorId: string }} opts
 */
export async function burnBatch(ref, { reason, confirmTokenId, actorId }) {
  const awal = await ambilBatch(ref);
  // Pengaman salah klik: admin harus mengetik nomor batch yang akan di-burn.
  if (Number(awal.token_id) !== Number(confirmTokenId)) {
    throw badRequest('Nomor batch konfirmasi tidak cocok.', [
      { field: 'confirmTokenId', message: `Ketik ${awal.token_id} untuk mengonfirmasi burn batch ini.` },
    ]);
  }

  return withBatchLock(
    awal.batch_id,
    async () => {
      const b = await ambilBatch(awal.batch_id);

      if (b.status === 'burned') {
        return {
          batch: b,
          chain: { txHash: b.burn_tx_hash, alreadyBurned: true, simulated: chain.mode === 'simulated' },
        };
      }
      if (b.status !== 'on_chain_minted') {
        throw conflict(
          `Batch #${b.token_id} berstatus "${LABEL_STATUS[b.status] ?? b.status}". Burn hanya untuk batch yang sudah ` +
            'tercatat di blockchain dan belum diterima distributor.'
        );
      }

      tolakSimulasi(config);

      if (b.burn_tx_hash) {
        // Transaksi burn dari percobaan sebelumnya mungkin masih menunggu.
        const s = await chain.getTxStatus(b.burn_tx_hash);
        if (s.found && !s.confirmed) {
          throw new AppError(409, 'CHAIN_TX_PENDING', `Transaksi burn ${b.burn_tx_hash} masih menunggu konfirmasi. Coba lagi sebentar.`);
        }
      }

      const hasil = await chain.burnBatch({
        batchUuid: b.batch_id,
        tokenId: b.token_id,
        amount: b.unit_count,
        onSent: (txHash) =>
          query(`UPDATE batches SET burn_tx_hash = $2, updated_at = now() WHERE batch_id = $1`, [b.batch_id, txHash]),
      });
      const txHash = hasil.txHash ?? b.burn_tx_hash ?? null;

      const final = await withTransaction(async (c) => {
        const { rows } = await c.query(
          `UPDATE batches SET status = 'burned', burned_at = now(), burn_tx_hash = $2, burn_reason = $3,
                  burned_by = $4, updated_at = now()
            WHERE batch_id = $1 AND status = 'on_chain_minted' RETURNING *`,
          [b.batch_id, txHash, reason, actorId]
        );
        if (rows.length === 0) throw conflict('Status batch berubah saat di-burn. Muat ulang lalu periksa lagi.');
        await catatEvent(c, {
          batchId: b.batch_id,
          eventType: 'burned',
          actorId,
          payload: {
            reason,
            amount: hasil.amount ?? null,
            network: hasil.network ?? chain.describe().network,
            simulated: hasil.simulated === true,
            alreadyBurned: hasil.alreadyBurned === true,
            blockNumber: hasil.blockNumber ?? null,
          },
          txHash,
        });
        return rows[0];
      });

      // Catatan mint di rantai tidak berubah, tapi salinan cache-nya dibuang
      // supaya tidak ada sisa pembacaan lama.
      await cacheDel(`chain:${chain.mode}:${b.token_id}`);
      logger.info({ tokenId: Number(b.token_id), txHash, simulated: hasil.simulated === true }, 'Batch di-burn');

      return { batch: final, chain: { ...hasil, txHash, explorerUrl: chain.explorerTxUrl(txHash) } };
    },
    { busyMessage: 'Batch ini sedang diproses. Tunggu beberapa detik.' }
  );
}
