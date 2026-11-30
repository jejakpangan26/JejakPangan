// Judul tab browser per rute (App.jsx). Dicocokkan berurutan, yang pertama
// cocok dipakai; jadi rute yang lebih spesifik ditulis lebih dulu.
export const JUDUL_UTAMA = 'JejakPangan — Jejak Beras Terverifikasi Blockchain';

const MEREK = 'JejakPangan';

const DAFTAR = [
  [/^\/$/, null],
  [/^\/login\/?$/, 'Masuk'],
  [/^\/verify\/[^/]+/, 'Verifikasi Beras'],
  [/^\/pindai\/?$/, 'Pindai QR Beras'],
  [/^\/distributor/, 'Batch Distributor'],
  [/^\/pabrik\/batch\/baru/, 'Batch Baru'],
  [/^\/pabrik\/batch\/[^/]+/, 'Detail Batch'],
  [/^\/pabrik\/batch/, 'Daftar Batch'],
  [/^\/pabrik\/petani\/baru/, 'Tambah Petani'],
  [/^\/pabrik\/petani\/[^/]+/, 'Ubah Petani'],
  [/^\/pabrik\/petani/, 'Daftar Petani'],
  [/^\/pabrik/, 'Antrean Pabrik'],
  [/^\/dashboard\/batch\/[^/]+/, 'Detail Batch'],
  [/^\/dashboard\/batch/, 'Manajemen Batch'],
  [/^\/dashboard\/iot/, 'Monitoring IoT'],
  [/^\/dashboard\/pengguna/, 'Pengguna'],
  [/^\/dashboard/, 'Ringkasan'],
];

export function judulHalaman(pathname) {
  for (const [pola, nama] of DAFTAR) {
    if (pola.test(pathname)) return nama ? `${nama} · ${MEREK}` : JUDUL_UTAMA;
  }
  return `Halaman tidak ditemukan · ${MEREK}`;
}
