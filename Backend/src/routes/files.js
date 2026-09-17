import { Router } from 'express';
import { ipfs } from '../services/ipfs/index.js';
import { readFileByCid } from '../services/ipfs/simulated.js';
import { notFound } from '../lib/errors.js';

export const filesRouter = Router();

// Melayani foto saat IPFS masih dalam mode simulasi. Begitu PINATA_JWT diisi,
// foto dilayani gateway Pinata dan endpoint ini tidak lagi dipakai -- Frontend
// tidak perlu tahu bedanya, karena selalu memakai URL yang dikembalikan API.
filesRouter.get('/files/:cid', async (req, res) => {
  if (ipfs.mode !== 'simulated') {
    throw notFound('Endpoint ini hanya aktif saat penyimpanan foto dalam mode simulasi');
  }

  const { data, meta } = await readFileByCid(req.params.cid);

  res.set('Content-Type', meta.mimeType || 'application/octet-stream');
  // CID berasal dari isi file, jadi isinya tidak akan pernah berubah untuk
  // CID yang sama -- aman di-cache lama.
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  return res.send(data);
});
