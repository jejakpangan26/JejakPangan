// Mengaktifkan hook git tim (.githooks/) di salinan repo ini. Dipanggil otomatis
// oleh `npm install` lewat script "prepare" di package.json root, jadi anggota
// tim tidak perlu melakukan apa-apa.
//
// Tidak boleh pernah menggagalkan install. Di CI dan di hosting (tanpa folder
// .git) skrip ini diam saja, dan galat apa pun diabaikan.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const DIR_HOOK = '.githooks';

function pasang() {
  if (process.env.CI) return; // GitHub Actions dan CI lain
  if (!existsSync('.git') || !existsSync(DIR_HOOK)) return; // bukan clone git, mis. hosting

  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let sekarang = '';
  try {
    sekarang = git('config', '--get', 'core.hooksPath');
  } catch {
    // belum diatur
  }
  if (sekarang === DIR_HOOK) return;
  if (sekarang) {
    console.log(`[hook] core.hooksPath sudah diatur ke "${sekarang}"; hook tim (${DIR_HOOK}) tidak dipasang.`);
    return;
  }
  git('config', 'core.hooksPath', DIR_HOOK);
  console.log(`[hook] Pemeriksaan sebelum push aktif (${DIR_HOOK}/pre-push). Darurat: git push --no-verify`);
}

try {
  pasang();
} catch {
  // Jangan pernah menggagalkan npm install.
}
