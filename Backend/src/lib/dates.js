// Tanggal kalender di zona waktu lokasi pilot (Jawa Timur, WIB).
//
// `new Date().toISOString().slice(0, 10)` memberi tanggal UTC. Sebelum jam
// 07.00 WIB itu masih "kemarin", sehingga panen hari ini ditolak sebagai
// tanggal di masa depan -- tepat di jam petani biasanya mulai bekerja.
const ZONA = 'Asia/Jakarta';

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 'YYYY-MM-DD' hari ini di WIB. */
export function todayJakarta(now = new Date()) {
  return formatter.format(now);
}

/** Menggeser tanggal 'YYYY-MM-DD' sebanyak n hari, tanpa ikut campur zona waktu. */
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Tanggal 'YYYY-MM-DD' (WIB) dari sebuah timestamp. */
export function dateJakarta(value) {
  if (!value) return null;
  return formatter.format(new Date(value));
}
