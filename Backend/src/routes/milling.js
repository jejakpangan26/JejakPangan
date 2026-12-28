import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { baseUrl, periksaFoto, unggahFoto } from '../lib/upload.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ipfs } from '../services/ipfs/index.js';
import { bentukBatch } from '../services/batches.js';
import { queueSnapshot, terbitkanSasaran } from '../services/milling.js';
import { bentukSasaran, JENIS_GILING, MESIN_IDS, pilihBatchDiukur } from '../services/mesin.js';
import { mqttStatus } from '../services/mqtt.js';

export const millingRouter = Router();

// Layar Admin Pabrik: tiap mesin (pemutihan / tanpa pemutihan) dengan batch
// yang sedang digiling (dan instruksi untuk operator) serta antreannya, plus
// batch yang sedang diukur RiceGrader. Frontend cukup polling endpoint ini -- "Info Mulai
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
      // Hasil RiceGrader berikutnya masuk ke batch aktif di mesin ini.
      hasSensor: s.alat.batch?.device_id === m.machineId,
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
    sensorPosition: bentukSasaran(s.alat),
    machines,
  });
});

// Hanya perlu saat dua mesin menggiling bersamaan (sensorPosition.needsChoice):
// Admin Pabrik memilih batch di mesin mana yang sedang diukur RiceGrader.
const skemaPosisi = z.object({ machineId: z.enum(MESIN_IDS, { message: 'Pilih mesin pemutihan atau tanpa pemutihan' }) });

millingRouter.put('/milling/sensor-position', requireAuth, requireRole('mill_operator', 'admin'), async (req, res) => {
  const { machineId } = parseOrThrow(skemaPosisi, req.body);
  const sasaran = bentukSasaran(await pilihBatchDiukur(machineId, req.user));
  await terbitkanSasaran();
  return ok(res, sasaran, `Hasil RiceGrader berikutnya masuk ke batch di ${(sasaran.machineLabel ?? 'mesin terpilih').toLowerCase()}.`);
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
