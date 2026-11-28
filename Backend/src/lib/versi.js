import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Versi yang sedang berjalan, ditampilkan di GET /health. Job Deploy
// (.github/workflows/cicd.yml) memakainya untuk memastikan Hostinger benar-benar
// sudah menjalankan commit yang baru di-deploy, bukan versi lama yang masih sehat.

const ROOT_REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

// Commit dari env GIT_COMMIT, atau dibaca langsung dari folder .git hasil clone
// Hostinger tanpa butuh program git. null bila tidak bisa diketahui.
export function bacaCommit(dirGit = join(ROOT_REPO, '.git'), env = process.env) {
  if (env.GIT_COMMIT && SHA.test(env.GIT_COMMIT)) return env.GIT_COMMIT;
  try {
    const head = readFileSync(join(dirGit, 'HEAD'), 'utf8').trim();
    if (!head.startsWith('ref: ')) return SHA.test(head) ? head : null; // HEAD lepas
    const ref = head.slice('ref: '.length);
    try {
      const sha = readFileSync(join(dirGit, ref), 'utf8').trim();
      if (SHA.test(sha)) return sha;
    } catch {
      // ref bisa tersimpan di packed-refs
    }
    const baris = readFileSync(join(dirGit, 'packed-refs'), 'utf8')
      .split('\n')
      .find((b) => b.trim().endsWith(` ${ref}`));
    const sha = baris?.split(' ')[0];
    return sha && SHA.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

// Dibaca sekali saat proses menyala: deploy baru = proses baru.
export const versi = Object.freeze({ commit: bacaCommit(), startedAt: new Date().toISOString() });
