import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';

// Identitas berbasis wallet (connect wallet di landing page).
//
// Belum aktif. Rekomendasi di butir no.01 dokumen review: jalur ini dipakai
// untuk admin/auditor saja, sementara petani dan distributor tetap HP + PIN --
// karena NFR PRD menuntut form bisa dipakai "petani literasi digital dasar",
// dan seed phrase 12 kata bertentangan langsung dengan itu.
//
// Kalau tim memutuskan sebaliknya, yang perlu dikerjakan hanya file ini:
// `npm install ethers --workspace Backend`, verifikasi signature SIWE terhadap
// nonce, lalu set AUTH_PROVIDER=wallet. Route dan middleware tidak berubah.

export const id = 'wallet';

const credentialsSchema = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Alamat wallet tidak valid'),
  signature: z.string().min(1, 'Signature wajib diisi'),
  nonce: z.string().min(1, 'Nonce wajib diisi'),
});

export function parseCredentials(body) {
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Data login wallet tidak valid', parsed.error.issues.map((i) => i.message));
  }
  return parsed.data;
}

export async function authenticate() {
  throw new Error(
    'Provider wallet belum diimplementasikan. Jalankan dengan AUTH_PROVIDER=phone_pin, ' +
      'atau selesaikan butir no.01 dokumen review lebih dulu.'
  );
}
