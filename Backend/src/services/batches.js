import { query, withTransaction } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { computeHash, verifyHash, CURRENT_HASH_VERSION } from './hash/index.js';
import { aggregateForBatch } from './metrics.js';
import { gradeBatch, CURRENT_RULESET } from './grading.js';
import { chain } from './chain/index.js';

// Alur status batch. Transisi yang tidak terdaftar di sini ditolak, supaya
// tidak ada jalan pintas -- misalnya commit ke blockchain sebelum penggilingan
// selesai, atau menghidupkan kembali batch yang sudah ditolak distributor.
const TRANSISI = {
  pending: ['milling', 'hashed'],
  milling: ['hashed'],
  hashed: ['on_chain'],
  on_chain: ['in_transit', 'rejected'],
  in_transit: ['delivered', 'rejected'],
  delivered: [],
  rejected: [],
};

const LABEL_STATUS = {
  pending: 'Menunggu penggilingan',
  milling: 'Sedang digiling',
  hashed: 'Siap dikunci ke blockchain',
  on_chain: 'Terkunci di blockchain',
  in_transit: 'Diterima distributor',
  delivered: 'Sampai ke pengecer',
  rejected: 'Ditolak distributor',
};

function pastikanTransisi(dari, ke) {
  if (!TRANSISI[dari]?.includes(ke)) {
    throw conflict(
      `Batch berstatus "${LABEL_STATUS[dari] ?? dari}" tidak bisa dipindahkan ke "${LABEL_STATUS[ke] ?? ke}"`,
      { from: dari, to: ke, allowed: TRANSISI[dari] ?? [] }
    );
  }
}

async function catatEvent(client, { batchId, eventType, actorId = null, payload = null, dataHash = null, txHash = null }) {
  await client.query(
    `INSERT INTO batch_events (batch_id, event_type, actor_id, payload, data_hash, tx_hash)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [batchId, eventType, actorId, payload ? JSON.stringify(payload) : null, dataHash, txHash]
  );
}

export async function ambilBatch(batchId) {
  const { rows } = await query(`SELECT * FROM batches WHERE batch_id = $1`, [batchId]);
  if (rows.length === 0) throw notFound(`Batch ${batchId} tidak ditemukan`);
  return rows[0];
}

// Petani hanya boleh menyentuh batch miliknya sendiri. Inilah gunanya kolom
// farmer_id yang tidak ada di skema PRD -- tanpa FK ke users, pengecekan ini
// tidak mungkin dilakukan dengan aman.
function pastikanPemilik(batch, user) {
  if (user.role === 'admin') return;
  if (user.role === 'farmer' && batch.farmer_id === user.id) return;
  throw forbidden('Batch ini bukan milik akun Anda');
}

// ─── F-01: buat batch ──────────────────────────────────────────────────
export async function buatBatch(data, user) {
  const { rows } = await query(
    `INSERT INTO batches (farmer_id, farmer_name, rice_variety, harvest_date, weight_kg,
                          location_lat, location_lng, notes, mill_name, partner_batch_no,
                          hash_version, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')
     RETURNING *`,
    [
      user.id,
      data.farmerName,
      data.riceVariety,
      data.harvestDate,
      data.weightKg,
      data.locationLat ?? null,
      data.locationLng ?? null,
      data.notes ?? null,
      data.millName ?? null,
      data.partnerBatchNo ?? null,
      CURRENT_HASH_VERSION,
    ]
  );

  const batch = rows[0];
  await withTransaction((c) => catatEvent(c, { batchId: batch.batch_id, eventType: 'created', actorId: user.id }));
  return batch;
}

// ─── Daftar batch ──────────────────────────────────────────────────────
export async function daftarBatch({ status, riceVariety, dariTanggal, sampaiTanggal, farmerId }, { limit, offset }) {
  const syarat = [];
  const nilai = [];

  const tambah = (sql, v) => {
    nilai.push(v);
    syarat.push(sql.replace('?', `$${nilai.length}`));
  };

  if (status) tambah('b.status = ?', status);
  if (riceVariety) tambah('b.rice_variety = ?', riceVariety);
  if (dariTanggal) tambah('b.harvest_date >= ?', dariTanggal);
  if (sampaiTanggal) tambah('b.harvest_date <= ?', sampaiTanggal);
  if (farmerId) tambah('b.farmer_id = ?', farmerId);

  const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT b.*, count(*) OVER() AS total_baris
       FROM batches b
       ${where}
      ORDER BY b.created_at DESC
      LIMIT $${nilai.length + 1} OFFSET $${nilai.length + 2}`,
    [...nilai, limit, offset]
  );

  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;
  return { rows: rows.map(({ total_baris, ...r }) => r), total };
}

// ─── no.09: penanda mulai dan selesai giling ───────────────────────────
// Dua sentuhan manusia, sisanya otomatis. Tanpa penanda eksplisit, dua batch
// yang digiling berurutan akan tercampur readings-nya -- dan itu baru
// ketahuan setelah hash-nya terlanjur dikunci.
export async function mulaiGiling(batchId, user) {
  const batch = await ambilBatch(batchId);
  pastikanPemilik(batch, user);
  pastikanTransisi(batch.status, 'milling');

  const lain = await query(
    `SELECT batch_id FROM batches WHERE status = 'milling' AND batch_id <> $1 LIMIT 1`,
    [batchId]
  );
  if (lain.rows.length > 0) {
    throw conflict(
      'Masih ada batch lain yang sedang digiling. Selesaikan dulu sebelum memulai batch baru.',
      { batchAktif: lain.rows[0].batch_id }
    );
  }

  return withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE batches SET status='milling', milling_started_at=now(), updated_at=now()
        WHERE batch_id=$1 RETURNING *`,
      [batchId]
    );
    await catatEvent(c, { batchId, eventType: 'milling_started', actorId: user.id });
    return rows[0];
  });
}

// ─── Selesai giling: agregasi IoT, nilai mutu, hitung hash ─────────────
export async function selesaiGiling(batchId, user) {
  const batch = await ambilBatch(batchId);
  pastikanPemilik(batch, user);
  pastikanTransisi(batch.status, 'hashed');

  if (!batch.ipfs_cid) {
    throw badRequest('Batch belum punya foto kemasan. Unggah minimal satu foto sebelum menyelesaikan penggilingan.');
  }

  const agregat = await aggregateForBatch(batchId);
  const penilaian = gradeBatch(agregat.forHash, CURRENT_RULESET);

  // AC-13: tanpa data IoT, batch tetap boleh dikunci -- hanya ditandai
  // iot_data_flag=false dan mutunya UNGRADED. Sistem tidak berhenti karena
  // sensor mati, tapi juga tidak mengarang angka.
  const adaIot = agregat.hasData;

  const calon = {
    ...batch,
    grade: penilaian.grade,
    grading_ruleset_version: penilaian.rulesetVersion,
  };

  const { hash } = computeHash(calon, agregat.forHash, {
    metricDecimals: agregat.decimals,
    hashVersion: batch.hash_version,
  });

  return withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE batches
          SET status='hashed', milling_finished_at=now(), data_hash=$2,
              grade=$3, grading_ruleset_version=$4, iot_data_flag=$5, updated_at=now()
        WHERE batch_id=$1 RETURNING *`,
      [batchId, hash, penilaian.grade, penilaian.rulesetVersion, adaIot]
    );

    await catatEvent(c, {
      batchId,
      eventType: 'milling_finished',
      actorId: user.id,
      payload: { metrics: agregat.perMetric, totalSamples: agregat.totalSamples },
    });
    await catatEvent(c, {
      batchId,
      eventType: 'hashed',
      actorId: user.id,
      payload: { grade: penilaian.grade, reasons: penilaian.reasons, iotDataFlag: adaIot },
      dataHash: hash,
    });

    return { batch: rows[0], grading: penilaian, metrics: agregat.perMetric };
  });
}

// ─── F-03: kunci hash ke blockchain ────────────────────────────────────
export async function commitBatch(batchId, user) {
  const batch = await ambilBatch(batchId);
  pastikanPemilik(batch, user);
  pastikanTransisi(batch.status, 'on_chain');

  if (!batch.data_hash) throw badRequest('Batch belum punya hash. Selesaikan penggilingan lebih dulu.');
  if (!batch.ipfs_cid) throw badRequest('Batch belum punya CID foto. Tidak bisa dikunci ke blockchain.');

  const hasil = await chain.recordBatch({
    batchId,
    dataHash: batch.data_hash,
    ipfsCid: batch.ipfs_cid,
    timestamp: new Date(),
  });

  return withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE batches SET status='on_chain', tx_hash=$2, updated_at=now()
        WHERE batch_id=$1 RETURNING *`,
      [batchId, hasil.txHash]
    );
    await catatEvent(c, {
      batchId,
      eventType: 'committed',
      actorId: user.id,
      payload: { network: hasil.network, simulated: hasil.simulated === true },
      dataHash: batch.data_hash,
      txHash: hasil.txHash,
    });
    return { batch: rows[0], chain: hasil };
  });
}

// ─── F-06 & F-10: distributor menerima atau menolak ────────────────────
export async function terimaBatch(batchId, data, user) {
  const batch = await ambilBatch(batchId);
  pastikanTransisi(batch.status, 'in_transit');

  const hasil = await chain.addHandoff({
    batchId,
    actorRef: user.id,
    conditionHash: data.condition,
    timestamp: new Date(),
  });

  return withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE batches SET status='in_transit', updated_at=now() WHERE batch_id=$1 RETURNING *`,
      [batchId]
    );
    await catatEvent(c, {
      batchId,
      eventType: 'handoff',
      actorId: user.id,
      payload: { condition: data.condition, notes: data.notes ?? null, photoCid: data.photoCid ?? null },
      txHash: hasil.txHash,
    });
    return { batch: rows[0], chain: hasil };
  });
}

export async function tolakBatch(batchId, data, user) {
  const batch = await ambilBatch(batchId);
  pastikanTransisi(batch.status, 'rejected');

  const hasil = await chain.addHandoff({
    batchId,
    actorRef: user.id,
    conditionHash: `rejected:${data.reason}`,
    timestamp: new Date(),
  });

  return withTransaction(async (c) => {
    const { rows } = await c.query(
      `UPDATE batches SET status='rejected', updated_at=now() WHERE batch_id=$1 RETURNING *`,
      [batchId]
    );
    await catatEvent(c, {
      batchId,
      eventType: 'rejected',
      actorId: user.id,
      payload: { reason: data.reason, notes: data.notes ?? null, photoCid: data.photoCid ?? null },
      txHash: hasil.txHash,
    });
    return { batch: rows[0], chain: hasil };
  });
}

export async function riwayatBatch(batchId) {
  const { rows } = await query(
    `SELECT e.event_type, e.payload, e.data_hash, e.tx_hash, e.created_at, u.name AS actor_name, u.role AS actor_role
       FROM batch_events e
       LEFT JOIN users u ON u.id = e.actor_id
      WHERE e.batch_id = $1
      ORDER BY e.created_at ASC`,
    [batchId]
  );
  return rows;
}

export { LABEL_STATUS, TRANSISI, pastikanPemilik };
