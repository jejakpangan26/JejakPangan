import { config } from '../config.js';
import { query } from '../db/pool.js';

// Deteksi scan tidak wajar dari scan_logs, dijalankan setiap kali konsumen
// memindai QR (services/verify.js). Hasilnya alert biasa, jadi muncul di
// layar Alert Admin Sistem dan Admin Pabrik pemilik batch.
//
// scan_logs sengaja tidak menyimpan data pribadi konsumen (PRD), jadi tidak
// ada lokasi atau IP. Yang bisa dibaca hanya batch, waktu, dan jumlah scan:
//
//   scan_rejected_batch  QR batch yang sudah ditolak masih dipindai: kemasan
//                        yang seharusnya ditarik masih beredar.
//   scan_excess          total scan jauh melebihi jumlah kemasan batch: label
//                        diduga disalin ke kemasan lain.
//   scan_burst           banyak scan satu batch dalam waktu singkat: pemindaian
//                        massal, misalnya mesin atau uji salinan.
//
// Alert yang sama tidak dibuat berulang: selama masih ada yang belum ditandai,
// atau (setelah ditandai) dalam 24 jam terakhir. Untuk scan_excess alert baru
// hanya dibuat saat totalnya melewati kelipatan dua berikutnya dari batas.

export const JENIS_ALERT_SCAN = ['scan_rejected_batch', 'scan_excess', 'scan_burst'];

const BATAS_BAWAAN = {
  maksPerKemasan: config.SCAN_MAKS_PER_KEMASAN,
  lonjakanJumlah: config.SCAN_LONJAKAN_JUMLAH,
  lonjakanMenit: config.SCAN_LONJAKAN_MENIT,
};

/**
 * Aturan deteksi, tanpa database. `total` dan `dalamJendela` sudah termasuk
 * scan yang baru saja dicatat.
 */
export function nilaiScan({ tokenId, status, unitCount, total, dalamJendela }, batas = BATAS_BAWAAN) {
  const temuan = [];

  if (status === 'rejected') {
    temuan.push({
      alertType: 'scan_rejected_batch',
      actual: total,
      threshold: null,
      bertingkat: false,
      message: `QR batch #${tokenId} dipindai padahal batch ini sudah ditolak. Kemasan yang seharusnya ditarik kemungkinan masih beredar.`,
    });
  }

  if (unitCount > 0) {
    const dasar = unitCount * batas.maksPerKemasan;
    if (total > dasar) {
      let tingkat = dasar;
      while (total > tingkat * 2) tingkat *= 2;
      temuan.push({
        alertType: 'scan_excess',
        actual: total,
        threshold: tingkat,
        bertingkat: true,
        message: `QR batch #${tokenId} sudah dipindai ${total} kali, lebih dari ${tingkat} kali untuk ${unitCount} kemasan. Label diduga disalin ke kemasan lain.`,
      });
    }
  }

  if (dalamJendela >= batas.lonjakanJumlah) {
    temuan.push({
      alertType: 'scan_burst',
      actual: dalamJendela,
      threshold: batas.lonjakanJumlah,
      bertingkat: false,
      message: `QR batch #${tokenId} dipindai ${dalamJendela} kali dalam ${batas.lonjakanMenit} menit terakhir. Bisa jadi pemindaian massal atau uji salinan label.`,
    });
  }

  return temuan;
}

async function simpanTemuan(batchId, t) {
  await query(
    `INSERT INTO alerts (batch_id, alert_type, actual_value, threshold_value, message)
     SELECT $1::uuid, $2::varchar, $3::numeric, $4::numeric, $5::text
      WHERE NOT EXISTS (
        SELECT 1 FROM alerts
         WHERE batch_id = $1::uuid AND alert_type = $2::varchar
           AND (acknowledged_at IS NULL
                OR CASE WHEN $6::boolean THEN threshold_value >= $4::numeric
                        ELSE created_at > now() - interval '24 hours' END))`,
    [batchId, t.alertType, t.actual, t.threshold, t.message, t.bertingkat]
  );
}

/** Dipanggil setelah satu scan dicatat. Batch uji dan batch yang di-burn dilewati. */
export async function periksaScan(batch, batas = BATAS_BAWAAN) {
  if (batch.is_test || batch.status === 'burned') return [];
  const { rows } = await query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE scanned_at > now() - make_interval(mins => $2))::int AS jendela
       FROM scan_logs WHERE batch_id = $1`,
    [batch.batch_id, batas.lonjakanMenit]
  );
  const temuan = nilaiScan(
    {
      tokenId: Number(batch.token_id),
      status: batch.status,
      unitCount: batch.unit_count === null ? 0 : Number(batch.unit_count),
      total: rows[0].total,
      dalamJendela: rows[0].jendela,
    },
    batas
  );
  for (const t of temuan) await simpanTemuan(batch.batch_id, t);
  return temuan;
}
