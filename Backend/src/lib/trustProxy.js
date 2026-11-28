// Nilai TRUST_PROXY untuk app.set('trust proxy', ...).
//
// Di belakang reverse proxy (Hostinger, Nginx), tanpa pengaturan ini req.ip
// selalu IP proxy: pembatas login (routes/auth.js) lalu menghitung semua
// pengunjung sebagai satu IP dan mengunci semua orang setelah 20 percobaan.
//
//   ''      -> false (default, lokal tanpa proxy)
//   'true'  -> true  (percayai semua hop; hanya bila proxy menimpa X-Forwarded-For)
//   'false' -> false
//   '1'     -> 1     (jumlah hop proxy; pilihan aman untuk satu proxy)
//   lainnya -> diteruskan apa adanya (mis. 'loopback', daftar IP/subnet)
export function parseTrustProxy(nilai) {
  const teks = String(nilai ?? '').trim();
  if (teks === '' || teks === 'false') return false;
  if (teks === 'true') return true;
  if (/^\d+$/.test(teks)) return Number(teks);
  return teks;
}
