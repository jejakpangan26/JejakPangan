import { config } from '../config.js';
import { query } from '../db/pool.js';
import { badRequest } from '../lib/errors.js';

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
// Hanya ada SATU RiceGrader (config.MILL_DEVICE_ID) yang dipindah antar mesin.
// Admin Pabrik menandai di layar antrean alat itu sedang di mesin mana, dan
// hasil RiceGrader masuk ke batch yang sedang digiling di mesin tersebut.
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

// ─── Posisi RiceGrader ─────────────────────────────────────────────────
/**
 * Mesin tempat RiceGrader sedang terpasang. Bila belum pernah diatur, alat
 * dianggap di mesin pemutihan (perilaku sebelum ada dua mesin).
 */
export async function posisiAlat(client = { query }, deviceId = config.MILL_DEVICE_ID) {
  const { rows } = await client.query(
    `SELECT p.mesin_id, p.diubah_pada, u.name AS diubah_oleh_nama
       FROM posisi_alat p LEFT JOIN users u ON u.id = p.diubah_oleh
      WHERE p.device_id = $1`,
    [deviceId]
  );
  const r = rows[0];
  const mesin = ambilMesin(r?.mesin_id) ?? MESIN[0];
  return {
    deviceId,
    machineId: mesin.id,
    machineLabel: mesin.label,
    millingType: mesin.millingType,
    changedAt: r?.diubah_pada ?? null,
    changedBy: r?.diubah_oleh_nama ?? null,
  };
}

/** Mesin yang menerima hasil dari perangkat ini. */
export async function mesinUntukAlat(client, deviceId) {
  if (deviceId !== config.MILL_DEVICE_ID) return deviceId;
  return (await posisiAlat(client, deviceId)).machineId;
}

export async function pindahkanAlat(machineId, user, deviceId = config.MILL_DEVICE_ID) {
  if (!ambilMesin(machineId)) {
    throw badRequest('Mesin tidak dikenal', [{ field: 'machineId', message: `Pilih salah satu: ${MESIN_IDS.join(', ')}` }]);
  }
  await query(
    `INSERT INTO posisi_alat (device_id, mesin_id, diubah_oleh, diubah_pada)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (device_id) DO UPDATE
       SET mesin_id = EXCLUDED.mesin_id, diubah_oleh = EXCLUDED.diubah_oleh, diubah_pada = now()`,
    [deviceId, machineId, user?.id ?? null]
  );
  return posisiAlat(undefined, deviceId);
}
