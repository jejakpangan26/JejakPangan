import { query } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { verifyHash } from './hash/index.js';
import { aggregateForBatch } from './metrics.js';
import { chain } from './chain/index.js';
import { ipfs } from './ipfs/index.js';
import { logger } from '../lib/logger.js';

// ═══════════════════════════════════════════════════════════════════════
// Cache pembacaan blockchain — BUKAN cache putusan verifikasi.
//
// PRD F-05 meminta hasil verifikasi di-cache 5 menit. Kalau yang di-cache
// adalah PUTUSANNYA, maka data yang dirusak di database akan tetap tampil
// "Terverifikasi" selama 5 menit -- dan AC-07 gagal.
//
// Jadi yang di-cache hanya pembacaan dari rantai (itu immutable, aman
// di-cache lama), sementara perbandingan hash dihitung ulang di SETIAP
// request. Perbandingan hash biayanya nol; yang mahal adalah panggilan RPC.
//
// Catatan: cache ini in-memory, jadi berlaku per proses. Untuk pilot dengan
// satu instance itu cukup. Kalau nanti jalan multi-instance, ganti isi dua
// fungsi di bawah dengan Redis -- tidak ada pemanggil yang perlu berubah.
// ═══════════════════════════════════════════════════════════════════════
const TTL_MS = 5 * 60_000;
const cacheRantai = new Map();

function bacaCache(batchId) {
  const entri = cacheRantai.get(batchId);
  if (!entri) return null;
  if (Date.now() - entri.at > TTL_MS) {
    cacheRantai.delete(batchId);
    return null;
  }
  return entri.value;
}

function tulisCache(batchId, value) {
  cacheRantai.set(batchId, { at: Date.now(), value });
}

export function bersihkanCache() {
  cacheRantai.clear();
}

/**
 * Verifikasi publik (F-05). Tanpa login, tanpa data pribadi konsumen.
 */
export async function verifikasiBatch(batchId, { baseUrl = '', userAgent = null } = {}) {
  const { rows } = await query(
    `SELECT b.*, u.display_consent
       FROM batches b
       LEFT JOIN users u ON u.id = b.farmer_id
      WHERE b.batch_id = $1`,
    [batchId]
  );

  if (rows.length === 0) throw notFound('Kode QR ini tidak terdaftar di sistem JejakPangan');
  const batch = rows[0];

  const agregat = await aggregateForBatch(batchId);

  let dariRantai = bacaCache(batchId);
  let sumberRantai = 'cache';
  if (!dariRantai) {
    dariRantai = await chain.verifyBatch(batchId);
    tulisCache(batchId, dariRantai);
    sumberRantai = 'chain';
  }

  // Hash dihitung ulang dari data DB saat ini, setiap request.
  let cocok = false;
  let terhitung = null;
  if (dariRantai.exists && batch.data_hash) {
    const hasil = verifyHash({
      batch,
      metrics: agregat.forHash,
      expectedHash: dariRantai.hash,
      options: { metricDecimals: agregat.decimals },
    });
    cocok = hasil.matches;
    terhitung = hasil.computed;
  }

  const terverifikasi = dariRantai.exists && cocok;

  // AC-07: data diubah di DB tanpa update blockchain -> peringatan, dan admin
  // diberi tahu. Ini kejadian serius: entah ada yang mengubah data secara
  // manual, atau ada bug yang merusak determinisme hash.
  if (dariRantai.exists && !cocok) {
    logger.error(
      { batchId, hashDiDb: batch.data_hash, hashDiRantai: dariRantai.hash, hashDihitungUlang: terhitung },
      'INTEGRITAS: hash batch tidak cocok dengan yang tercatat on-chain'
    );
    await query(
      `INSERT INTO alerts (batch_id, alert_type, message)
       VALUES ($1, 'hash_mismatch', $2)`,
      [batchId, `Hash batch tidak cocok dengan catatan on-chain. DB=${terhitung} rantai=${dariRantai.hash}`]
    ).catch(() => {});
  }

  await query(
    `INSERT INTO scan_logs (batch_id, verified, user_agent) VALUES ($1, $2, $3)`,
    [batchId, terverifikasi, userAgent ? String(userAgent).slice(0, 255) : null]
  ).catch(() => {});

  const fotoUrl = batch.ipfs_cid ? ipfs.gatewayUrl(batch.ipfs_cid, baseUrl) : null;

  // no.10: nama petani hanya ditampilkan kalau yang bersangkutan setuju.
  // Koordinat GPS presisi TIDAK PERNAH masuk payload publik -- menampilkan
  // titik lahan seseorang di halaman tanpa login adalah risiko nyata bagi
  // mitra, bukan sekadar isu teknis.
  return {
    batchId: batch.batch_id,
    verified: terverifikasi,
    status: batch.status,

    produsen: batch.display_consent ? batch.farmer_name : 'Petani mitra JejakPangan',
    namaDitampilkan: Boolean(batch.display_consent),
    penggilingan: batch.mill_name ?? null,

    varietas: batch.rice_variety,
    tanggalPanen: batch.harvest_date,
    tanggalGiling: batch.milling_finished_at,
    // NUMERIC dikembalikan driver sebagai string demi menjaga presisi.
    // Dikonversi di sini supaya bentuknya sama dengan endpoint lain --
    // Frontend tidak perlu menebak kapan angka datang sebagai string.
    beratKg: Number(batch.weight_kg),

    mutu: {
      grade: batch.grade,
      rulesetVersion: batch.grading_ruleset_version,
      dinilai: batch.grade !== 'UNGRADED',
    },

    iot: {
      tersedia: batch.iot_data_flag && agregat.hasData,
      totalSampel: agregat.totalSamples,
      metrik: Object.values(agregat.perMetric).map((m) => ({
        key: m.metricKey,
        label: m.label,
        unit: m.unit,
        rataRata: m.average,
      })),
    },

    foto: fotoUrl ? { url: fotoUrl, cid: batch.ipfs_cid, simulated: ipfs.mode === 'simulated' } : null,

    blockchain: {
      tercatat: dariRantai.exists,
      txHash: dariRantai.txHash ?? batch.tx_hash,
      network: dariRantai.simulated ? 'simulated' : 'polygon',
      // Ditampilkan apa adanya supaya tidak ada yang mengira data pilot sudah
      // benar-benar terkunci di blockchain publik padahal masih simulasi.
      simulasi: dariRantai.simulated === true,
      explorerUrl: dariRantai.simulated ? null : dariRantai.explorerUrl ?? null,
      sumberData: sumberRantai,
    },

    peringatan: terverifikasi
      ? null
      : dariRantai.exists
        ? 'Data batch ini berbeda dengan yang tercatat di blockchain. Jangan gunakan sebagai jaminan keaslian.'
        : 'Batch ini belum dikunci ke blockchain, jadi keasliannya belum bisa dipastikan.',

    diverifikasiPada: new Date().toISOString(),
  };
}
