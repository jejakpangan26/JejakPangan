import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Wallet } from 'ethers';
import request from 'supertest';
import { query } from '../../src/db/pool.js';
import { config } from '../../src/config.js';
import { canonicalize } from '../../src/services/hash/canonical.js';

// Perlengkapan test integrasi. Test ini menulis ke database sungguhan
// (TEST_DATABASE_URL), jadi setiap data yang dibuat dicatat lalu dihapus di
// afterAll -- termasuk kalau test di tengahnya gagal.

export const PIN = '246810';
export const IOT = { 'X-IoT-Key': 'test-iot-key' };
export const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Database bisa dihubungi DAN migrasi v1.2 sudah dijalankan. */
export async function dbSiap() {
  try {
    await query('SELECT 1 FROM farmers LIMIT 1');
    return true;
  } catch {
    return false;
  }
}

const hpAcak = () => `0899${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

/**
 * Membersihkan sisa run sebelumnya yang gagal di tengah: hanya batch milik
 * akun uji ("TEST ...") di antrean mesin, dan posisi alat uji.
 */
export async function bersihkanSisaMesinUji() {
  await query(
    `UPDATE batches SET status = 'rejected', rejection_source = 'cancelled', rejection_reason = 'sisa test'
      WHERE status IN ('queued','milling')
        AND (device_id = $1
             OR registered_by IN (SELECT id FROM users WHERE name LIKE 'TEST %'))`,
    [config.MILL_DEVICE_ID]
  );
  await query(`DELETE FROM posisi_alat WHERE device_id = $1`, [config.MILL_DEVICE_ID]);
}

/** Kode acak di QR kemasan sebuah batch. */
export async function kodeQr(tokenId) {
  const { rows } = await query('SELECT kode_verifikasi FROM batches WHERE token_id = $1', [tokenId]);
  return rows[0].kode_verifikasi;
}

/** Mesin di respons GET /milling/queue. */
export const mesinDi = (res, machineId = 'mesin-pemutihan') => res.body.data.machines.find((m) => m.machineId === machineId);

export async function siapkanAkun(app) {
  const pinHash = await bcrypt.hash(PIN, 4);
  const operatorWallet = Wallet.createRandom();
  const phones = { admin: hpAcak(), distributor: hpAcak() };

  const buat = async (name, role, phone, wallet) => {
    const { rows } = await query(
      `INSERT INTO users (name, role, phone, pin_hash, wallet_address) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [name, role, phone, phone ? pinHash : null, wallet]
    );
    return rows[0].id;
  };

  const ids = {
    admin: await buat('TEST Admin Sistem', 'admin', phones.admin, null),
    distributor: await buat('TEST CV Distributor', 'distributor', phones.distributor, null),
    operator: await buat('TEST Admin Pabrik', 'mill_operator', null, operatorWallet.address.toLowerCase()),
  };

  // Admin JejakPangan punya pintu masuk sendiri (/auth/admin/login).
  const loginPin = async (phone, jalur = '/api/v1/auth/login') => {
    const res = await request(app).post(jalur).send({ phone, pin: PIN });
    if (res.status !== 200) throw new Error(`Login PIN gagal: ${JSON.stringify(res.body)}`);
    return res.body.data.token;
  };

  // Admin Pabrik login dengan wallet, persis seperti Frontend: minta tantangan,
  // tandatangani pesannya, kirim tanda tangannya.
  const ch = await request(app).post('/api/v1/auth/wallet/challenge').send({ address: operatorWallet.address });
  const signature = await operatorWallet.signMessage(ch.body.data.message);
  const vr = await request(app).post('/api/v1/auth/wallet/verify').send({ nonce: ch.body.data.nonce, signature });
  if (vr.status !== 200) throw new Error(`Login wallet gagal: ${JSON.stringify(vr.body)}`);

  return {
    ids,
    phones,
    operatorWallet,
    walletLogin: { nonce: ch.body.data.nonce, signature },
    tokens: {
      admin: await loginPin(phones.admin, '/api/v1/auth/admin/login'),
      distributor: await loginPin(phones.distributor),
      operator: vr.body.data.token,
    },
  };
}

export async function bersihkan(akun) {
  const userIds = Object.values(akun.ids);
  const { rows } = await query(`SELECT batch_id FROM batches WHERE registered_by = ANY($1::uuid[])`, [userIds]);
  const batchIds = rows.map((r) => r.batch_id);

  await query(`DELETE FROM chain_records WHERE batch_id = ANY($1::uuid[])`, [batchIds]);
  await query(
    `DELETE FROM ipfs_files WHERE uploaded_by = ANY($1::uuid[])
        OR cid IN (SELECT metadata_cid FROM batches WHERE batch_id = ANY($2::uuid[]))`,
    [userIds, batchIds]
  );
  // Cascade: batch_events, iot_readings, iot_results, batch_photos, alerts, scan_logs.
  await query(`DELETE FROM batches WHERE batch_id = ANY($1::uuid[])`, [batchIds]);
  await query(`DELETE FROM farmers WHERE created_by = ANY($1::uuid[])`, [userIds]);
  await query(`DELETE FROM orphan_readings WHERE device_id = $1`, [config.MILL_DEVICE_ID]);
  await query(`DELETE FROM iot_results WHERE device_id = $1 AND batch_id IS NULL`, [config.MILL_DEVICE_ID]);
  await query(`DELETE FROM iot_devices WHERE device_id = $1`, [config.MILL_DEVICE_ID]);
  await query(`DELETE FROM posisi_alat WHERE device_id = $1`, [config.MILL_DEVICE_ID]);
  await query(`DELETE FROM auth_challenges WHERE address = $1`, [akun.operatorWallet.address.toLowerCase()]);
  await query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
}

export async function buatPetani(app, token, extra = {}) {
  const res = await request(app)
    .post('/api/v1/farmers')
    .set(auth(token))
    .send({
      farmerName: 'TEST Pak Darmo',
      contact: '081200000001',
      consentRecorded: true,
      fieldLocation: { lat: -7.1567, lng: 112.6561 },
      regionCode: '35.25.07',
      villageName: 'Desa Uji Coba',
      ...extra,
    });
  if (res.status !== 201) throw new Error(`Gagal membuat petani: ${JSON.stringify(res.body)}`);
  return res.body.data.farmerId;
}

/** Menunggu status batch berubah (commit on-chain berjalan di latar). */
export async function tungguStatus(app, token, ref, status, timeoutMs = 20_000) {
  const batas = Date.now() + timeoutMs;
  let terakhir = null;
  while (Date.now() < batas) {
    const res = await request(app).get(`/api/v1/batches/${ref}`).set(auth(token));
    terakhir = res.body.data;
    if (terakhir?.status === status) return terakhir;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Batch ${ref} tidak mencapai status ${status}; terakhir: ${terakhir?.status} (${terakhir?.chain?.lastCommitError ?? '-'})`);
}

/** Menghitung ulang hash dari metadata IPFS -- cara verifikator pihak ketiga. */
export function hashDariMetadata(metadata, cid) {
  const payload = { ...metadata.properties.hashInput, ipfsCID: cid };
  return createHash('sha256').update(canonicalize(payload), 'utf8').digest('hex');
}

export const HASIL = {
  premium: { moistureContentPct: 13.2, millingDegreePct: 100, headRicePct: 88.4, brokenGrainPct: 10.2, menirPct: 0.3, paddyGrainPer100g: 0, foreignMatterPct: 0.01, weightKg: 240.5 },
  below: { moistureContentPct: 15.1, millingDegreePct: 97.5, headRicePct: 70.2, brokenGrainPct: 26.4, menirPct: 6.1, paddyGrainPer100g: 5, foreignMatterPct: 0.3, weightKg: 230 },
  tanpaBendaAsing: { moistureContentPct: 13.5, millingDegreePct: 100, headRicePct: 86, brokenGrainPct: 12, menirPct: 0.4, weightKg: 245 },
};
