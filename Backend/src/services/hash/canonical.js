// Serialisasi kanonik untuk payload hash batch.
//
// Mengacu RFC 8785 (JSON Canonicalization Scheme) dengan SATU aturan tambahan
// yang sengaja lebih ketat: angka JavaScript DITOLAK. Semua nilai numerik wajib
// dikirim sebagai string dengan jumlah desimal tetap, misalnya '250.50'.
//
// Alasannya: float biner tidak punya representasi desimal yang unik, sehingga
// 0.1 + 0.2 dan 0.3 menghasilkan string berbeda. Kalau itu sampai masuk hash,
// batch yang datanya sama persis bisa gagal verifikasi -- dan setelah on-chain
// tidak bisa diperbaiki. Menolaknya di sini jauh lebih murah.
//
// Aturan lain:
//   - kunci objek diurutkan berdasarkan UTF-16 code unit (default sort JS)
//   - semua string dinormalisasi ke Unicode NFC
//   - tanpa spasi, tanpa newline
//   - undefined ditolak (beda dengan JSON.stringify yang diam-diam membuangnya)

import { bandingkanKodeUnit } from '../../lib/urut.js';

export function canonicalize(value) {
  if (value === null) return 'null';

  const type = typeof value;

  if (type === 'boolean') return value ? 'true' : 'false';

  if (type === 'string') return JSON.stringify(value.normalize('NFC'));

  if (type === 'number') {
    throw new TypeError(
      `Angka tidak boleh masuk payload hash (menerima ${value}). ` +
        `Kirim sebagai string dengan desimal tetap, contoh '250.50'.`
    );
  }

  if (type === 'undefined') {
    throw new TypeError('undefined tidak boleh masuk payload hash. Pakai null secara eksplisit.');
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }

  if (type === 'object') {
    const keys = Object.keys(value).sort(bandingkanKodeUnit);
    const parts = keys.map(
      (k) => `${JSON.stringify(k.normalize('NFC'))}:${canonicalize(value[k])}`
    );
    return `{${parts.join(',')}}`;
  }

  throw new TypeError(`Tipe ${type} tidak didukung di payload hash.`);
}

// Merapikan nama orang sebelum masuk hash: trim, spasi ganda dirapatkan,
// huruf kecil semua. Tanpa aturan ini, 'Budi  Santoso' dan 'budi santoso'
// menghasilkan hash berbeda dari orang yang sama.
export function normalizeName(name) {
  return String(name).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Tanggal sebagai 'YYYY-MM-DD', apa pun bentuk masukannya.
//
// Ini bukan sekadar kerapian. `String(dateObject).slice(0, 10)` menghasilkan
// 'Thu Sep 10' -- bukan tanggal, melainkan potongan teks lokal yang berubah
// mengikuti locale mesin. Kalau itu sampai masuk hash, dua server dengan
// locale berbeda menghitung hash berbeda dari batch yang sama.
//
// Objek Date diformat memakai komponen LOKAL, bukan toISOString(), karena
// tanggal panen tidak punya jam: di WIB, toISOString() memundurkannya sehari.
export function dateOnly(value) {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new TypeError('Tanggal tidak valid');
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const s = String(value);
  const cocok = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!cocok) throw new TypeError(`Tanggal harus format YYYY-MM-DD, menerima "${s}"`);
  return cocok[1];
}

// Angka desimal dengan jumlah digit tetap, sebagai string.
export function decimal(value, places = 2) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new TypeError(`Nilai desimal tidak valid: ${value}`);
  }
  return n.toFixed(places);
}
