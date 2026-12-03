// Pasang JWT Pinata baru ke Backend/.env tanpa menyunting .env dengan tangan.
//
//   1. app.pinata.cloud > API Keys > New Key: izin pinFileToIPFS dan
//      pinJSONToIPFS (tambah unpin supaya file uji bisa dihapus). Salin JWT-nya.
//   2. node Backend/scripts/pasang-pinata.mjs           (JWT diambil dari clipboard)
//      node Backend/scripts/pasang-pinata.mjs --stdin   (JWT dari stdin)
//
// JWT diuji ke Pinata (testAuthentication + unggah JSON kecil yang langsung
// dihapus) dan baru ditulis ke PINATA_JWT di Backend/.env bila lolos. JWT tidak
// pernah dicetak. Skrip ini ada karena JWT sebelumnya rusak saat disalin manual
// (beberapa karakter di tengahnya berubah) dan Pinata menolaknya dengan 401.
import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: opsi } = parseArgs({ options: { stdin: { type: 'boolean', default: false } } });
const BERKAS_ENV = fileURLToPath(new URL('../.env', import.meta.url));
const API = 'https://api.pinata.cloud';

const batal = (pesan) => {
  console.error(pesan);
  process.exit(1);
};

function bacaClipboard() {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Raw']]
      : process.platform === 'darwin'
        ? ['pbpaste', []]
        : ['xclip', ['-selection', 'clipboard', '-o']];
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) batal(`Clipboard tidak bisa dibaca lewat ${cmd}. Jalankan dengan --stdin lalu tempel JWT-nya.`);
  return r.stdout ?? '';
}

const mentah = opsi.stdin ? readFileSync(0, 'utf8') : bacaClipboard();
const jwt = mentah.trim().replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '');

// Pinata menampilkan API Key, API Secret, dan JWT berdampingan; mudah tertukar.
if (/^[0-9a-f]{20}$/i.test(jwt)) batal('Yang tersalin adalah API Key (20 karakter), bukan JWT. Salin bagian "JWT" yang panjang (diawali eyJ).');
if (/^[0-9a-f]{64}$/i.test(jwt)) batal('Yang tersalin adalah API Secret, bukan JWT. Salin bagian "JWT" yang panjang (diawali eyJ).');
const bagian = jwt.split('.');
if (!jwt.startsWith('eyJ') || bagian.length !== 3) {
  batal(`Isi clipboard bukan JWT (${jwt.length} karakter, ${bagian.length} bagian). Salin bagian "JWT" dari Pinata, lalu jalankan lagi.`);
}
let isi;
try {
  isi = JSON.parse(Buffer.from(bagian[1], 'base64url').toString('utf8'));
} catch {
  batal('JWT terpotong: bagian tengahnya tidak bisa dibaca. Salin ulang dari Pinata.');
}
if (!isi.scopedKeyKey || !isi.authenticationType) batal('Isi JWT tidak lengkap: kemungkinan berubah saat disalin. Salin ulang dari Pinata.');
if (isi.exp && isi.exp * 1000 < Date.now()) batal('JWT ini sudah kedaluwarsa. Buat key baru di Pinata.');

const H = { Authorization: `Bearer ${jwt}` };
const auth = await fetch(`${API}/data/testAuthentication`, { headers: H, signal: AbortSignal.timeout(15_000) });
if (auth.status === 401) batal('Pinata menolak JWT ini (401). Salin ulang, atau buat key baru.');
// 403 = key valid tapi tidak diizinkan memanggil testAuthentication; uji unggah di bawah yang menentukan.

const unggah = await fetch(`${API}/pinning/pinJSONToIPFS`, {
  method: 'POST',
  headers: { ...H, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    pinataContent: { app: 'jejakpangan', uji: 'pasang-pinata', waktu: new Date().toISOString() },
    pinataMetadata: { name: 'pasang-pinata (boleh dihapus)', keyvalues: { app: 'jejakpangan-uji' } },
    pinataOptions: { cidVersion: 1 },
  }),
  signal: AbortSignal.timeout(30_000),
});
if (!unggah.ok) batal(`Uji unggah ditolak Pinata (HTTP ${unggah.status}). Key butuh izin pinJSONToIPFS dan pinFileToIPFS. JWT tidak dipasang.`);
const { IpfsHash } = await unggah.json();
// CID dari respons dicek dulu sebelum masuk path URL: hanya huruf dan angka
// (CIDv0/v1 base58/base32), supaya tidak bisa membelokkan request ke jalur lain.
if (typeof IpfsHash !== 'string' || !/^[A-Za-z0-9]{10,100}$/.test(IpfsHash)) {
  batal('Pinata mengembalikan CID yang tidak dikenali. JWT tidak dipasang.');
}
const hapus = await fetch(`${API}/pinning/unpin/${encodeURIComponent(IpfsHash)}`, { method: 'DELETE', headers: H, signal: AbortSignal.timeout(15_000) });

// Ganti baris PINATA_JWT (atau tambahkan), pertahankan akhir baris file.
const lama = readFileSync(BERKAS_ENV, 'utf8');
const eol = lama.includes('\r\n') ? '\r\n' : '\n';
let ada = false;
const baris = lama.split(/\r?\n/).map((b) => {
  if (!/^\s*PINATA_JWT\s*=/.test(b)) return b;
  ada = true;
  return `PINATA_JWT=${jwt}`;
});
if (!ada) baris.splice(baris.at(-1) === '' ? baris.length - 1 : baris.length, 0, `PINATA_JWT=${jwt}`);
const sementara = `${BERKAS_ENV}.baru`;
writeFileSync(sementara, baris.join(eol), { mode: 0o600 });
renameSync(sementara, BERKAS_ENV);

console.log('JWT Pinata baru diuji (unggah OK) dan dipasang di Backend/.env.');
if (!hapus.ok) console.log(`Catatan: file uji belum terhapus (HTTP ${hapus.status}); hapus manual di Pinata (nama: pasang-pinata).`);
console.log('Langkah berikutnya: restart Backend, lalu jalankan npm run cek');
