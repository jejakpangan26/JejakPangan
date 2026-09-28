import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notFound } from '../../lib/errors.js';

// Penyimpanan foto "seolah-olah IPFS" untuk pengembangan.
//
// Sama seperti adapter blockchain simulasi: bentuk input dan outputnya identik
// dengan adapter Pinata, jadi Adhima bisa membangun UI upload foto lengkap
// dengan preview-nya sebelum akun Pinata dibuat. Ganti PINATA_JWT di .env,
// tidak ada kode Frontend maupun Backend yang perlu diubah.
//
// File disimpan di Backend/.uploads/ (gitignored) dan dilayani lewat
// GET /api/v1/files/:cid.
//
// PENTING: ini BUKAN IPFS. Tidak ada jaminan immutability, tidak
// content-addressed secara sungguhan, dan file bisa hilang kalau folder
// terhapus. Setiap response menandainya dengan simulated: true supaya tidak
// ada yang mengira foto pilot sudah benar-benar ter-pin.

// File ini ada di Backend/src/services/ipfs/simulated.js — naik EMPAT tingkat
// untuk sampai ke Backend/. Kurang satu tingkat saja, folder upload dibuat di
// dalam src/ dan lolos dari pola .gitignore, sehingga foto uji ikut ter-commit.
const backendRoot = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));
const uploadDir = join(backendRoot, '.uploads');

export const mode = 'simulated';

// CID palsu dibuat dari isi file, jadi file yang sama selalu menghasilkan CID
// yang sama -- meniru sifat content-addressed IPFS yang sesungguhnya.
function fakeCid(buffer) {
  const digest = createHash('sha256').update(buffer).digest('hex');
  return `bafysim${digest.slice(0, 45)}`;
}

export async function pinFile(buffer, { filename, mimeType } = {}) {
  await mkdir(uploadDir, { recursive: true });
  const cid = fakeCid(buffer);

  await writeFile(join(uploadDir, cid), buffer);
  await writeFile(
    join(uploadDir, `${cid}.meta.json`),
    JSON.stringify({ filename, mimeType, size: buffer.length, pinnedAt: new Date().toISOString() }, null, 2)
  );

  return { cid, size: buffer.length, simulated: true };
}

export async function pinJson(content, { name } = {}) {
  const buffer = Buffer.from(JSON.stringify(content), 'utf8');
  const hasil = await pinFile(buffer, { filename: `${name || 'metadata'}.json`, mimeType: 'application/json' });
  return { cid: hasil.cid, size: hasil.size, simulated: true };
}

export async function readFileByCid(cid) {
  // CID dipakai sebagai nama file: tolak apa pun selain karakter CID supaya
  // tidak bisa dipakai membaca file lain lewat '../'.
  if (!/^[a-zA-Z0-9]+$/.test(cid)) {
    throw notFound(`File dengan CID ${cid} tidak ditemukan di penyimpanan simulasi`);
  }
  try {
    const [data, metaRaw] = await Promise.all([
      readFile(join(uploadDir, cid)),
      readFile(join(uploadDir, `${cid}.meta.json`), 'utf8').catch(() => '{}'),
    ]);
    return { data, meta: JSON.parse(metaRaw) };
  } catch {
    throw notFound(`File dengan CID ${cid} tidak ditemukan di penyimpanan simulasi`);
  }
}

// Di mode simulasi, file dilayani server ini sendiri. Frontend HARUS memakai
// URL yang dikembalikan API, bukan menyusunnya sendiri dari CID -- supaya
// perpindahan ke Pinata nanti tidak menuntut perubahan di Frontend.
export function gatewayUrl(cid, baseUrl = '') {
  return `${baseUrl}/api/v1/files/${cid}`;
}
