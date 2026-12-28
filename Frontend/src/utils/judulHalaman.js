// Judul tab browser per rute (App.jsx). Dicocokkan berurutan, yang pertama
// cocok dipakai; jadi rute yang lebih spesifik ditulis lebih dulu.
export const JUDUL_UTAMA = 'JejakPangan — Jejak Beras Terverifikasi Blockchain';

const MEREK = 'JejakPangan';

const DAFTAR = [
  [/^\/$/, null],
  [/^\/login\/?$/, 'Masuk'],
  [/^\/(verify|v)\/[^/]+/, 'Verifikasi Beras'],
  [/^\/pindai\/?$/, 'Pindai QR Beras'],
  [/^\/distributor/, 'Batch Distributor'],
  [/^\/pabrik\/batch\/baru/, 'Batch Baru'],
  [/^\/pabrik\/batch\/[^/]+/, 'Detail Batch'],
  [/^\/pabrik\/batch/, 'Daftar Batch'],
  [/^\/pabrik\/petani\/baru/, 'Tambah Petani'],
  [/^\/pabrik\/petani\/[^/]+/, 'Ubah Petani'],
  [/^\/pabrik\/petani/, 'Daftar Petani'],
  [/^\/pabrik\/alert/, 'Alert Pabrik'],
  [/^\/pabrik/, 'Antrean Pabrik'],
  [/^\/daftar\/?$/, 'Daftar Admin Pabrik'],
  [/^\/admin\/masuk\/?$/, 'Masuk Admin'],
  [/^\/admin\/batch\/[^/]+/, 'Detail Batch'],
  [/^\/admin\/batch/, 'Manajemen Batch'],
  [/^\/admin\/iot/, 'Monitoring IoT'],
  [/^\/admin\/petani/, 'Petani'],
  [/^\/admin\/pengguna/, 'Pengguna'],
  [/^\/admin/, 'Ringkasan'],
];

export function judulHalaman(pathname) {
  for (const [pola, nama] of DAFTAR) {
    if (pola.test(pathname)) return nama ? `${nama} · ${MEREK}` : JUDUL_UTAMA;
  }
  return `Halaman tidak ditemukan · ${MEREK}`;
}
