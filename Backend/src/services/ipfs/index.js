import { config } from '../../config.js';
import { query } from '../../db/pool.js';
import * as pinata from './pinata.js';
import * as simulated from './simulated.js';

// Pinata dipakai begitu PINATA_JWT diisi; sebelum itu jatuh ke simulasi.
// Tidak ada sakelar terpisah yang harus diingat -- mengisi kredensial sudah
// cukup menjadi sinyal bahwa kita siap memakai IPFS sungguhan.
const adapter = config.PINATA_JWT ? pinata : simulated;

// Setiap CID yang diunggah dicatat di ipfs_files: GET /files/:cid hanya
// melayani CID dari daftar ini (lihat migrasi 005).
async function catat(cid, { mimeType, size, kind, uploadedBy }) {
  await query(
    `INSERT INTO ipfs_files (cid, mime_type, size_bytes, kind, uploaded_by)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (cid) DO NOTHING`,
    [cid, mimeType, size ?? null, kind, uploadedBy ?? null]
  );
}

export const ipfs = {
  ...adapter,

  /** opsi: { filename, mimeType, uploadedBy } -- uploadedBy = id user pengunggah. */
  async pinFile(buffer, opsi = {}) {
    const hasil = await adapter.pinFile(buffer, opsi);
    await catat(hasil.cid, {
      mimeType: opsi.mimeType || 'application/octet-stream',
      size: hasil.size,
      kind: 'photo',
      uploadedBy: opsi.uploadedBy,
    });
    return hasil;
  },

  async pinJson(content, opsi = {}) {
    const hasil = await adapter.pinJson(content, opsi);
    await catat(hasil.cid, { mimeType: 'application/json', size: hasil.size, kind: 'metadata' });
    return hasil;
  },
};

export const ipfsMode = ipfs.mode;
