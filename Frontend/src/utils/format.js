// Util format tanggal/angka bersama, dipakai layar Admin Pabrik (L06-L11).
// Tidak ada library tanggal terpasang (package.json Frontend) -- pakai
// Intl bawaan browser dengan locale id-ID.
const DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const DATETIME_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

// `harvestDate` datang sebagai string 'YYYY-MM-DD' apa adanya (kontrak-api.md
// bagian 3, catatan tipe) -- di-parse manual, bukan `new Date(str)` biasa,
// supaya tidak bergeser sehari akibat konversi zona waktu di browser.
export function formatDate(dateStr) {
  if (!dateStr) return '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return DATE_FORMATTER.format(new Date(y, m - 1, d));
}

// Kolom timestamp (`timestamps.*`) adalah string ISO 8601 UTC (kontrak-api.md
// bagian 3) -- aman dipakai `new Date()` langsung.
export function formatDateTime(isoStr) {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return DATETIME_FORMATTER.format(date);
}

export function formatWeight(kg) {
  if (kg === null || kg === undefined) return '-';
  return `${Number(kg).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`;
}

export function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined) return '-';
  return Number(value).toLocaleString('id-ID', { maximumFractionDigits: decimals });
}

// Tanggal YYYY-MM-DD hari ini di WIB (UTC+7), dipakai validasi klien
// "tidak boleh di masa depan (WIB)" (POST /batches, kontrak-api.md bagian 2.3).
export function todayWIB() {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function daysAgoWIB(days) {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  wib.setUTCDate(wib.getUTCDate() - days);
  return wib.toISOString().slice(0, 10);
}
