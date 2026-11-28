import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bacaCommit, versi } from '../src/lib/versi.js';

const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const folder = [];

function gitPalsu(isi) {
  const dir = mkdtempSync(join(tmpdir(), 'git-palsu-'));
  folder.push(dir);
  for (const [nama, teks] of Object.entries(isi)) {
    mkdirSync(join(dir, nama, '..'), { recursive: true });
    writeFileSync(join(dir, nama), teks);
  }
  return dir;
}

afterEach(() => {
  while (folder.length) rmSync(folder.pop(), { recursive: true, force: true });
});

describe('bacaCommit', () => {
  it('branch biasa: HEAD menunjuk ref yang berisi SHA', () => {
    const dir = gitPalsu({ HEAD: 'ref: refs/heads/production\n', 'refs/heads/production': `${SHA_A}\n` });
    expect(bacaCommit(dir, {})).toBe(SHA_A);
  });

  it('ref yang sudah dikemas di packed-refs', () => {
    const dir = gitPalsu({ HEAD: 'ref: refs/heads/production\n', 'packed-refs': `# pack-refs with: peeled\n${SHA_B} refs/heads/production\n` });
    expect(bacaCommit(dir, {})).toBe(SHA_B);
  });

  it('HEAD lepas berisi SHA langsung', () => {
    expect(bacaCommit(gitPalsu({ HEAD: `${SHA_A}\n` }), {})).toBe(SHA_A);
  });

  it('GIT_COMMIT didahulukan, tapi hanya bila berbentuk SHA', () => {
    const dir = gitPalsu({ HEAD: `${SHA_A}\n` });
    expect(bacaCommit(dir, { GIT_COMMIT: SHA_B })).toBe(SHA_B);
    expect(bacaCommit(dir, { GIT_COMMIT: 'bukan-sha' })).toBe(SHA_A);
  });

  it('tanpa folder .git (mis. hosting tanpa clone) hasilnya null, bukan galat', () => {
    expect(bacaCommit(join(tmpdir(), 'tidak-ada-git-di-sini'), {})).toBeNull();
  });
});

describe('versi', () => {
  it('waktu mulai proses selalu ada; commit berupa SHA atau null', () => {
    expect(new Date(versi.startedAt).toString()).not.toBe('Invalid Date');
    expect(versi.commit === null || /^[0-9a-f]{40}/.test(versi.commit)).toBe(true);
  });
});
