import { config } from '../config.js';
import { query } from '../db/pool.js';
import { badRequest, conflict } from '../lib/errors.js';

// ═══════════════════════════════════════════════════════════════════════
// Dua mesin giling di penggilingan Pakal (keputusan tim, 23 Desember 2026)
//
//   - Mesin pemutihan      -> beras putih (disosoh), untuk komersial
//   - Mesin tanpa pemutihan -> beras giling tanpa disosoh
//
// Jenis beras sebuah batch ditentukan oleh mesin yang DIPILIH SENDIRI oleh
// Admin Pabrik saat mendaftarkan batch. Tidak ada pilihan bawaan: batch tanpa
// mesin ditolak, supaya tidak ada batch yang diam-diam masuk mesin yang salah.
//
// Kedua mesin bisa menggiling bersamaan, jadi tiap mesin punya antrean
// sendiri (batches.device_id = id mesin; indeks unik uq_batches_milling_device
// menjaga satu batch per mesin).
//
// Hanya ada SATU RiceGrader (config.MILL_DEVICE_ID) yang dipindah antar mesin,
// dan payload-nya tidak menyebut batch. Sejak 28 Des 2026 hasilnya mengikuti
// batch yang berjalan (lihat sasaranAlat di bawah).
// ═══════════════════════════════════════════════════════════════════════

export const JENIS_GILING = {
  sosoh_putih: {
    label: 'Beras putih (disosoh, komersial)',
    labelPendek: 'Beras putih',
    // Beras putih dinilai menurut SNI 6128:2020 seperti sebelumnya.
    dinilaiSni: true,
  },
  tanpa_sosoh: {
    label: 'Beras giling (tanpa pemutihan)',
    labelPendek: 'Tanpa pemutihan',
    // SNI 6128:2020 mewajibkan derajat sosoh 100% di semua kelas, jadi beras
    // yang tidak disosoh tidak diberi kelas mutu SNI (keputusan tim): hanya
    // angka terukurnya yang ditampilkan.
    dinilaiSni: false,
  },
};

export const JENIS_GILING_KEYS = Object.keys(JENIS_GILING);

// Batch yang dibuat sebelum ada dua mesin semuanya digiling dengan pemutihan.
export const JENIS_BAWAAN_LAMA = 'sosoh_putih';

export const MESIN = [
  { id: 'mesin-pemutihan', label: 'Mesin pemutihan', millingType: 'sosoh_putih' },
  { id: 'mesin-tanpa-pemutihan', label: 'Mesin tanpa pemutihan', millingType: 'tanpa_sosoh' },
];

export const MESIN_IDS = MESIN.map((m) => m.id);

export function mesinUntukJenis(millingType) {
  const m = MESIN.find((x) => x.millingType === millingType);
  if (!m) throw badRequest('Pilih mesin giling', [{ field: 'millingType', message: 'Pilih mesin pemutihan atau tanpa pemutihan' }]);
  return m;
}

export function ambilMesin(id) {
  return MESIN.find((m) => m.id === id) ?? null;
}

/** Jenis giling sebuah baris batch; batch lama (kolom kosong) = sosoh putih. */
export function jenisBatch(row) {
  return row?.milling_type && JENIS_GILING[row.milling_type] ? row.milling_type : JENIS_BAWAAN_LAMA;
}

export function labelJenis(millingType) {
  return JENIS_GILING[millingType]?.label ?? null;
}

export function bentukJenis(row) {
  const jenis = jenisBatch(row);
  const mesin = ambilMesin(row?.device_id);
  return {
    millingType: jenis,
    millingTypeLabel: JENIS_GILING[jenis].label,
    graded: JENIS_GILING[jenis].dinilaiSni,
    machine: mesin ? { id: mesin.id, label: mesin.label } : null,
  };
}

// ─── Batch yang sedang diukur RiceGrader ───────────────────────────────
/**
 * Batch yang menerima hasil RiceGrader saat ini.
 *
 *   - satu batch berjalan  -> batch itu, tanpa perlu dipilih;
 *   - dua batch berjalan   -> batch yang dipilih operator. Belum dipilih:
 *     batch null dan needsChoice true. Sistem sengaja tidak menebak, karena
 *     mutu yang salah batch bisa terkunci permanen di blockchain;
 *   - tidak ada yang jalan -> batch null.
 *
 * Pilihan berlaku selama batch itu masih digiling. Begitu selesai, pilihan
 * lama tidak dipakai lagi untuk batch berikutnya di mesin yang sama.
 */
export async function sasaranAlat(client = { query }, deviceId = config.MILL_DEVICE_ID) {
  const { rows: berjalan } = await client.query(
    `SELECT batch_id, token_id, device_id, milling_started_at FROM batches
      WHERE status = 'milling' AND device_id = ANY($1::text[])
      ORDER BY milling_started_at`,
    [MESIN_IDS]
  );
  if (berjalan.length <= 1) {
    return { deviceId, batch: berjalan[0] ?? null, needsChoice: false, changedAt: null, changedBy: null };
  }

  const { rows } = await client.query(
    `SELECT p.batch_id, p.diubah_pada, u.name AS diubah_oleh_nama
       FROM posisi_alat p LEFT JOIN users u ON u.id = p.diubah_oleh
      WHERE p.device_id = $1`,
    [deviceId]
  );
  const batch = berjalan.find((b) => b.batch_id === rows[0]?.batch_id) ?? null;
  return {
    deviceId,
    batch,
    needsChoice: batch === null,
    changedAt: batch ? rows[0].diubah_pada : null,
    changedBy: batch ? rows[0].diubah_oleh_nama : null,
  };
}

/** Bentuk sasaran alat untuk API: mesinnya saja, tanpa membuka isi batch operator lain. */
export function bentukSasaran(s) {
  const mesin = ambilMesin(s.batch?.device_id);
  return {
    deviceId: s.deviceId,
    machineId: mesin?.id ?? null,
    machineLabel: mesin?.label ?? null,
    needsChoice: s.needsChoice,
    changedAt: s.changedAt,
    changedBy: s.changedBy,
  };
}

/** Operator memilih batch yang sedang diukur, lewat mesin tempat batch itu digiling. */
export async function pilihBatchDiukur(machineId, user, deviceId = config.MILL_DEVICE_ID) {
  const mesin = ambilMesin(machineId);
  if (!mesin) {
    throw badRequest('Mesin tidak dikenal', [{ field: 'machineId', message: `Pilih salah satu: ${MESIN_IDS.join(', ')}` }]);
  }
  const { rowCount } = await query(
    `INSERT INTO posisi_alat (device_id, mesin_id, batch_id, diubah_oleh, diubah_pada)
     SELECT $1, b.device_id, b.batch_id, $3, now() FROM batches b
      WHERE b.status = 'milling' AND b.device_id = $2
     ON CONFLICT (device_id) DO UPDATE
       SET mesin_id = EXCLUDED.mesin_id, batch_id = EXCLUDED.batch_id,
           diubah_oleh = EXCLUDED.diubah_oleh, diubah_pada = now()`,
    [deviceId, machineId, user?.id ?? null]
  );
  if (rowCount === 0) throw conflict(`Tidak ada batch yang sedang digiling di ${mesin.label.toLowerCase()}.`);
  return sasaranAlat(undefined, deviceId);
}
