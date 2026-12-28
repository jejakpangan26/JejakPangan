// Fungsi murni untuk "Periksa sendiri" di halaman verifikasi: browser konsumen
// mencocokkan data batch dengan blockchain dan IPFS tanpa mempercayai putusan
// server JejakPangan. Orkestrasinya (RPC, fetch) ada di services/periksaMandiri.js.
//
// Aturan hash di sini HARUS sama persis dengan Backend/src/services/hash/v2.js
// dan canonical.js. Test-nya memakai golden vector yang sama dengan Backend.

// Alamat mati tujuan burn (Backend services/chain/abi.js BURN_ADDRESS).
export const BURN_ADDRESS = '0x000000000000000000000000000000000000dEaD';

// Alamat contract RESMI per chainId. Sengaja tidak diambil dari respons server:
// server yang dibobol bisa saja menunjuk contract palsu. Kalau contract
// di-deploy ulang, perbarui di sini (lihat Blockchain/README.md).
export const CONTRACT_RESMI = Object.freeze({
  80002: '0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75',
});

export const CHAIN_ID_JARINGAN = Object.freeze({ amoy: 80002, polygon: 137 });

// RPC publik tanpa kunci yang mengizinkan CORS dari browser.
export const RPC_PUBLIK = Object.freeze({
  80002: ['https://polygon-amoy-bor-rpc.publicnode.com', 'https://rpc-amoy.polygon.technology'],
  137: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon-rpc.com'],
});

export const EXPLORER = Object.freeze({
  80002: 'https://amoy.polygonscan.com',
  137: 'https://polygonscan.com',
});

export const GATEWAY_IPFS_PUBLIK = ['https://dweb.link/ipfs/', 'https://ipfs.io/ipfs/'];

// Jumlah desimal parameter mutu di hash v2 (dibekukan di Backend v2.js).
export const DESIMAL_V2 = Object.freeze({
  moistureContentPct: 2,
  millingDegreePct: 2,
  headRicePct: 2,
  brokenGrainPct: 2,
  menirPct: 2,
  paddyGrainPer100g: 2,
  foreignMatterPct: 3,
});

export const NA = 'N/A';

// Urutan code unit UTF-16, sama dengan .sort() bawaan dan dengan RFC 8785.
// SENGAJA bukan localeCompare: urutan yang ikut bahasa akan membuat hash
// browser berbeda dari Backend.
const urutCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Serialisasi kanonik RFC 8785, salinan Backend canonical.js: kunci diurutkan,
 * string dinormalisasi NFC, angka ditolak (semua angka di hashInput sudah
 * berupa string desimal tetap).
 */
export function canonicalize(value) {
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'string') return JSON.stringify(value.normalize('NFC'));
  if (type === 'number') throw new TypeError(`Angka tidak boleh masuk payload hash (menerima ${value}).`);
  if (type === 'undefined') throw new TypeError('undefined tidak boleh masuk payload hash.');
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (type === 'object') {
    const parts = Object.keys(value)
      .sort(urutCodeUnit)
      .map((k) => `${JSON.stringify(k.normalize('NFC'))}:${canonicalize(value[k])}`);
    return `{${parts.join(',')}}`;
  }
  throw new TypeError(`Tipe ${type} tidak didukung di payload hash.`);
}

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return hex(await globalThis.crypto.subtle.digest('SHA-256', bytes));
}

const ALFABET_BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

/** Base32 RFC 4648 huruf kecil tanpa padding (multibase "b"). */
export function base32(bytes) {
  let bit = 0;
  let nilai = 0;
  let keluar = '';
  for (const b of bytes) {
    nilai = (nilai << 8) | b;
    bit += 8;
    while (bit >= 5) {
      keluar += ALFABET_BASE32[(nilai >>> (bit - 5)) & 31];
      bit -= 5;
    }
  }
  if (bit > 0) keluar += ALFABET_BASE32[(nilai << (5 - bit)) & 31];
  return keluar;
}

/**
 * CID v1 untuk blok "raw" (codec 0x55) dengan SHA-256, ditulis base32:
 * bentuk "bafkrei..." yang dipakai Pinata untuk metadata JejakPangan.
 * Kalau CID hasil hitungan sama dengan CID di blockchain, isi file itu pasti
 * asli, dari mana pun file itu diambil.
 */
export async function cidRawDariBytes(bytes) {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return `b${base32(Uint8Array.of(0x01, 0x55, 0x12, 0x20, ...digest))}`;
}

/** CID yang bisa diperiksa dengan cidRawDariBytes (raw + sha2-256). */
export const cidBisaDiperiksa = (cid) => typeof cid === 'string' && cid.startsWith('bafkrei');

/** Hash v2 dari metadata IPFS: hashInput + ipfsCID -> kanonik -> SHA-256. */
export async function hashDariMetadata(metadata, cid) {
  const hashInput = metadata?.properties?.hashInput;
  if (!hashInput || typeof hashInput !== 'object') throw new TypeError('Metadata tidak memuat properties.hashInput');
  return sha256Hex(canonicalize({ ...hashInput, ipfsCID: cid }));
}

function urutkan(nilai) {
  if (Array.isArray(nilai)) return nilai.map(urutkan);
  if (nilai && typeof nilai === 'object') {
    return Object.fromEntries(
      Object.keys(nilai)
        .sort(urutCodeUnit)
        .map((k) => [k, urutkan(nilai[k])])
    );
  }
  return nilai;
}

/** Sama persis secara isi, tanpa peduli urutan kunci objek. */
export function samaPersis(a, b) {
  return JSON.stringify(urutkan(a ?? null)) === JSON.stringify(urutkan(b ?? null));
}

const teks = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

// Tidak dipakai dan tidak ditampilkan sejak 28 Des 2026 (Backend
// services/quality.js). Metadata batch lama masih memuatnya di ringkasan
// sensor, jadi keduanya dikecualikan supaya batch itu tidak dianggap berbeda.
const PARAM_TIDAK_DIPAKAI = ['millingDegreePct', 'paddyGrainPer100g'];
const sensorTampilan = (s) =>
  s?.values ? { ...s, values: s.values.filter((v) => !PARAM_TIDAK_DIPAKAI.includes(v.key)) } : (s ?? null);

/**
 * Mencocokkan data yang DITAMPILKAN halaman (berasal dari server) dengan data
 * yang terkunci di metadata IPFS (sudah dibuktikan asli lewat CID + hash).
 * Server yang menampilkan angka berbeda dari yang tercatat akan ketahuan di sini.
 */
export function bandingkanTampilan(verify, metadata) {
  const hi = metadata?.properties?.hashInput ?? {};
  const p = verify?.product ?? {};
  const baris = [];
  const tambah = (label, tampil, terkunci) => {
    baris.push({ label, tampil: teks(tampil), terkunci: teks(terkunci), cocok: teks(tampil) === teks(terkunci) });
  };

  tambah('Nomor batch', verify?.batchId, hi.batchId);
  tambah('Varietas', p.riceVariety, hi.riceVariety);
  tambah('Tanggal panen', p.harvestDate ? String(p.harvestDate).slice(0, 10) : null, hi.harvestDate);
  tambah('Kelas mutu', p.qualityClass ?? NA, hi.qualityClass);
  tambah('Berat (kg)', p.weightKg === null || p.weightKg === undefined ? null : Number(p.weightKg).toFixed(2), hi.weightKg);
  tambah('Jumlah kemasan', p.unitCount, hi.unitCount);

  for (const q of verify?.quality?.params ?? []) {
    const desimal = DESIMAL_V2[q.key];
    if (desimal === undefined) continue;
    const tampil = q.value === null || q.value === undefined ? NA : Number(q.value).toFixed(desimal);
    tambah(q.label ?? q.key, tampil, hi[q.key]);
  }

  if (verify?.origin) tambah('Desa asal', verify.origin.villageName, metadata?.properties?.origin?.villageName);

  // Metadata yang dibuat sebelum 1 Des 2026 belum memuat properties.sensor sama
  // sekali. Ringkasan sensor batch seperti itu tidak terkunci, jadi tidak ada
  // yang bisa dicocokkan, dan barisnya dilewati (bukan dianggap berbeda).
  if (!metadata?.properties || !('sensor' in metadata.properties)) return baris;

  const sensorTampil = sensorTampilan(verify?.sensor);
  const sensorKunci = sensorTampilan(metadata.properties.sensor);
  baris.push({
    label: 'Ringkasan sensor',
    tampil: sensorTampil ? `${sensorTampil.deviceId}, ${sensorTampil.values?.length ?? 0} nilai` : '-',
    terkunci: sensorKunci ? `${sensorKunci.deviceId}, ${sensorKunci.values?.length ?? 0} nilai` : '-',
    cocok: samaPersis(sensorTampil, sensorKunci),
  });

  return baris;
}

export const singkat = (s, depan = 6, belakang = 4) =>
  !s || s.length <= depan + belakang + 3 ? s : `${s.slice(0, depan)}...${s.slice(-belakang)}`;
