import { createHash } from 'node:crypto';
import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { conflict } from '../lib/errors.js';
import { tolakSimulasi } from '../lib/pengamanSimulasi.js';
import { ambilBatch, buatAlert, catatEvent, LABEL_STATUS } from './batches.js';
import { chain, custodyAddress } from './chain/index.js';
import { canonicalize } from './hash/canonical.js';
import { withBatchLock } from './locks.js';

// Serah terima ke distributor (PRD v1.2 F-06) dan penolakan (F-10).
//
// On-chain: addHandoff (token pindah ke distributor) lalu recordReceipt
// dengan kondisi OK atau Defect + hash laporan. Penolakan = Defect.
//
// Laporan serah terima (kondisi, alasan, catatan, CID foto bukti) disimpan
// lengkap di batch_events, dan hash-nya yang dicatat on-chain. Siapa pun yang
// memegang laporannya bisa membuktikan isinya tidak diubah.

export const KONDISI_TERIMA = ['Baik', 'Cukup', 'Rusak'];

export const ALASAN_TOLAK = [
  'Beras berbau tidak normal / apek',
  'Ditemukan kutu atau kontaminan',
  'Berat tidak sesuai yang tertera',
  'Kemasan rusak / QR Code tidak terbaca',
  'Kondisi lainnya',
];

/** Laporan serah terima dalam bentuk kanonik, beserta hash-nya. */
export function buatLaporan(fields) {
  const laporan = Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, v === null || v === undefined ? null : String(v)])
  );
  const hash = createHash('sha256').update(canonicalize(laporan), 'utf8').digest('hex');
  return { laporan, hash };
}

async function serahTerima(ref, user, { accepted, condition, reason, notes, photoCid }) {
  const awal = await ambilBatch(ref);

  return withBatchLock(awal.batch_id, async () => {
    const batch = await ambilBatch(awal.batch_id);
    if (batch.status !== 'on_chain_minted') {
      throw conflict(
        `Batch #${batch.token_id} berstatus "${LABEL_STATUS[batch.status] ?? batch.status}". ` +
          'Hanya batch yang sudah tercatat di blockchain dan belum diterima yang bisa dikonfirmasi.'
      );
    }

    tolakSimulasi(config);

    const { rows } = await query(`SELECT id, wallet_address FROM users WHERE id = $1`, [user.id]);
    const tujuan = custodyAddress(rows[0]);

    // PRD F-06: hash dari batchId + distributorId + timestamp + kondisi.
    const { laporan, hash: reportHash } = buatLaporan({
      batchId: batch.token_id,
      distributorId: user.id,
      distributorAddress: tujuan.toLowerCase(),
      timestamp: new Date().toISOString(),
      decision: accepted ? 'accepted' : 'rejected',
      condition,
      reason,
      notes,
      photoCid,
    });

    // Rusak tetap boleh diterima, tapi tercatat sebagai Defect on-chain.
    const kondisiOnChain = accepted && condition !== 'Rusak' ? 'OK' : 'Defect';

    const hasil = await chain.recordHandoff({
      batchUuid: batch.batch_id,
      tokenId: batch.token_id,
      to: tujuan,
      amount: batch.unit_count,
      condition: kondisiOnChain,
      reportHash,
    });

    const final = await withTransaction(async (c) => {
      const { rows: diubah } = accepted
        ? await c.query(
            `UPDATE batches SET status = 'distributed', distributed_at = now(), updated_at = now()
              WHERE batch_id = $1 AND status = 'on_chain_minted' RETURNING *`,
            [batch.batch_id]
          )
        : await c.query(
            `UPDATE batches SET status = 'rejected', rejection_source = 'distributor', rejection_reason = $2,
                    updated_at = now()
              WHERE batch_id = $1 AND status = 'on_chain_minted' RETURNING *`,
            [batch.batch_id, notes ? `${reason}: ${notes}` : reason]
          );

      await catatEvent(c, {
        batchId: batch.batch_id,
        eventType: accepted ? 'handoff' : 'rejected',
        actorId: user.id,
        payload: {
          report: laporan,
          reportHash,
          onChainCondition: kondisiOnChain,
          handoffTxHash: hasil.handoffTxHash ?? null,
          simulated: hasil.simulated === true,
        },
        txHash: hasil.txHash,
      });

      if (!accepted) {
        // "Admin mendapat notifikasi penolakan untuk evaluasi program" (F-10).
        await buatAlert(c, {
          batchId: batch.batch_id,
          alertType: 'batch_rejected',
          message: `Batch #${batch.token_id} ditolak distributor: ${reason}${notes ? ` — ${notes}` : ''}`,
        });
      }
      return diubah[0];
    });

    return { batch: final ?? (await ambilBatch(batch.batch_id)), chain: { ...hasil, to: tujuan, reportHash, condition: kondisiOnChain } };
  });
}

export function acceptBatch(ref, data, user) {
  return serahTerima(ref, user, { accepted: true, condition: data.condition, reason: null, notes: data.notes, photoCid: data.photoCid });
}

export function rejectBatch(ref, data, user) {
  return serahTerima(ref, user, { accepted: false, condition: 'Defect', reason: data.reason, notes: data.notes, photoCid: data.photoCid });
}
