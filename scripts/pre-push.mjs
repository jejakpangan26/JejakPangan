// Pemeriksaan sebelum `git push` (dipanggil .githooks/pre-push).
//
// Menjalankan pemeriksaan cepat yang juga dijalankan CI: ESLint dan unit test
// ketiga workspace. Slither, E2E Cypress, dan SonarQube hanya di CI karena
// butuh Python, browser, atau token. Bila ada yang gagal, push dibatalkan.
//
//   npm run cek:push           jalankan manual, tanpa push
//   git push --no-verify       lewati sekali saja (darurat); CI tetap memeriksa
//
// Branch protection GitHub tidak tersedia untuk repo privat di paket gratis,
// jadi pemeriksaan ini yang menahan kode rusak sebelum sampai ke GitHub.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const LANGKAH = [
  ['ESLint (Frontend + Backend)', 'npm run lint'],
  ['Unit test Frontend (Vitest)', 'npm run test --workspace Frontend'],
  ['Unit test Backend (Vitest)', 'npm run test --workspace Backend'],
  ['Unit test smart contract (Hardhat)', 'npm run test --workspace Blockchain'],
];
const BARIS_GALAT = 60;

// Git mengirim ref yang akan di-push lewat stdin, satu per baris:
//   <ref lokal> <sha lokal> <ref remote> <sha remote>
// Bila semua baris adalah penghapusan branch remote (sha lokal nol semua),
// tidak ada kode baru yang perlu diperiksa.
function hanyaMenghapusBranch() {
  if (process.stdin.isTTY) return false; // dijalankan manual dari terminal
  let isi = '';
  try {
    isi = readFileSync(0, 'utf8');
  } catch {
    return false;
  }
  const baris = isi.split('\n').map((b) => b.trim()).filter(Boolean);
  return baris.length > 0 && baris.every((b) => /^0+$/.test(b.split(/\s+/)[1] ?? ''));
}

if (hanyaMenghapusBranch()) process.exit(0);

const detik = (sejak) => ((Date.now() - sejak) / 1000).toFixed(1);
const mulai = Date.now();
console.log('\n[cek sebelum push] Lint dan unit test. Darurat: git push --no-verify\n');

for (const [nama, perintah] of LANGKAH) {
  const t0 = Date.now();
  process.stdout.write(`  ${nama} ... `);
  const hasil = spawnSync(perintah, {
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0' },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (hasil.status !== 0) {
    console.log(`GAGAL (${detik(t0)} dtk)\n`);
    const keluaran = `${hasil.stdout ?? ''}${hasil.stderr ?? ''}`.trimEnd().split('\n');
    console.log(keluaran.slice(-BARIS_GALAT).join('\n'));
    console.log(`\nPush dibatalkan: "${nama}" gagal. Perbaiki, lalu push lagi.`);
    console.log('Ulangi pemeriksaan tanpa push: npm run cek:push');
    console.log('Darurat, lewati sekali (CI di GitHub tetap memeriksa): git push --no-verify\n');
    process.exit(1);
  }
  console.log(`OK (${detik(t0)} dtk)`);
}

console.log(`\n[cek sebelum push] Semua lolos dalam ${detik(mulai)} detik. Push dilanjutkan.\n`);
