// Penafsir hasil pindaian QR di halaman /pindai.
//
// Isi QR label JejakPangan: <PUBLIC_VERIFY_BASE_URL>/verify/<tokenId>
// (Backend services/qr.js). QR palsu bisa saja mengarah ke situs tiruan yang
// menampilkan "terverifikasi". Karena itu pemindai di situs ini hanya membuka
// QR yang mengarah ke domain resmi JejakPangan, dan memperingatkan selebihnya.

export const ORIGIN_RESMI = Object.freeze(['https://jejakpangan.com', 'https://www.jejakpangan.com']);

const POLA_VERIFY = /^\/verify\/([1-9]\d{0,17})\/?$/;

/** Origin resmi + origin halaman ini (supaya tetap bisa diuji di localhost). */
export function daftarOriginResmi(originSaatIni) {
  return [...new Set([...ORIGIN_RESMI, ...(originSaatIni ? [originSaatIni] : [])])];
}

/**
 * @returns {{ ok: true, tokenId: string }
 *         | { ok: false, alasan: 'kosong'|'bukan_url'|'domain_lain'|'bukan_qr_batch', host?: string }}
 */
export function tafsirkanQr(teks, originResmi = ORIGIN_RESMI) {
  const s = String(teks ?? '').trim();
  if (!s) return { ok: false, alasan: 'kosong' };

  let url;
  try {
    url = new URL(s);
  } catch {
    return { ok: false, alasan: 'bukan_url' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, alasan: 'bukan_url' };

  // URL.origin sudah huruf kecil dan tanpa port bawaan, jadi aman dibandingkan langsung.
  const resmi = originResmi.map((o) => new URL(o).origin);
  if (!resmi.includes(url.origin)) return { ok: false, alasan: 'domain_lain', host: url.host };

  const cocok = url.pathname.match(POLA_VERIFY);
  if (!cocok) return { ok: false, alasan: 'bukan_qr_batch', host: url.host };
  return { ok: true, tokenId: cocok[1] };
}

/** Nomor batch yang diketik manual, mis. "69" atau "#69". */
export function tafsirkanNomorBatch(teks) {
  const s = String(teks ?? '').trim().replace(/^#/, '');
  return /^[1-9]\d{0,17}$/.test(s) ? s : null;
}

export function pesanTafsiran(hasil) {
  switch (hasil?.alasan) {
    case 'domain_lain':
      return `QR ini mengarah ke ${hasil.host}, bukan situs resmi JejakPangan. Jangan percaya halaman yang dibukanya.`;
    case 'bukan_qr_batch':
      return 'QR ini dari situs JejakPangan, tapi bukan QR label batch beras.';
    case 'bukan_url':
      return 'QR ini bukan QR label JejakPangan.';
    default:
      return 'QR tidak terbaca. Coba dekatkan kamera atau perbaiki pencahayaan.';
  }
}
