import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { selaluBatchUji } from '../lib/batchUji.js';
import { badRequest, conflict } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { ambilBatch, buatAlert, catatEvent, LABEL_STATUS, labelBatch } from './batches.js';
import { ambilFarmer } from './farmers.js';
import { validateMetrics } from './metrics.js';
import { publishCommand, publishState } from './mqtt.js';
import { gradeBatch, QUALITY_PARAMS, QUALITY_CLASS_LABEL, readQualityParams, SAMPLE_PARAM } from './quality.js';
import { commitBatch } from './commit.js';
import { CURRENT_HASH_VERSION } from './hash/index.js';
import { ambilMesin, jenisBatch, MESIN, MESIN_IDS, mesinUntukJenis, sasaranAlat } from './mesin.js';

// ═══════════════════════════════════════════════════════════════════════
// Alur penggilingan (activity & sequence diagram PRD v1.2)
//
//   Admin Pabrik mendaftarkan batch
//     -> mesin kosong?  ya : status milling, perintah "start" ke IoT,
//                             operator diberi tahu "mulai giling"
//                      tidak: status queued, menunggu giliran (otomatis)
//   IoT mengirim hasil "Selesai Checking"
//     -> hitung tingkat mutu (quality.js), lalu iot_complete -> commit ke
//        blockchain (commit.js). Sejak 28 Des 2026 batch di bawah SNI tidak
//        ditolak: hasil ujinya tetap dicatat dengan tingkat mutunya.
//     -> batch berikutnya di antrean otomatis jalan
//
// Operator menekan "Giling Selesai" sebagai jaring pengaman: kalau hasil IoT
// tidak datang dalam IOT_RESULT_TIMEOUT_SEC (default 5 menit), batch tetap
// diproses dengan iot_data_flag=false dan nilai 'N/A' di hash (AC-13).
//
// "Trigger mesin giling" di diagram, untuk saat ini, adalah notifikasi ke
// operator (mesin belum punya antarmuka yang bisa dipicu backend).
//
// Sejak 23 Des 2026 ada dua mesin (services/mesin.js): pemutihan dan tanpa
// pemutihan. Tiap mesin punya antrean sendiri dan bisa menggiling bersamaan.
// ═══════════════════════════════════════════════════════════════════════

const kunciAntrean = (mesinId) => `jejakpangan:milling-queue:${mesinId}`;

// Batch di salah satu mesin diukur RiceGrader (satu alat untuk dua mesin).
// Batch lama (device_id = id alat) tetap ke alatnya.
const alatUntuk = (deviceId) => (ambilMesin(deviceId) ? config.MILL_DEVICE_ID : (deviceId ?? config.MILL_DEVICE_ID));

// State retained = batch yang menerima hasil alat saat ini, atau null (tidak
// ada yang berjalan, atau dua berjalan dan operator belum memilih).
export async function terbitkanSasaran() {
  const { deviceId, batch } = await sasaranAlat();
  await publishState(
    deviceId,
    batch ? { tokenId: Number(batch.token_id), batchUuid: batch.batch_id, startedAt: batch.milling_started_at } : null
  );
  return batch;
}
const KOLOM_PARAM = Object.fromEntries(QUALITY_PARAMS.map((p) => [p.key, p.column]));

function pastikanV2(batch) {
  if (String(batch.hash_version) !== CURRENT_HASH_VERSION) {
    throw conflict(
      `Batch ${labelBatch(batch)} dibuat sebelum PRD v1.2 (hash v${batch.hash_version}) dan tidak bisa diproses alur baru. Daftarkan ulang sebagai batch baru.`
    );
  }
}

function pastikanStatus(batch, ...status) {
  if (!status.includes(batch.status)) {
    throw conflict(
      `Batch ${labelBatch(batch)} berstatus "${LABEL_STATUS[batch.status] ?? batch.status}", aksi ini hanya untuk: ` +
        status.map((s) => `"${LABEL_STATUS[s]}"`).join(', '),
      { status: batch.status, allowed: status }
    );
  }
}

// ─── Pendaftaran batch oleh Admin Pabrik ───────────────────────────────
export async function registerBatch(data, user) {
  // Mesin dipilih sendiri oleh Admin Pabrik; tanpa pilihan bawaan.
  const mesin = mesinUntukJenis(data.millingType);

  // Admin Pabrik hanya bisa memakai petani yang ia data sendiri.
  const farmer = await ambilFarmer(data.farmerId, user);
  if (!farmer.is_active) throw badRequest(`Petani ${farmer.farmer_id} sudah dinonaktifkan`);

  // PRD F-01: lokasi sawah wajib, dan diambil dari data petani: alamat sawah
  // (nama desa) dan/atau titik di peta. Admin Pabrik tidak lagi mengetik
  // lintang/bujur saat daftar batch; locationLat/locationLng dari API tetap
  // diterima untuk skrip lama.
  const kirimKoordinat = data.locationLat != null && data.locationLng != null;
  const lat = kirimKoordinat ? data.locationLat : farmer.field_lat === null ? null : Number(farmer.field_lat);
  const lng = kirimKoordinat ? data.locationLng : farmer.field_lng === null ? null : Number(farmer.field_lng);
  const adaAlamat = Boolean(farmer.village_name?.trim());
  if ((lat === null || lng === null) && !adaAlamat) {
    throw badRequest('Letak sawah petani belum diisi', [
      { field: 'farmerId', message: 'Lengkapi letak sawah (alamat atau titik peta) di data petani ini' },
    ]);
  }

  const batch = await withTransaction(async (c) => {
    // Nomor batch per operator (mulai 1). Kunci per operator supaya dua
    // pendaftaran bersamaan tidak mendapat nomor yang sama; indeks unik
    // batches_nomor_per_operator menjadi pengaman terakhir.
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`nomor-batch:${user.id}`]);
    const { rows } = await c.query(
      `INSERT INTO batches (farmer_id, rice_variety, harvest_date, weight_kg, package_size_kg, unit_count,
                            location_lat, location_lng, notes, mill_name, partner_batch_no,
                            registered_by, hash_version, device_id, milling_type, is_test, status, queued_at, nomor_operator)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'queued',now(),
               (SELECT coalesce(max(nomor_operator), 0) + 1 FROM batches WHERE registered_by = $12))
       RETURNING *`,
      [
        farmer.farmer_id,
        data.riceVariety,
        data.harvestDate,
        data.weightKg,
        data.packageSizeKg,
        data.unitCount ?? null,
        lat,
        lng,
        data.notes ?? null,
        data.millName ?? null,
        data.partnerBatchNo ?? null,
        user.id,
        CURRENT_HASH_VERSION,
        // Antrean per mesin: batch masuk antrean mesin yang dipilih.
        mesin.id,
        mesin.millingType,
        data.isTest === true || selaluBatchUji(config),
      ]
    );
    const b = rows[0];
    await catatEvent(c, { batchId: b.batch_id, eventType: 'created', actorId: user.id });
    await catatEvent(c, {
      batchId: b.batch_id,
      eventType: 'queued',
      actorId: user.id,
      payload: { machineId: mesin.id, millingType: mesin.millingType },
    });
    return b;
  });

  const dimulai = await advanceQueue(mesin.id);
  const terbaru = await ambilBatch(batch.batch_id);

  return {
    batch: terbaru,
    started: dimulai.some((d) => d.batch_id === batch.batch_id),
  };
}

// ─── Antrean ───────────────────────────────────────────────────────────
/**
 * Menjalankan batch berikutnya di setiap mesin yang kosong (atau hanya di
 * `mesinId` bila diberikan). Aman dipanggil kapan saja dan dari mana saja:
 * advisory lock per mesin membuat pemeriksaan "mesin kosong?" dan pengambilan
 * antrean terjadi atomik, dan indeks unik uq_batches_milling_device menjadi
 * pengaman terakhir di level database.
 *
 * @returns {Promise<object[]>} batch yang baru mulai digiling
 */
export async function advanceQueue(mesinId = null) {
  const daftar = mesinId ? [mesinId] : MESIN_IDS;
  const hasil = [];
  for (const id of daftar) {
    const b = await majukanAntrean(id);
    if (b) hasil.push(b);
  }
  return hasil;
}

async function majukanAntrean(deviceId) {
  const mulai = await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [kunciAntrean(deviceId)]);

    const sibuk = await c.query(`SELECT 1 FROM batches WHERE status = 'milling' AND device_id = $1 LIMIT 1`, [deviceId]);
    if (sibuk.rows.length > 0) return null;

    const { rows } = await c.query(
      `SELECT batch_id FROM batches WHERE status = 'queued' AND device_id = $1
        ORDER BY queued_at, token_id LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [deviceId]
    );
    if (rows.length === 0) return null;

    const { rows: diubah } = await c.query(
      `UPDATE batches SET status = 'milling', milling_started_at = now(), device_id = $2, updated_at = now()
        WHERE batch_id = $1 RETURNING *`,
      [rows[0].batch_id, deviceId]
    );
    const b = diubah[0];
    await catatEvent(c, {
      batchId: b.batch_id,
      eventType: 'milling_started',
      payload: { deviceId, instruction: `Mulai giling batch ${labelBatch(b)}` },
    });
    return b;
  });

  if (mulai) {
    const tokenId = Number(mulai.token_id);
    // State retained dulu, baru perintah: perangkat yang tersambung ulang di
    // tengah jalan tetap tahu batch aktifnya walau perintah "start" terlewat.
    const sasaran = await terbitkanSasaran();
    if (sasaran?.batch_id === mulai.batch_id) {
      await publishCommand(alatUntuk(deviceId), 'start', { batchId: tokenId, batchUuid: mulai.batch_id });
    }
    logger.info({ tokenId, deviceId }, 'Batch mulai digiling');
  }

  return mulai;
}

// ─── "Giling Selesai" dari operator ────────────────────────────────────
export async function requestFinish(ref, user) {
  const b = await ambilBatch(ref);
  pastikanV2(b);
  pastikanStatus(b, 'milling');

  if (!b.finish_requested_at) {
    await withTransaction(async (c) => {
      await c.query(
        `UPDATE batches SET finish_requested_at = now(), updated_at = now()
          WHERE batch_id = $1 AND status = 'milling' AND finish_requested_at IS NULL`,
        [b.batch_id]
      );
      await catatEvent(c, { batchId: b.batch_id, eventType: 'milling_finish_requested', actorId: user.id });
    });
    // Minta perangkat mengirim hasil akhirnya sekarang.
    await publishCommand(alatUntuk(b.device_id), 'finalize', { batchId: Number(b.token_id), batchUuid: b.batch_id });
  }

  return tryFinalize(b.batch_id);
}

// ─── Input manual QA (mis. benda asing, butir diuji) ─────────
export async function inputQuality(ref, params, user) {
  const b = await ambilBatch(ref);
  pastikanV2(b);
  pastikanStatus(b, 'milling');

  // Butir beras yang diuji bukan metrik mutu (tidak ada di metric_definitions);
  // rentangnya sudah dijaga skema route.
  const { [SAMPLE_PARAM.key]: butirDiuji, ...paramMutu } = params;

  // Rentang wajar tetap dari metric_definitions: angka ketikan manual yang
  // mustahil (kadar air 140%) ditolak sama seperti dari sensor.
  let metrics = {};
  if (Object.keys(paramMutu).length > 0) {
    try {
      ({ metrics } = await validateMetrics(paramMutu));
    } catch (err) {
      // validateMetrics menamai field "metrics.<kunci>" (bentuk payload IoT).
      // Form manual memakai kunci polos, jadi pesan per kolom harus ikut
      // kunci itu -- kalau tidak, form tidak menampilkan apa pun.
      if (Array.isArray(err.details)) {
        err.details = err.details.map((d) => ({ ...d, field: String(d.field ?? '').replace(/^metrics\./, '') }));
      }
      throw err;
    }
  }

  const set = [];
  const nilai = [b.batch_id];
  const sumber = {};
  for (const [key, value] of Object.entries(metrics)) {
    if (!KOLOM_PARAM[key]) throw badRequest(`"${key}" bukan parameter mutu yang bisa diisi manual`);
    nilai.push(value);
    set.push(`${KOLOM_PARAM[key]} = $${nilai.length}`);
    sumber[key] = 'manual';
  }
  if (butirDiuji !== undefined) {
    nilai.push(butirDiuji);
    set.push(`${SAMPLE_PARAM.column} = $${nilai.length}`);
    sumber[SAMPLE_PARAM.key] = 'manual';
  }
  nilai.push(JSON.stringify(sumber));

  const dicatat = butirDiuji === undefined ? metrics : { ...metrics, [SAMPLE_PARAM.key]: butirDiuji };
  await withTransaction(async (c) => {
    await c.query(
      `UPDATE batches SET ${set.join(', ')}, quality_sources = quality_sources || $${nilai.length}::jsonb, updated_at = now()
        WHERE batch_id = $1`,
      nilai
    );
    await catatEvent(c, { batchId: b.batch_id, eventType: 'quality_input', actorId: user.id, payload: { params: dicatat } });
  });

  return tryFinalize(b.batch_id);
}

// ─── Pembatalan (mis. mesin rusak, salah daftar) ───────────────────────
export async function cancelBatch(ref, reason, user) {
  const b = await ambilBatch(ref);
  pastikanStatus(b, 'queued', 'milling');

  await withTransaction(async (c) => {
    const { rowCount } = await c.query(
      `UPDATE batches SET status = 'rejected', rejection_source = 'cancelled', rejection_reason = $2,
              milling_finished_at = CASE WHEN status = 'milling' THEN now() ELSE milling_finished_at END,
              updated_at = now()
        WHERE batch_id = $1 AND status IN ('queued','milling')`,
      [b.batch_id, reason]
    );
    if (rowCount === 0) throw conflict('Status batch berubah saat dibatalkan. Muat ulang lalu coba lagi.');
    await catatEvent(c, { batchId: b.batch_id, eventType: 'cancelled', actorId: user.id, payload: { reason, from: b.status } });
  });

  if (b.status === 'milling') {
    await publishCommand(alatUntuk(b.device_id), 'stop', { batchId: Number(b.token_id), batchUuid: b.batch_id, reason: 'cancelled' });
    await terbitkanSasaran();
    await advanceQueue(ambilMesin(b.device_id) ? b.device_id : null);
  }

  return ambilBatch(b.batch_id);
}

// ─── Hapus batch uji (Admin JejakPangan) ───────────────────────────────
// Hanya batch bertanda uji, yang memang tidak pernah ada di blockchain. Data
// ikutannya (sensor, foto, alert, riwayat) terhapus lewat ON DELETE CASCADE.
export async function hapusBatchUji(ref, user) {
  const b = await ambilBatch(ref);
  if (!b.is_test) throw conflict(`Batch ${labelBatch(b)} bukan batch uji, jadi tidak bisa dihapus.`);

  const { rows } = await query(
    `DELETE FROM batches WHERE batch_id = $1 AND is_test AND tx_hash IS NULL
      RETURNING status, device_id`,
    [b.batch_id]
  );
  if (rows.length === 0) throw conflict('Batch ini sudah dihapus atau sudah punya transaksi blockchain.');
  const tokenId = Number(b.token_id);
  logger.info({ tokenId, actorId: user.id }, 'Batch uji dihapus');

  // Mesin yang sedang menggilingnya dibebaskan, sama seperti pembatalan.
  if (rows[0].status === 'milling') {
    await publishCommand(alatUntuk(rows[0].device_id), 'stop', { batchId: tokenId, batchUuid: b.batch_id, reason: 'cancelled' });
    await terbitkanSasaran();
    await advanceQueue(ambilMesin(rows[0].device_id) ? rows[0].device_id : null);
  }
  return b;
}

// ─── Finalisasi ────────────────────────────────────────────────────────
/**
 * Mencoba menutup penggilingan sebuah batch. Tidak melakukan apa-apa kalau
 * belum waktunya, jadi aman dipanggil berulang (dari hasil IoT, input manual,
 * tombol operator, atau worker latar).
 *
 * @returns {Promise<{finalized: boolean, outcome?: string, reason?: string,
 *                    missing?: string[], grading?: object, commit?: Promise}>}
 */
export async function tryFinalize(batchUuid) {
  const keputusan = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `SELECT *,
              (finish_requested_at IS NOT NULL
               AND now() - finish_requested_at >= make_interval(secs => $2)) AS habis_waktu
         FROM batches WHERE batch_id = $1 FOR UPDATE`,
      [batchUuid, config.IOT_RESULT_TIMEOUT_SEC]
    );
    const b = rows[0];
    if (!b || b.status !== 'milling') return { finalized: false, reason: 'bukan_milling' };
    if (String(b.hash_version) !== CURRENT_HASH_VERSION) return { finalized: false, reason: 'batch_lama' };

    const params = readQualityParams(b);
    const grading = gradeBatch(params, jenisBatch(b));
    const adaIot = b.iot_result_at !== null;

    // Siap difinalisasi kalau hasil IoT lengkap, atau operator sudah menekan
    // "Giling Selesai" dan batas tunggu sudah lewat.
    const siap = (adaIot && grading.complete) || b.habis_waktu;
    if (!siap) {
      if (adaIot && !grading.complete) {
        const label = grading.missing.map((k) => QUALITY_PARAMS.find((p) => p.key === k).label).join(', ');
        await buatAlert(c, {
          batchId: b.batch_id,
          alertType: 'quality_incomplete',
          message: `Hasil IoT batch ${labelBatch(b)} belum lengkap (${label}). Isi manual oleh QA, atau tekan "Giling Selesai" untuk memproses tanpa parameter itu.`,
        });
      }
      return {
        finalized: false,
        reason: adaIot ? 'parameter_belum_lengkap' : 'menunggu_hasil_iot',
        missing: grading.missing,
      };
    }

    const beratAkhir = Number(b.iot_weight_kg ?? b.weight_kg);
    const umum = [b.batch_id, grading.qualityClass, grading.rulesetVersion, adaIot, beratAkhir];

    // Jumlah unit kemasan = berat akhir / ukuran kemasan, dibulatkan ke bawah
    // (sisa di bawah satu kemasan tidak dihitung sebagai unit). Kalau operator
    // sudah mengisi unitCount saat daftar, angka itu yang dipakai.
    const unitCount = b.unit_count ?? Math.max(1, Math.floor(beratAkhir / Number(b.package_size_kg)));

    const { rows: hasil } = await c.query(
      `UPDATE batches SET status = 'iot_complete',
              quality_class = $2, grading_ruleset_version = $3, iot_data_flag = $4, final_weight_kg = $5,
              unit_count = $6, milling_finished_at = now(), updated_at = now()
        WHERE batch_id = $1 RETURNING *`,
      [...umum, unitCount]
    );
    await catatEvent(c, {
      batchId: b.batch_id,
      eventType: 'graded',
      payload: {
        ...grading,
        qualityClassLabel: grading.qualityClass ? QUALITY_CLASS_LABEL[grading.qualityClass] : null,
        iotDataFlag: adaIot,
      },
    });
    await catatEvent(c, {
      batchId: b.batch_id,
      eventType: 'milling_finished',
      payload: { finalWeightKg: beratAkhir, unitCount, timedOut: Boolean(b.habis_waktu) },
    });
    if (!adaIot) {
      await buatAlert(c, {
        batchId: b.batch_id,
        alertType: 'iot_unavailable',
        message: `Batch ${labelBatch(b)} diproses tanpa hasil IoT (tidak ada data ${config.IOT_RESULT_TIMEOUT_SEC} detik setelah "Giling Selesai").`,
      });
    }
    return { finalized: true, outcome: 'passed', batch: hasil[0], grading };
  });

  if (!keputusan.finalized) return keputusan;

  const b = keputusan.batch;
  await publishCommand(alatUntuk(b.device_id), 'stop', { batchId: Number(b.token_id), batchUuid: b.batch_id, outcome: keputusan.outcome });
  await terbitkanSasaran();
  await advanceQueue(ambilMesin(b.device_id) ? b.device_id : null);

  let commit = null;
  if (keputusan.outcome === 'passed' && config.COMMIT_AUTO && !b.is_test) {
    // Tidak ditunggu: pencatatan on-chain bisa beberapa detik, dan pesan MQTT
    // berikutnya tidak boleh tertahan karenanya. Kegagalan dicoba ulang worker.
    commit = commitBatch(b.batch_id, { trigger: 'auto' }).catch((err) => {
      logger.warn({ tokenId: b.token_id, err: err.message }, 'Commit otomatis gagal, akan dicoba ulang worker');
      return null;
    });
  }

  return { ...keputusan, commit };
}

// ─── Pekerjaan latar ───────────────────────────────────────────────────
/** AC-13: batch yang "Giling Selesai"-nya sudah lewat batas tunggu. */
export async function finalizeTimedOut() {
  const { rows } = await query(
    `SELECT batch_id FROM batches
      WHERE status = 'milling' AND hash_version = $2
        AND finish_requested_at IS NOT NULL
        AND now() - finish_requested_at >= make_interval(secs => $1)`,
    [config.IOT_RESULT_TIMEOUT_SEC, CURRENT_HASH_VERSION]
  );
  const hasil = [];
  for (const r of rows) hasil.push(await tryFinalize(r.batch_id));
  return hasil;
}

/** PRD F-08: tidak ada reading masuk > 5 menit saat batch aktif. */
export async function alertSilentSensors() {
  const { rows } = await query(
    `SELECT b.batch_id, b.token_id, b.nomor_operator, b.device_id,
            COALESCE(max(r.received_at), b.milling_started_at) AS terakhir
       FROM batches b
       LEFT JOIN iot_readings r ON r.batch_id = b.batch_id
      WHERE b.status = 'milling' AND b.hash_version = $2
      GROUP BY b.batch_id
     HAVING COALESCE(max(r.received_at), b.milling_started_at) < now() - make_interval(secs => $1)`,
    [config.IOT_SILENCE_ALERT_SEC, CURRENT_HASH_VERSION]
  );
  for (const r of rows) {
    await buatAlert(null, {
      batchId: r.batch_id,
      alertType: 'sensor_silent',
      message: `Tidak ada data sensor untuk batch ${labelBatch(r)} (perangkat ${r.device_id ?? '-'}) lebih dari ${Math.round(
        config.IOT_SILENCE_ALERT_SEC / 60
      )} menit. Periksa gateway IoT.`,
    });
  }
  return rows.length;
}

/** Keadaan satu mesin: batch yang sedang digiling dan antreannya. */
async function snapshotMesin(mesin) {
  const [aktif, antre] = await Promise.all([
    query(
      `SELECT b.*,
              (SELECT count(*)::int FROM iot_readings r WHERE r.batch_id = b.batch_id) AS jumlah_reading,
              (SELECT max(r.received_at) FROM iot_readings r WHERE r.batch_id = b.batch_id) AS reading_terakhir
         FROM batches b WHERE b.status = 'milling' AND b.device_id = $1 LIMIT 1`,
      [mesin.id]
    ),
    query(`SELECT * FROM batches WHERE status = 'queued' AND device_id = $1 ORDER BY queued_at, token_id`, [mesin.id]),
  ]);
  const a = aktif.rows[0];
  return {
    machineId: mesin.id,
    machineLabel: mesin.label,
    millingType: mesin.millingType,
    active: a
      ? {
          row: a,
          readingsCount: a.jumlah_reading,
          lastReadingAt: a.reading_terakhir,
          instruction: a.finish_requested_at
            ? 'Menunggu hasil akhir IoT'
            : `Giling batch ${labelBatch(a)} di ${mesin.label.toLowerCase()}. Tekan "Giling Selesai" setelah mesin berhenti.`,
        }
      : null,
    queued: antre.rows,
  };
}

/** Keadaan kedua mesin, antreannya, dan batch yang diukur RiceGrader untuk layar Admin Pabrik. */
export async function queueSnapshot() {
  const deviceId = config.MILL_DEVICE_ID;
  const [mesin, perangkat, alat] = await Promise.all([
    Promise.all(MESIN.map(snapshotMesin)),
    query(`SELECT * FROM iot_devices WHERE device_id = $1`, [deviceId]),
    sasaranAlat(),
  ]);

  const d = perangkat.rows[0];
  const detikSejak = (t) => (t ? Math.round((Date.now() - new Date(t).getTime()) / 1000) : null);

  return {
    deviceId,
    device: d
      ? { online: d.online, lastSeenAt: d.last_seen_at, secondsSinceLastSeen: detikSejak(d.last_seen_at) }
      : { online: false, lastSeenAt: null, secondsSinceLastSeen: null },
    alat,
    machines: mesin,
  };
}
