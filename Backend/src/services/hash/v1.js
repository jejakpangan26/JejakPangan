import { createHash } from 'node:crypto';
import { canonicalize, normalizeName, decimal, dateOnly } from './canonical.js';

export const HASH_VERSION = '1';

// Struktur payload hash v1.
//
// Perhatikan `metrics`: sebuah objek dinamis, BUKAN daftar kolom tetap.
// Itu disengaja. Selama tim IoT belum mengunci sensor mana yang dipakai
// (lihat butir no.02 dokumen review), daftar metrik akan berubah -- dan
// dengan bentuk ini, menambah atau mengganti metrik tidak mengubah struktur
// payload sama sekali, jadi HASH_VERSION tidak perlu naik.
//
// `salt` menjawab butir no.10: nama petani entropinya rendah dan bisa ditebak
// dari hash. Salt acak per batch membuat hash tetap membuktikan integritas
// tanpa ikut membocorkan isinya.
export function buildPayload(batch, metrics = {}, options = {}) {
  // Jumlah desimal per metrik diambil dari metric_definitions, bukan dipaksa 2.
  // `benda_asing_count` adalah cacahan butir -- '0' bukan '0.00'. Formatnya
  // tetap ditentukan di dalam modul ini, bukan oleh pemanggil, supaya hasilnya
  // tidak bergantung pada siapa yang memanggil.
  const metricDecimals = options.metricDecimals ?? {};
  const metricEntries = {};
  for (const [key, value] of Object.entries(metrics)) {
    // Metrik selalu string desimal -- lihat canonical.js soal float.
    metricEntries[key] =
      value === null || value === undefined ? null : decimal(value, metricDecimals[key] ?? 2);
  }

  return {
    hashVersion: HASH_VERSION,
    batchId: String(batch.batch_id ?? batch.batchId),
    farmerName: normalizeName(batch.farmer_name ?? batch.farmerName),
    riceVariety: String(batch.rice_variety ?? batch.riceVariety),
    harvestDate: dateOnly(batch.harvest_date ?? batch.harvestDate),
    weightKg: decimal(batch.weight_kg ?? batch.weightKg, 2),
    ipfsCid: batch.ipfs_cid ?? batch.ipfsCid ?? null,
    metrics: metricEntries,
    grade: batch.grade ?? 'UNGRADED',
    gradingRulesetVersion: options.gradingRulesetVersion ?? batch.grading_ruleset_version ?? null,
    salt: String(batch.hash_salt ?? batch.hashSalt),
  };
}

export function computeHash(batch, metrics = {}, options = {}) {
  const payload = buildPayload(batch, metrics, options);
  const canonical = canonicalize(payload);
  const digest = createHash('sha256').update(canonical, 'utf8').digest('hex');
  return { hash: digest, canonical, payload, hashVersion: HASH_VERSION };
}
