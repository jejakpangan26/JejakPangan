import { Router } from 'express';
import { ok } from '../lib/response.js';
import { baseUrl, periksaFoto, unggahFoto } from '../lib/upload.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ipfs } from '../services/ipfs/index.js';
import { bentukBatch } from '../services/batches.js';
import { queueSnapshot } from '../services/milling.js';
import { mqttStatus } from '../services/mqtt.js';

export const millingRouter = Router();

// Layar Admin Pabrik: batch yang sedang digiling (dengan instruksi untuk
// operator) dan antrean berikutnya. Frontend cukup polling endpoint ini --
// "Info Mulai Giling" di sequence diagram v1.2 muncul di sini.
millingRouter.get('/milling/queue', requireAuth, requireRole('mill_operator', 'admin'), async (req, res) => {
  const s = await queueSnapshot();
  const base = baseUrl(req);
  const bentuk = (row, extra = {}) => ({ ...bentukBatch(row, { role: req.user.role, baseUrl: base }), ...extra });

  return ok(res, {
    deviceId: s.deviceId,
    device: { ...s.device, mqtt: mqttStatus() },
    active: s.active
      ? bentuk(s.active.row, {
          readingsCount: s.active.readingsCount,
          lastReadingAt: s.active.lastReadingAt,
          instruction: s.active.instruction,
        })
      : null,
    queued: s.queued.map((row, i) => bentuk(row, { queuePosition: i + 1 })),
  });
});

// PRD §6.2: POST /upload/photo. Unggah satu foto tanpa menempelkannya ke
// batch -- dipakai distributor untuk foto bukti terima/tolak (F-06, F-10),
// lalu CID-nya dikirim sebagai photoCid.
millingRouter.post('/upload/photo', requireAuth, unggahFoto.single('photo'), async (req, res) => {
  const [{ file, mimeType }] = periksaFoto(req.file ? [req.file] : []);
  const pinned = await ipfs.pinFile(file.buffer, { filename: file.originalname, mimeType, uploadedBy: req.user.id });
  return ok(
    res,
    { cid: pinned.cid, url: ipfs.gatewayUrl(pinned.cid, baseUrl(req)), mimeType, sizeBytes: file.size, simulated: pinned.simulated === true },
    'Foto berhasil diunggah',
    201
  );
});
