import { createHash } from 'node:crypto';
import { canonicalize, dateOnly, decimal } from './canonical.js';

export const HASH_VERSION = '2';

// Nilai pengganti untuk parameter yang tidak tersedia (PRD v1.2 F-07: "nilai
// 'N/A' untuk hash" saat IoT timeout).
export const NA = 'N/A';

// ═══════════════════════════════════════════════════════════════════════
// Payload hash v2 — daftar field PRD v1.2 F-03, ditambah hashVersion.
//
// Tiga perbedaan dari v1, semuanya disengaja:
//
// 1. farmerId (anonim) menggantikan nama petani, sesuai PRD v1.2.
// 2. TANPA salt. Salt di v1 ada untuk melindungi nama petani yang ikut
//    di-hash. Di v2 nama itu sudah tidak ada, dan seluruh field hash justru
//    DIPUBLIKASIKAN di metadata IPFS supaya siapa pun bisa menghitung ulang
//    hash dan mencocokkannya dengan catatan on-chain tanpa bergantung pada
//    backend JejakPangan. Salt rahasia akan mematikan kemampuan itu.
// 3. Jumlah desimal DIBEKUKAN di file ini, tidak dibaca dari tabel
//    metric_definitions seperti v1. Kalau desimal dibaca dari tabel, satu
//    UPDATE di sana cukup untuk membuat semua batch lama gagal verifikasi.
//
// Serialisasi: JSON kanonik (RFC 8785, lihat canonical.js), BUKAN gabungan
// string polos seperti yang tertulis di PRD. Gabungan tanpa pemisah ambigu:
// "1" + "23" dan "12" + "3" menghasilkan hash yang sama.
//
// File ini TIDAK BOLEH diubah setelah ada batch v2 yang tercatat on-chain.
// Perubahan apa pun = buat v3.js.
// ═══════════════════════════════════════════════════════════════════════

const PARAM_DESIMAL = Object.freeze({
  moistureContentPct: 2,
  millingDegreePct: 2,
  headRicePct: 2,
  brokenGrainPct: 2,
  menirPct: 2,
  paddyGrainPer100g: 2,
  foreignMatterPct: 3,
});

const WAJIB = ['tokenId', 'farmerId', 'riceVariety', 'harvestDate', 'weightKg', 'unitCount', 'ipfsCid'];

function nilaiParam(value, places) {
  return value === null || value === undefined ? NA : decimal(value, places);
}

/**
 * @param {object} input  bentuk camelCase netral, lihat inputFromRow()
 */
export function buildPayload(input) {
  for (const k of WAJIB) {
    if (input[k] === null || input[k] === undefined || input[k] === '') {
      throw new TypeError(`Field "${k}" wajib ada untuk hash v2`);
    }
  }

  const tokenId = String(input.tokenId);
  if (!/^[1-9]\d*$/.test(tokenId)) throw new TypeError(`tokenId harus bilangan bulat positif, menerima "${tokenId}"`);

  const unitCount = Number(input.unitCount);
  if (!Number.isInteger(unitCount) || unitCount < 1) {
    throw new TypeError(`unitCount harus bilangan bulat >= 1, menerima "${input.unitCount}"`);
  }

  const payload = {
    hashVersion: HASH_VERSION,
    // PRD: batchId = tokenId ERC-1155. Yang di-hash adalah nomor publik yang
    // tercetak di QR dan tercatat on-chain, bukan UUID internal.
    batchId: tokenId,
    farmerId: String(input.farmerId),
    riceVariety: String(input.riceVariety),
    harvestDate: dateOnly(input.harvestDate),
    qualityClass: input.qualityClass ?? NA,
    weightKg: decimal(input.weightKg, 2),
    unitCount: String(unitCount),
    ipfsCID: String(input.ipfsCid),
  };

  for (const [key, places] of Object.entries(PARAM_DESIMAL)) {
    payload[key] = nilaiParam(input[key], places);
  }

  return payload;
}

export function computeHash(input) {
  const payload = buildPayload(input);
  const canonical = canonicalize(payload);
  const digest = createHash('sha256').update(canonical, 'utf8').digest('hex');
  return { hash: digest, canonical, payload, hashVersion: HASH_VERSION };
}

/** Memetakan baris tabel `batches` ke input hash v2. */
export function inputFromRow(row) {
  return {
    tokenId: row.token_id,
    farmerId: row.farmer_id,
    riceVariety: row.rice_variety,
    harvestDate: row.harvest_date,
    moistureContentPct: row.moisture_content_pct,
    millingDegreePct: row.milling_degree_pct,
    headRicePct: row.head_rice_pct,
    brokenGrainPct: row.broken_grain_pct,
    menirPct: row.menir_pct,
    paddyGrainPer100g: row.paddy_grain_per_100g,
    foreignMatterPct: row.foreign_matter_pct,
    qualityClass: row.quality_class,
    weightKg: row.final_weight_kg,
    unitCount: row.unit_count,
    ipfsCid: row.metadata_cid,
  };
}

/**
 * Payload hash tanpa ipfsCID -- dipublikasikan di dalam metadata IPFS itu
 * sendiri, yang CID-nya baru ada setelah metadata di-pin. Nilai sementara
 * hanya untuk melewati validasi field wajib; field itu langsung dibuang.
 */
export function publicHashInput(input) {
  const payload = buildPayload({ ...input, ipfsCid: 'sementara' });
  delete payload.ipfsCID;
  return payload;
}
