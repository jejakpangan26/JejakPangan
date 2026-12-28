import { config } from '../config.js';
import { query } from '../db/pool.js';
import { forbidden, notFound } from '../lib/errors.js';
import { chain } from './chain/index.js';
import { ipfs } from './ipfs/index.js';
import { bentukJenis } from './mesin.js';
import { QUALITY_CLASS_LABEL, readQualityParams, readTestedGrainCount, SAMPLE_PARAM } from './quality.js';

// Akses data dan bentuk response batch. Logika alur (antrean, finalisasi,
// commit, serah terima) ada di milling.js, commit.js, dan handoff.js.

export const LABEL_STATUS = {
  draft: 'Draf (data sebelum PRD v1.2)',
  queued: 'Menunggu antrean giling',
  milling: 'Sedang digiling',
  iot_complete: 'Selesai diuji, menunggu pencatatan blockchain',
  on_chain_minted: 'Tercatat di blockchain',
  distributed: 'Diterima distributor',
  rejected: 'Ditolak',
  burned: 'Di-burn (dibatalkan permanen)',
};

// Batch uji berhenti di "selesai diuji": tidak ada pencatatan yang ditunggu.
export function labelStatus(b) {
  if (b.is_test && b.status === 'iot_complete') return 'Selesai diuji';
  return LABEL_STATUS[b.status] ?? b.status;
}

export const LABEL_PENOLAKAN = {
  quality: 'Tidak memenuhi standar mutu SNI 6128:2020',
  distributor: 'Ditolak distributor',
  cancelled: 'Dibatalkan',
};

export const STATUS_TERCATAT = ['on_chain_minted', 'distributed'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num = (v) => (v === null || v === undefined ? null : Number(v));

/**
 * Referensi batch dari URL: tokenId (angka di QR) atau UUID internal.
 * Distributor memindai QR yang berisi tokenId, dashboard memakai UUID --
 * keduanya diterima di endpoint yang sama.
 */
export function kondisiRef(ref) {
  const s = String(ref ?? '').trim();
  if (/^[1-9]\d{0,17}$/.test(s)) return { sql: 'token_id = $1', value: s };
  if (UUID_RE.test(s)) return { sql: 'batch_id = $1', value: s.toLowerCase() };
  // Bentuk lain tidak pernah valid. Dijawab 404, bukan diteruskan ke Postgres
  // yang akan membalas "invalid input syntax for type uuid" sebagai error 500.
  return null;
}

// Kode acak di QR kemasan (batches.kode_verifikasi, migrasi 012).
const KODE_RE = /^[0-9a-f]{16}$/;

export async function ambilBatchDariKode(kode) {
  const s = String(kode ?? '').trim().toLowerCase();
  const { rows } = KODE_RE.test(s) ? await query('SELECT batch_id FROM batches WHERE kode_verifikasi = $1', [s]) : { rows: [] };
  if (rows.length === 0) throw notFound('Kode QR ini tidak terdaftar di sistem JejakPangan');
  return ambilBatch(rows[0].batch_id);
}

// Nomor batch yang tampil ke Admin Pabrik: nomor urut per operator (mulai 1).
// token_id tetap nomor global untuk QR, blockchain, dan hash; batch lama tanpa
// nomor_operator memakai token_id.
export const labelBatch = (b) => `#${b.nomor_operator ?? b.token_id}`;

export async function ambilBatch(ref, client = null) {
  const k = kondisiRef(ref);
  if (!k) throw notFound(`Batch ${ref} tidak ditemukan`);
  const q = client ? client.query.bind(client) : query;
  const { rows } = await q(
    `SELECT b.*, u.name AS operator_nama, u.mill_name AS operator_pabrik
       FROM batches b LEFT JOIN users u ON u.id = b.registered_by
      WHERE b.${k.sql}`,
    [k.value]
  );
  if (rows.length === 0) throw notFound(`Batch ${ref} tidak ditemukan`);
  return rows[0];
}

export async function ambilFarmerUntuk(batch) {
  if (!batch.farmer_id) return null;
  const { rows } = await query('SELECT * FROM farmers WHERE farmer_id = $1', [batch.farmer_id]);
  return rows[0] ?? null;
}

export async function ambilFoto(batchUuid) {
  const { rows } = await query(
    `SELECT ipfs_cid, position, mime_type, size_bytes, created_at
       FROM batch_photos WHERE batch_id = $1 ORDER BY position`,
    [batchUuid]
  );
  return rows;
}

export async function catatEvent(client, { batchId, eventType, actorId = null, payload = null, dataHash = null, txHash = null }) {
  await client.query(
    `INSERT INTO batch_events (batch_id, event_type, actor_id, payload, data_hash, tx_hash)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [batchId, eventType, actorId, payload ? JSON.stringify(payload) : null, dataHash, txHash]
  );
}

// Alert yang sama untuk batch yang sama tidak ditumpuk selama belum ditangani.
export async function buatAlert(client, { batchId = null, alertType, metricKey = null, actual = null, threshold = null, message }) {
  const q = client ? client.query.bind(client) : query;
  await q(
    `INSERT INTO alerts (batch_id, alert_type, metric_key, actual_value, threshold_value, message)
     SELECT $1::uuid, $2::varchar, $3::varchar, $4::numeric, $5::numeric, $6::text
      WHERE NOT EXISTS (
        SELECT 1 FROM alerts
         WHERE batch_id IS NOT DISTINCT FROM $1::uuid AND alert_type = $2::varchar
           AND metric_key IS NOT DISTINCT FROM $3::varchar AND acknowledged_at IS NULL)`,
    [batchId, alertType, metricKey, actual, threshold, message]
  );
}

export async function posisiAntrean(batch) {
  if (batch.status !== 'queued') return null;
  // Dibandingkan sepenuhnya di SQL. Kalau queued_at dikirim balik dari JS,
  // Date hanya membawa milidetik sementara Postgres menyimpan mikrodetik --
  // batch jadi "lebih baru dari dirinya sendiri" dan posisinya 0.
  const { rows } = await query(
    `SELECT count(*)::int AS n
       FROM batches q JOIN batches saya ON saya.batch_id = $1
      WHERE q.status = 'queued'
        AND q.device_id IS NOT DISTINCT FROM saya.device_id
        AND (q.queued_at, q.token_id) <= (saya.queued_at, saya.token_id)`,
    [batch.batch_id]
  );
  return rows[0].n;
}

/** Siapa boleh melihat detail batch ini. */
// Admin Pabrik hanya melihat batch yang ia daftarkan sendiri (keputusan Hans,
// 22 Desember 2026). Batch operator lain dijawab "tidak ditemukan", bukan
// "ditolak", supaya keberadaannya tidak bocor.
export function pastikanBolehLihat(batch, user) {
  if (user.role === 'admin') return;
  if (user.role === 'mill_operator') {
    if (batch.registered_by === user.id) return;
    throw notFound('Batch tidak ditemukan');
  }
  if (user.role === 'distributor' && (STATUS_TERCATAT.includes(batch.status) || batch.rejection_source === 'distributor')) {
    return;
  }
  throw forbidden('Batch ini belum bisa dilihat oleh akun Anda');
}

export function aksiTersedia(b, role) {
  const aksi = [];
  const operator = role === 'mill_operator' || role === 'admin';
  const v2 = String(b.hash_version) === '2';

  if (operator && v2) {
    if (['queued', 'milling', 'iot_complete'].includes(b.status)) aksi.push('uploadPhotos');
    if (b.status === 'queued') aksi.push('cancel');
    if (b.status === 'milling') aksi.push('finishMilling', 'inputQuality', 'cancel');
    if (b.status === 'iot_complete' && !b.is_test) aksi.push('commit');
  }
  if (operator && STATUS_TERCATAT.includes(b.status)) aksi.push('printQr');
  // Burn (services/burn.js): hanya Admin Sistem, dan hanya selama token masih
  // dipegang wallet recorder, yaitu sebelum diterima distributor.
  if (role === 'admin' && b.status === 'on_chain_minted') aksi.push('burn');
  if (role === 'admin' && b.is_test && !b.tx_hash) aksi.push('deleteTest');
  if (role === 'distributor' && b.status === 'on_chain_minted') aksi.push('accept', 'reject');
  return aksi;
}

/**
 * Isi QR kemasan: kode acak, bukan nomor batch, supaya data batch lain tidak
 * bisa dibuka dengan menebak angka. Hanya diberikan ke pengguna yang login;
 * jangan pernah menulisnya ke metadata IPFS atau blockchain (keduanya publik).
 */
export function verifyUrl(kode) {
  return `${config.publicVerifyBaseUrl}/v/${kode}`;
}

/** Halaman status per nomor batch: publik, tanpa data produk dan asal. */
export function statusUrl(tokenId) {
  return `${config.publicVerifyBaseUrl}/verify/${tokenId}`;
}

export function bentukBatch(b, { role = null, farmer = null, photos = null, queuePosition = null, baseUrl = '' } = {}) {
  const tokenId = Number(b.token_id);
  const jenis = bentukJenis(b);
  const tercatat = STATUS_TERCATAT.includes(b.status) || (b.status === 'rejected' && b.rejection_source === 'distributor');
  const lihatNama = role === 'admin' || role === 'mill_operator' || farmer?.consent_recorded;

  return {
    batchId: b.batch_id,
    tokenId,
    // Nomor tampilan per Admin Pabrik; null untuk batch lama.
    nomorOperator: b.nomor_operator ?? null,
    // Siapa yang mendaftarkan; hanya untuk Admin JejakPangan.
    operator:
      role === 'admin' && b.registered_by
        ? { id: b.registered_by, name: b.operator_nama ?? null, millName: b.operator_pabrik ?? null }
        : undefined,
    farmerId: b.farmer_id,
    farmer: farmer
      ? {
          farmerId: farmer.farmer_id,
          // Nama petani hanya untuk operator/admin, atau kalau yang
          // bersangkutan sudah memberi consent (NFR PRD §7.2).
          farmerName: lihatNama ? farmer.farmer_name : null,
          villageName: farmer.village_name,
          regionCode: farmer.region_code,
        }
      : null,

    riceVariety: b.rice_variety,
    harvestDate: b.harvest_date,
    weightKg: num(b.weight_kg),
    packageSizeKg: num(b.package_size_kg),
    unitCount: b.unit_count,
    iotWeightKg: num(b.iot_weight_kg),
    finalWeightKg: num(b.final_weight_kg),
    locationLat: num(b.location_lat),
    locationLng: num(b.location_lng),
    notes: b.notes,
    millName: b.mill_name,
    partnerBatchNo: b.partner_batch_no,

    status: b.status,
    statusLabel: labelStatus(b),
    // Hanya untuk pengujian: tidak dicatat ke blockchain, tidak masuk laporan.
    isTest: b.is_test === true,
    queuePosition,
    deviceId: b.device_id,
    // Jenis beras mengikuti mesin yang dipilih Admin Pabrik (services/mesin.js).
    millingType: jenis.millingType,
    millingTypeLabel: jenis.millingTypeLabel,
    machine: jenis.machine,

    quality: {
      params: { ...readQualityParams(b), [SAMPLE_PARAM.key]: readTestedGrainCount(b) },
      sources: b.quality_sources ?? {},
      qualityClass: b.quality_class,
      qualityClassLabel: b.quality_class ? QUALITY_CLASS_LABEL[b.quality_class] : null,
      // false = beras tanpa pemutihan: memang tidak diberi kelas SNI.
      gradedBySni: jenis.graded,
      rulesetVersion: b.grading_ruleset_version,
      iotDataFlag: b.iot_data_flag,
    },

    rejection:
      b.status === 'rejected'
        ? { source: b.rejection_source, sourceLabel: LABEL_PENOLAKAN[b.rejection_source] ?? null, reason: b.rejection_reason }
        : null,

    burn:
      b.status === 'burned'
        ? {
            burnedAt: b.burned_at,
            reason: b.burn_reason,
            txHash: b.burn_tx_hash,
            explorerUrl: chain.explorerTxUrl(b.burn_tx_hash),
          }
        : null,

    chain: {
      hashVersion: b.hash_version,
      dataHash: b.data_hash ? b.data_hash.trim() : null,
      metadataCid: b.metadata_cid,
      metadataUrl: b.metadata_cid ? ipfs.gatewayUrl(b.metadata_cid, baseUrl) : null,
      txHash: b.tx_hash,
      explorerUrl: chain.explorerTxUrl(b.tx_hash),
      tokenUrl: tercatat ? chain.explorerTokenUrl(tokenId) : null,
      network: chain.describe().network,
      simulated: chain.mode === 'simulated',
      commitAttempts: b.commit_attempts,
      lastCommitError: b.last_commit_error,
    },

    qr: tercatat
      ? {
          code: b.kode_verifikasi,
          verifyUrl: verifyUrl(b.kode_verifikasi),
          pngUrl: `${baseUrl}/api/v1/qr/${b.kode_verifikasi}?format=png`,
          svgUrl: `${baseUrl}/api/v1/qr/${b.kode_verifikasi}?format=svg`,
        }
      : null,

    photos: photos
      ? photos.map((p) => ({
          cid: p.ipfs_cid,
          url: ipfs.gatewayUrl(p.ipfs_cid, baseUrl),
          position: p.position,
          mimeType: p.mime_type,
          sizeBytes: p.size_bytes,
        }))
      : undefined,

    timestamps: {
      createdAt: b.created_at,
      queuedAt: b.queued_at,
      millingStartedAt: b.milling_started_at,
      finishRequestedAt: b.finish_requested_at,
      iotResultAt: b.iot_result_at,
      millingFinishedAt: b.milling_finished_at,
      mintedAt: b.minted_at,
      distributedAt: b.distributed_at,
      burnedAt: b.burned_at ?? null,
      updatedAt: b.updated_at,
    },

    availableActions: aksiTersedia(b, role),

    // Batch hash v1 (sebelum PRD v1.2) masih membawa nama petani dan grade lama.
    legacy: String(b.hash_version) === '1' ? { farmerName: b.farmer_name, grade: b.grade } : undefined,
  };
}

export async function daftarBatch({ status, riceVariety, millingType, farmerId, dariTanggal, sampaiTanggal, q, isTest }, { limit, offset }, user) {
  const syarat = [];
  const nilai = [];
  const tambah = (sql, v) => {
    nilai.push(v);
    syarat.push(sql.replaceAll('?', `$${nilai.length}`));
  };

  if (status) tambah('b.status = ?', status);
  // Batch yang di-burn (mis. batch uji gladi) disembunyikan dari daftar biasa.
  // Admin tetap bisa melihatnya lewat filter status "burned".
  else syarat.push(`b.status <> 'burned'`);
  if (isTest) tambah('b.is_test = ?', isTest === 'true');
  if (riceVariety) tambah('b.rice_variety = ?', riceVariety);
  if (millingType) tambah('b.milling_type = ?', millingType);
  if (farmerId) tambah('b.farmer_id = ?', farmerId);
  if (dariTanggal) tambah('b.harvest_date >= ?', dariTanggal);
  if (sampaiTanggal) tambah('b.harvest_date <= ?', sampaiTanggal);
  // Admin Pabrik mencari dengan nomor yang ia lihat (nomor per operator).
  const kolomNomor = user.role === 'mill_operator' ? 'b.nomor_operator' : 'b.token_id';
  if (q) tambah(`(${kolomNomor}::text = ? OR lower(coalesce(f.farmer_name, b.farmer_name, '')) LIKE '%' || lower(?) || '%')`, q);

  // Admin Pabrik hanya melihat batch miliknya.
  if (user.role === 'mill_operator') tambah('b.registered_by = ?', user.id);

  // Distributor hanya melihat batch yang sudah tercatat dan siap diterima,
  // plus yang pernah ia tolak. Pembatasan dipaksakan di server.
  if (user.role === 'distributor') {
    syarat.push(`(b.status IN ('on_chain_minted','distributed') OR b.rejection_source = 'distributor')`);
  }

  const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT b.*, f.farmer_name AS f_farmer_name, f.village_name AS f_village_name,
            f.region_code AS f_region_code, f.consent_recorded AS f_consent,
            u.name AS operator_nama, u.mill_name AS operator_pabrik,
            count(*) OVER() AS total_baris
       FROM batches b
       LEFT JOIN farmers f ON f.farmer_id = b.farmer_id
       LEFT JOIN users u ON u.id = b.registered_by
       ${where}
      ORDER BY b.created_at DESC
      LIMIT $${nilai.length + 1} OFFSET $${nilai.length + 2}`,
    [...nilai, limit, offset]
  );

  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;
  return {
    total,
    items: rows.map((r) => {
      const farmer = r.farmer_id
        ? {
            farmer_id: r.farmer_id,
            farmer_name: r.f_farmer_name,
            village_name: r.f_village_name,
            region_code: r.f_region_code,
            consent_recorded: r.f_consent,
          }
        : null;
      return { row: r, farmer };
    }),
  };
}

export async function riwayatBatch(batchUuid) {
  const { rows } = await query(
    `SELECT e.event_type, e.payload, e.data_hash, e.tx_hash, e.created_at, u.name AS actor_name, u.role AS actor_role
       FROM batch_events e
       LEFT JOIN users u ON u.id = e.actor_id
      WHERE e.batch_id = $1
      ORDER BY e.created_at ASC, e.id ASC`,
    [batchUuid]
  );
  return rows.map((e) => ({
    eventType: e.event_type,
    payload: e.payload,
    dataHash: e.data_hash ? e.data_hash.trim() : null,
    txHash: e.tx_hash,
    explorerUrl: chain.explorerTxUrl(e.tx_hash),
    actorName: e.actor_name,
    actorRole: e.actor_role,
    createdAt: e.created_at,
  }));
}
