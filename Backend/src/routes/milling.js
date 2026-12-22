import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { baseUrl, periksaFoto, unggahFoto } from '../lib/upload.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ipfs } from '../services/ipfs/index.js';
import { bentukBatch } from '../services/batches.js';
import { queueSnapshot } from '../services/milling.js';
import { JENIS_GILING, MESIN_IDS, pindahkanAlat } from '../services/mesin.js';
import { mqttStatus } from '../services/mqtt.js';

export const millingRouter = Router();

// Layar Admin Pabrik: tiap mesin (pemutihan / tanpa pemutihan) dengan batch
// yang sedang digiling (dan instruksi untuk operator) serta antreannya, plus
// posisi RiceGrader. Frontend cukup polling endpoint ini -- "Info Mulai
// Giling" di sequence diagram v1.2 muncul di sini.
millingRouter.get('/milling/queue', requireAuth, requireRole('mill_operator', 'admin'), async (req, res) => {
  const s = await queueSnapshot();
  const base = baseUrl(req);
  const bentuk = (row, extra = {}) => ({ ...bentukBatch(row, { role: req.user.role, baseUrl: base }), ...extra });

  // Mesin dipakai bersama, tapi Admin Pabrik hanya melihat batch miliknya.
  // Batch operator lain yang sedang digiling hanya dikabarkan "mesin dipakai",
  // tanpa isinya. Posisi antrean tetap posisi di mesin (dihitung dari semua batch).
  const milik = (row) => req.user.role !== 'mill_operator' || row.registered_by === req.user.id;

  const machines = s.machines.map((m) => {
    let active = null;
    if (m.active && milik(m.active.row)) {
      active = bentuk(m.active.row, {
        readingsCount: m.active.readingsCount,
        lastReadingAt: m.active.lastReadingAt,
        instruction: m.active.instruction,
      });
    } else if (m.active) {
      active = { milikOperatorLain: true, status: 'milling', millingStartedAt: m.active.row.milling_started_at };
    }
    return {
      machineId: m.machineId,
      machineLabel: m.machineLabel,
      millingType: m.millingType,
      millingTypeLabel: JENIS_GILING[m.millingType].label,
      // RiceGrader sedang terpasang di mesin ini: hasilnya masuk ke batch aktif di sini.
      hasSensor: s.alat.machineId === m.machineId,
      active,
      queued: m.queued
        .map((row, i) => ({ row, posisi: i + 1 }))
        .filter(({ row }) => milik(row))
        .map(({ row, posisi }) => bentuk(row, { queuePosition: posisi })),
    };
  });

  return ok(res, {
    deviceId: s.deviceId,
    device: { ...s.device, mqtt: mqttStatus() },
    sensorPosition: s.alat,
    machines,
  });
});

// Admin Pabrik menandai RiceGrader sedang dipasang di mesin mana. Hasil alat
// berikutnya masuk ke batch yang sedang digiling di mesin itu.
const skemaPosisi = z.object({ machineId: z.enum(MESIN_IDS, { message: 'Pilih mesin pemutihan atau tanpa pemutihan' }) });

millingRouter.put('/milling/sensor-position', requireAuth, requireRole('mill_operator', 'admin'), async (req, res) => {
  const { machineId } = parseOrThrow(skemaPosisi, req.body);
  const posisi = await pindahkanAlat(machineId, req.user);
  return ok(res, posisi, `RiceGrader dipindah ke ${posisi.machineLabel.toLowerCase()}.`);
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
