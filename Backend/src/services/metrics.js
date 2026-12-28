import { query } from '../db/pool.js';
import { badRequest } from '../lib/errors.js';
import { PARAM_TIDAK_DIPAKAI, tanpaParamLama } from './quality.js';

// Semua aturan metrik IoT dibaca dari tabel metric_definitions, tidak ada satu
// pun nama sensor yang di-hardcode di file ini. Itu yang membuat perubahan
// hardware (BME680 -> grain moisture sensor, misalnya) tidak menuntut migrasi
// database maupun perubahan kode.

// Definisi jarang berubah tapi dibaca di setiap payload IoT yang masuk.
// Di-cache 60 detik: cukup untuk menghindari query berulang, cukup pendek
// supaya perubahan threshold terasa tanpa perlu restart server.
const TTL_MS = 60_000;
let cache = { at: 0, byKey: new Map() };

export async function loadDefinitions({ force = false } = {}) {
  if (!force && Date.now() - cache.at < TTL_MS && cache.byKey.size > 0) {
    return cache.byKey;
  }

  const { rows } = await query(
    `SELECT metric_key, label, unit, decimals, min_valid, max_valid,
            anomaly_min, anomaly_max, source, include_in_hash, is_active, notes
       FROM metric_definitions
      ORDER BY metric_key`
  );

  const byKey = new Map();
  for (const r of rows) {
    byKey.set(r.metric_key, {
      ...r,
      decimals: Number(r.decimals),
      minValid: r.min_valid === null ? null : Number(r.min_valid),
      maxValid: r.max_valid === null ? null : Number(r.max_valid),
      anomalyMin: r.anomaly_min === null ? null : Number(r.anomaly_min),
      anomalyMax: r.anomaly_max === null ? null : Number(r.anomaly_max),
    });
  }

  cache = { at: Date.now(), byKey };
  return byKey;
}

export function clearCache() {
  cache = { at: 0, byKey: new Map() };
}

// Menempelkan satuan ke angka. '%' menempel langsung ('18.5%'), satuan
// berupa kata diberi spasi ('2 butir') -- pesan ini dibaca manusia di
// dashboard admin, bukan hanya di-parse mesin.
const satuan = (nilai, unit) => (unit === '%' ? `${nilai}${unit}` : `${nilai} ${unit}`);

/**
 * Memvalidasi payload metrik dari gateway dan menandai anomali.
 *
 * Dua hal dibedakan dengan sengaja:
 *   - DI LUAR min_valid/max_valid  -> payload DITOLAK. Nilai seperti kadar air
 *     -5% atau 300% berarti sensornya rusak, bukan berasnya bermasalah.
 *     Data seperti ini tidak boleh masuk DB apalagi ikut ke hash blockchain.
 *   - DI LUAR anomaly_min/max      -> payload DITERIMA tapi ditandai.
 *     Nilainya masuk akal secara fisik, hanya di luar batas mutu -- dan itu
 *     justru informasi yang kita cari (F-08).
 */
export async function validateMetrics(metrics) {
  const defs = await loadDefinitions();

  if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
    throw badRequest('Field "metrics" harus berupa objek berisi pasangan metrik dan nilainya');
  }

  // Parameter yang tidak dipakai lagi dibuang tanpa menolak payload-nya.
  const entries = Object.entries(tanpaParamLama(metrics));
  if (entries.length === 0) {
    throw badRequest('Field "metrics" tidak boleh kosong');
  }

  const clean = {};
  const anomalies = [];
  const problems = [];

  for (const [key, rawValue] of entries) {
    const def = defs.get(key);

    if (!def) {
      problems.push({
        field: `metrics.${key}`,
        message: `Metrik "${key}" tidak terdaftar. Metrik yang dikenal: ${[...defs.keys()].filter((k) => !PARAM_TIDAK_DIPAKAI.includes(k)).join(', ')}`,
      });
      continue;
    }

    if (!def.is_active) {
      problems.push({
        field: `metrics.${key}`,
        message: `Metrik "${key}" sedang dinonaktifkan dan tidak menerima data`,
      });
      continue;
    }

    const value = Number(rawValue);
    if (!Number.isFinite(value)) {
      problems.push({ field: `metrics.${key}`, message: `Nilai harus berupa angka, menerima "${rawValue}"` });
      continue;
    }

    if (def.minValid !== null && value < def.minValid) {
      problems.push({
        field: `metrics.${key}`,
        message: `Nilai ${value} di bawah batas wajar ${def.minValid} ${def.unit} — kemungkinan sensor bermasalah`,
      });
      continue;
    }

    if (def.maxValid !== null && value > def.maxValid) {
      problems.push({
        field: `metrics.${key}`,
        message: `Nilai ${value} di atas batas wajar ${def.maxValid} ${def.unit} — kemungkinan sensor bermasalah`,
      });
      continue;
    }

    clean[key] = Number(value.toFixed(def.decimals));

    if (def.anomalyMin !== null && value < def.anomalyMin) {
      anomalies.push({
        metricKey: key,
        label: def.label,
        actual: value,
        threshold: def.anomalyMin,
        direction: 'below',
        unit: def.unit,
        message: `${def.label} ${satuan(value, def.unit)} di bawah batas ${satuan(def.anomalyMin, def.unit)}`,
      });
    }

    if (def.anomalyMax !== null && value > def.anomalyMax) {
      anomalies.push({
        metricKey: key,
        label: def.label,
        actual: value,
        threshold: def.anomalyMax,
        direction: 'above',
        unit: def.unit,
        message: `${def.label} ${satuan(value, def.unit)} melebihi batas ${satuan(def.anomalyMax, def.unit)}`,
      });
    }
  }

  if (problems.length > 0) {
    throw badRequest('Ada nilai metrik yang tidak bisa diterima', problems);
  }

  return { metrics: clean, anomalies, isAnomaly: anomalies.length > 0 };
}

/**
 * Rata-rata tiap metrik untuk satu batch, digabung dari pembacaan berkala
 * (iot_readings) dan hasil sampling kamera (grain_samples).
 *
 * Keduanya diagregasi TERPISAH lalu digabung, karena cadence-nya berbeda:
 * kadar air terbaca tiap 30 detik, hasil CV muncul per sampling 20-50 butir.
 * Kalau dirata-ratakan dalam satu kumpulan, sampling yang jarang akan
 * tenggelam oleh pembacaan yang sering.
 */
export async function aggregateForBatch(batchId) {
  const defs = await loadDefinitions();

  const { rows } = await query(
    `WITH gabungan AS (
       SELECT metrics, 'reading' AS asal FROM iot_readings   WHERE batch_id = $1
       UNION ALL
       SELECT metrics, 'sample'  AS asal FROM grain_samples  WHERE batch_id = $1
     ),
     terurai AS (
       SELECT asal, key AS metric_key, (value #>> '{}')::numeric AS nilai
         FROM gabungan, jsonb_each(metrics)
     )
     SELECT metric_key,
            asal,
            avg(nilai)   AS rata_rata,
            min(nilai)   AS minimum,
            max(nilai)   AS maksimum,
            count(*)::int AS jumlah
       FROM terurai
      GROUP BY metric_key, asal`,
    [batchId]
  );

  const perMetric = {};
  for (const r of rows) {
    const def = defs.get(r.metric_key);
    if (!def) continue;

    // Satu metrik hanya datang dari satu sumber, jadi tidak ada yang tertimpa.
    perMetric[r.metric_key] = {
      metricKey: r.metric_key,
      label: def.label,
      unit: def.unit,
      source: r.asal,
      average: Number(Number(r.rata_rata).toFixed(def.decimals)),
      min: Number(Number(r.minimum).toFixed(def.decimals)),
      max: Number(Number(r.maksimum).toFixed(def.decimals)),
      sampleCount: r.jumlah,
      includeInHash: def.include_in_hash,
    };
  }

  // Yang ikut masuk hash hanya metrik ber-include_in_hash, dan hanya nilai
  // rata-ratanya. Desimalnya diambil dari definisi, bukan dipukul rata.
  const forHash = {};
  const decimals = {};
  for (const m of Object.values(perMetric)) {
    if (!m.includeInHash) continue;
    forHash[m.metricKey] = m.average;
    decimals[m.metricKey] = defs.get(m.metricKey).decimals;
  }

  const totalSamples = Object.values(perMetric).reduce((a, m) => a + m.sampleCount, 0);

  return { perMetric, forHash, decimals, hasData: totalSamples > 0, totalSamples };
}
