import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { tolakBatchUji } from '../lib/batchUji.js';
import { AppError, conflict } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { simulasiDiblokir, tolakSimulasi } from '../lib/pengamanSimulasi.js';
import { ambilBatch, ambilFarmerUntuk, ambilFoto, buatAlert, catatEvent, LABEL_STATUS, labelBatch, statusUrl } from './batches.js';
import { chain } from './chain/index.js';
import { v2 } from './hash/index.js';
import { ipfs } from './ipfs/index.js';
import { withBatchLock } from './locks.js';
import { bentukJenis } from './mesin.js';
import { KELAS_SNI, metadataParams, QUALITY_CLASS_LABEL } from './quality.js';
import { ambilRingkasanSensor } from './sensor.js';

// ═══════════════════════════════════════════════════════════════════════
// Pencatatan batch ke blockchain (PRD v1.2 F-03, urutan sesuai sequence diagram)
//
//   1. Bangun metadata JSON (standar metadata ERC-1155) -> pin ke IPFS -> CID
//   2. Hitung SHA-256 hash v2 atas field PRD + CID metadata
//   3. mintBatch(tokenId, unitCount, dataHash, ipfsCID)
//   4. Simpan txHash, status on_chain_minted -> QR siap
//
// Setiap langkah idempoten, supaya percobaan ulang setelah gagal di tengah
// tidak menghasilkan metadata ganda atau mint ganda:
//   - metadata_cid yang sudah tersimpan dipakai ulang, tidak di-pin lagi
//   - tx_hash disimpan begitu transaksi terkirim, sebelum konfirmasi; percobaan
//     berikutnya memeriksa transaksi itu dulu
//   - sebelum mint, catatan on-chain dibaca: kalau batch sudah tercatat dengan
//     hash yang sama, cukup sinkronkan database
// ═══════════════════════════════════════════════════════════════════════

/**
 * Metadata ERC-1155 (https://eips.ethereum.org/EIPS/eip-1155#metadata).
 * `uri(tokenId)` di contract mengarah ke dokumen ini, jadi PolygonScan dan
 * wallet bisa menampilkannya.
 *
 * `properties.hashInput` berisi SELURUH field hash kecuali ipfsCID (CID
 * dokumen ini sendiri -- tidak mungkin ikut di dalamnya). Siapa pun bisa
 * memverifikasi tanpa backend: tambahkan ipfsCID, serialisasi JSON kanonik
 * (RFC 8785), SHA-256, bandingkan dengan dataHash di verifyBatch(tokenId).
 *
 * Isinya deterministik (tanpa "waktu dibuat"), sehingga pin ulang
 * menghasilkan CID yang sama.
 *
 * `properties.sensor` adalah ringkasan pengukuran alat mutu (services/sensor.js)
 * dan `properties.qualitySources` mencatat sumber tiap parameter (iot/manual).
 * Keduanya tidak termasuk hashInput, tapi ikut terkunci karena CID dokumen ini
 * tercatat di contract dan ikut di-hash.
 */
export function buildMetadata(batch, farmer, photos, sensor = null) {
  const input = v2.inputFromRow(batch);
  const hashInput = v2.publicHashInput(input);
  const tokenId = Number(batch.token_id);
  const jenis = bentukJenis(batch);
  let kelas = 'Tidak dinilai';
  if (batch.quality_class) kelas = QUALITY_CLASS_LABEL[batch.quality_class];
  else if (!jenis.graded) kelas = 'Tanpa kelas SNI';
  // Metadata publik dan permanen: tingkat di bawah SNI harus terbaca jelas, dan
  // "Standar SNI" tidak boleh terkesan mencakup parameter yang tidak diuji.
  let kalimatKelas = 'tanpa pemutihan, tidak diberi kelas mutu SNI 6128:2020';
  if (KELAS_SNI.includes(batch.quality_class)) {
    kalimatKelas = `tingkat mutu ${kelas} (SNI 6128:2020, tanpa uji butir gabah dan derajat sosoh)`;
  } else if (batch.quality_class) {
    kalimatKelas = `tingkat mutu ${kelas} (skala JejakPangan, belum memenuhi SNI 6128:2020)`;
  } else if (jenis.graded) {
    kalimatKelas = 'tingkat mutu tidak dinilai';
  }

  const attr = (trait_type, value) => ({ trait_type, value });

  return {
    name: `JejakPangan Batch #${tokenId}`,
    description:
      `Beras ${batch.rice_variety}, ${kalimatKelas}, ` +
      `${Number(batch.final_weight_kg)} kg dalam ${batch.unit_count} kemasan. ` +
      'Asal dan mutu tercatat di blockchain melalui JejakPangan.',
    ...(photos.length > 0 ? { image: `ipfs://${photos[0].ipfs_cid}` } : {}),
    // Metadata ini publik, jadi kode QR (verifyUrl) tidak boleh ada di sini.
    external_url: statusUrl(tokenId),
    attributes: [
      attr('Varietas', batch.rice_variety),
      attr('Jenis beras', jenis.millingTypeLabel),
      attr('Kelas mutu', kelas),
      attr('Tanggal panen', hashInput.harvestDate),
      attr('Berat (kg)', Number(batch.final_weight_kg)),
      attr('Jumlah kemasan', batch.unit_count),
      ...(farmer?.village_name ? [attr('Desa asal', farmer.village_name)] : []),
      ...metadataParams(batch).map((p) => attr(p.label, Number(batch[p.column]))),
      ...(sensor ? [attr('Alat sensor mutu', sensor.deviceId)] : []),
      ...(batch.tested_grain_count
        ? [attr('Butir beras yang diuji', Number(batch.tested_grain_count))]
        : sensor?.grainCount
          ? [attr('Butir beras yang diuji', sensor.grainCount)]
          : []),
    ],
    properties: {
      hashVersion: v2.HASH_VERSION,
      hashAlgorithm: 'sha256',
      hashCanonicalization: 'RFC 8785 (JCS); angka ditulis sebagai string desimal tetap',
      hashInstructions:
        'Tambahkan field "ipfsCID" berisi CID dokumen ini ke hashInput, serialisasi kanonik, lalu SHA-256. ' +
        'Hasilnya harus sama dengan dataHash dari verifyBatch(tokenId) di contract.',
      hashInput,
      gradingRuleset: batch.grading_ruleset_version,
      iotDataFlag: batch.iot_data_flag,
      origin: {
        regionCode: farmer?.region_code ?? null,
        villageName: farmer?.village_name ?? null,
      },
      millName: batch.mill_name ?? null,
      millingType: jenis.millingType,
      machine: jenis.machine?.label ?? null,
      photos: photos.map((p) => `ipfs://${p.ipfs_cid}`),
      qualitySources: batch.quality_sources ?? {},
      sensor,
    },
  };
}

async function catatGagal(batch, err) {
  await withTransaction(async (c) => {
    await c.query(
      `UPDATE batches SET commit_attempts = commit_attempts + 1, last_commit_error = $2,
              last_commit_attempt_at = now(), updated_at = now()
        WHERE batch_id = $1`,
      [batch.batch_id, String(err.message).slice(0, 500)]
    );
    await catatEvent(c, {
      batchId: batch.batch_id,
      eventType: 'commit_failed',
      payload: { code: err.code ?? null, message: err.message },
    });
    await buatAlert(c, {
      batchId: batch.batch_id,
      alertType: 'commit_failed',
      message: `Batch ${labelBatch(batch)} gagal dicatat ke blockchain: ${err.message}`,
    });
  }).catch((e) => logger.error({ err: e }, 'Gagal mencatat kegagalan commit'));
}

/**
 * @param {string} ref  UUID atau tokenId
 * @param {{ actorId?: string, trigger?: 'auto'|'manual'|'retry' }} opts
 */
export async function commitBatch(ref, { actorId = null, trigger = 'manual' } = {}) {
  const awal = await ambilBatch(ref);

  return withBatchLock(
    awal.batch_id,
    async () => {
      // Dibaca ulang setelah kunci didapat: proses lain mungkin sudah selesai.
      let batch = await ambilBatch(awal.batch_id);

      if (['on_chain_minted', 'distributed'].includes(batch.status)) {
        return { batch, chain: { txHash: batch.tx_hash, alreadyRecorded: true, simulated: chain.mode === 'simulated' } };
      }
      if (batch.status !== 'iot_complete') {
        throw conflict(
          `Batch ${labelBatch(batch)} berstatus "${LABEL_STATUS[batch.status] ?? batch.status}" dan belum bisa dicatat ke blockchain.`
        );
      }
      if (String(batch.hash_version) !== v2.HASH_VERSION) {
        throw conflict(`Batch ${labelBatch(batch)} memakai hash v${batch.hash_version} (sebelum PRD v1.2) dan tidak diproses ulang.`);
      }

      // Di luar try: kedua penolakan ini bukan kegagalan commit, jadi tidak
      // menambah percobaan gagal atau alert di database bersama.
      tolakBatchUji(batch);
      tolakSimulasi(config);

      try {
        // 1. Metadata ke IPFS
        if (!batch.metadata_cid) {
          const [farmer, photos, sensor] = await Promise.all([
            ambilFarmerUntuk(batch),
            ambilFoto(batch.batch_id),
            ambilRingkasanSensor(batch.batch_id),
          ]);
          const metadata = buildMetadata(batch, farmer, photos, sensor);
          const pinned = await ipfs.pinJson(metadata, { name: `jejakpangan-batch-${batch.token_id}` });

          await withTransaction(async (c) => {
            await c.query(`UPDATE batches SET metadata_cid = $2, updated_at = now() WHERE batch_id = $1`, [
              batch.batch_id,
              pinned.cid,
            ]);
            await catatEvent(c, {
              batchId: batch.batch_id,
              eventType: 'metadata_pinned',
              payload: { cid: pinned.cid, simulated: pinned.simulated === true },
            });
          });
          batch = await ambilBatch(batch.batch_id);
        }

        // 2. Hash v2
        const { hash } = v2.computeHash(v2.inputFromRow(batch));
        if (batch.data_hash?.trim() !== hash) {
          await withTransaction(async (c) => {
            await c.query(`UPDATE batches SET data_hash = $2, updated_at = now() WHERE batch_id = $1`, [batch.batch_id, hash]);
            await catatEvent(c, { batchId: batch.batch_id, eventType: 'hashed', dataHash: hash });
          });
        }

        // 3. Mint -- periksa dulu apakah sudah pernah tercatat
        const tokenId = batch.token_id;
        let hasil = null;
        const diRantai = await chain.verifyBatch(tokenId);

        if (diRantai.exists) {
          if (diRantai.hash !== hash) {
            // Tidak boleh terjadi: tokenId ini sudah memegang hash lain di
            // blockchain. Mint ulang mustahil (BatchAlreadyMinted), jadi
            // manusia harus memeriksa.
            throw new AppError(
              409,
              'CHAIN_HASH_CONFLICT',
              `Token #${tokenId} sudah tercatat on-chain dengan hash berbeda (${diRantai.hash}). Periksa manual.`
            );
          }
          hasil = { txHash: diRantai.txHash ?? batch.tx_hash, network: chain.describe().network, simulated: diRantai.simulated, recovered: true };
        } else {
          if (batch.tx_hash) {
            // Transaksi dari percobaan sebelumnya mungkin masih menunggu.
            const s = await chain.getTxStatus(batch.tx_hash);
            if (s.found && !s.confirmed) {
              throw new AppError(409, 'CHAIN_TX_PENDING', `Transaksi ${batch.tx_hash} masih menunggu konfirmasi. Coba lagi sebentar.`);
            }
          }
          hasil = await chain.recordBatch({
            batchUuid: batch.batch_id,
            tokenId,
            unitCount: batch.unit_count,
            dataHash: hash,
            ipfsCid: batch.metadata_cid,
            onSent: (txHash) =>
              query(`UPDATE batches SET tx_hash = $2, updated_at = now() WHERE batch_id = $1`, [batch.batch_id, txHash]),
          });
        }

        // 4. Status akhir
        const final = await withTransaction(async (c) => {
          const { rows } = await c.query(
            `UPDATE batches SET status = 'on_chain_minted', tx_hash = $2, minted_at = now(),
                    last_commit_error = NULL, updated_at = now()
              WHERE batch_id = $1 AND status = 'iot_complete' RETURNING *`,
            [batch.batch_id, hasil.txHash]
          );
          await catatEvent(c, {
            batchId: batch.batch_id,
            eventType: 'committed',
            actorId,
            payload: { trigger, network: hasil.network, simulated: hasil.simulated === true, blockNumber: hasil.blockNumber ?? null },
            dataHash: hash,
            txHash: hasil.txHash,
          });
          return rows[0];
        });

        logger.info({ tokenId: Number(tokenId), txHash: hasil.txHash, trigger }, 'Batch tercatat di blockchain');
        return { batch: final ?? (await ambilBatch(batch.batch_id)), chain: hasil };
      } catch (err) {
        await catatGagal(batch, err);
        throw err;
      }
    },
    { busyMessage: 'Batch ini sedang dicatat ke blockchain. Tunggu beberapa detik.' }
  );
}

/** Worker: coba ulang batch lolos mutu yang belum tercatat. */
export async function retryPendingCommits() {
  if (!config.COMMIT_AUTO || simulasiDiblokir(config)) return 0;
  // Jeda bertambah per percobaan (1, 2, 4, 8 menit ...) supaya RPC yang sedang
  // bermasalah tidak dihantam terus.
  const { rows } = await query(
    `SELECT batch_id FROM batches
      WHERE status = 'iot_complete' AND NOT is_test AND hash_version = $1 AND commit_attempts < $2
        AND (last_commit_attempt_at IS NULL
             OR last_commit_attempt_at < now() - make_interval(mins => power(2, commit_attempts)::int))
      ORDER BY milling_finished_at LIMIT 5`,
    [v2.HASH_VERSION, config.COMMIT_MAX_ATTEMPTS]
  );
  let berhasil = 0;
  for (const r of rows) {
    try {
      await commitBatch(r.batch_id, { trigger: 'retry' });
      berhasil += 1;
    } catch (err) {
      if (err.status !== 409) logger.warn({ batchId: r.batch_id, err: err.message }, 'Retry commit gagal');
    }
  }
  return berhasil;
}
