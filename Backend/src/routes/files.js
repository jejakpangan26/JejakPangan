import { Router } from 'express';
import { query } from '../db/pool.js';
import { ipfs } from '../services/ipfs/index.js';
import { fetchFromGateway } from '../services/ipfs/pinata.js';
import { readFileByCid } from '../services/ipfs/simulated.js';
import { notFound } from '../lib/errors.js';

export const filesRouter = Router();

// Melayani foto dan metadata batch. Frontend tidak perlu tahu dari mana
// isinya datang, karena selalu memakai URL yang dikembalikan API.
//
// - CID simulasi (bafysim...) dibaca dari Backend/.uploads, di mode apa pun,
//   supaya batch demo lama tetap tampil setelah Pinata diaktifkan.
// - CID sungguhan diambil dari gateway Pinata dengan gateway key di server.
//   Hanya CID yang diunggah backend sendiri (tabel ipfs_files) yang dilayani.
filesRouter.get('/files/:cid', async (req, res) => {
  const { cid } = req.params;
  let data;
  let mimeType;

  if (cid.startsWith('bafysim')) {
    const file = await readFileByCid(cid);
    data = file.data;
    mimeType = file.meta.mimeType;
  } else {
    const tidakAda = notFound(`File dengan CID ${cid} tidak ditemukan`);
    if (ipfs.mode !== 'pinata' || !/^[a-zA-Z0-9]{46,128}$/.test(cid)) throw tidakAda;

    const { rows } = await query(`SELECT mime_type FROM ipfs_files WHERE cid = $1`, [cid]);
    if (!rows[0]) throw tidakAda;
    data = await fetchFromGateway(cid);
    mimeType = rows[0].mime_type;
  }

  res.set('Content-Type', mimeType || 'application/octet-stream');
  // CID berasal dari isi file, jadi isinya tidak akan pernah berubah untuk
  // CID yang sama -- aman di-cache lama.
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  // Isi file tidak pernah dijalankan sebagai halaman, apa pun tipenya.
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  return res.send(data);
});
