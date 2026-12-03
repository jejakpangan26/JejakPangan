import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Penjaga: setiap endpoint API (method + path) harus dipanggil minimal sekali
// oleh test. Endpoint baru tanpa test membuat CI gagal di sini, dengan nama
// endpoint yang perlu diuji. Cukup membaca berkas; tidak butuh database.

const akar = fileURLToPath(new URL('..', import.meta.url));
const METHOD = '(get|post|put|patch|delete)';

function berkas(dir, akhiran) {
  return readdirSync(join(akar, dir), { recursive: true })
    .filter((f) => f.endsWith(akhiran))
    .map((f) => readFileSync(join(akar, dir, f), 'utf8'));
}

function daftarRute() {
  const rute = new Set();
  const pola = new RegExp(String.raw`\w+Router\.${METHOD}\(\s*'([^']+)'`, 'g');
  for (const isi of berkas('src/routes', '.js')) {
    for (const [, method, path] of isi.matchAll(pola)) rute.add(`${method.toUpperCase()} ${path}`);
  }
  return [...rute];
}

function daftarPanggilan() {
  const pola = new RegExp(String.raw`\.${METHOD}\(\s*[\`']/api/v1([^\`'?]*)`, 'g');
  const hasil = [];
  for (const isi of berkas('test', '.js')) {
    for (const [, method, path] of isi.matchAll(pola)) {
      hasil.push({ method: method.toUpperCase(), path: path.replace(/\$\{[^}]+\}/g, 'X') });
    }
  }
  return hasil;
}

// "/batches/:id/photos" -> cocok dengan "/batches/X/photos" maupun "/batches/123/photos".
const keRegex = (path) => new RegExp(`^${path.replace(/:[A-Za-z]+/g, '[^/]+')}/?$`);

describe('cakupan endpoint', () => {
  const rute = daftarRute();
  const panggilan = daftarPanggilan();

  it('pemindai menemukan rute dan panggilan (bukan nol karena pola rusak)', () => {
    expect(rute.length).toBeGreaterThan(40);
    expect(panggilan.length).toBeGreaterThan(40);
  });

  it('setiap endpoint dipanggil minimal satu test', () => {
    const belum = rute.filter((r) => {
      const [method, path] = r.split(' ');
      const re = keRegex(path);
      return !panggilan.some((p) => p.method === method && re.test(p.path));
    });
    expect(belum, `Endpoint tanpa test:\n  ${belum.join('\n  ')}`).toEqual([]);
  });
});
