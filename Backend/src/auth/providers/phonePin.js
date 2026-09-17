import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../db/pool.js';
import { badRequest, unauthorized } from '../../lib/errors.js';

// Identitas berbasis nomor HP + PIN 6 digit, sesuai PRD F-01.
// Custodial: backend yang menandatangani transaksi atas nama petani.

export const id = 'phone_pin';

const credentialsSchema = z.object({
  phone: z.string().regex(/^0\d{8,14}$/, 'Nomor HP harus diawali 0 dan terdiri dari 9-15 digit'),
  pin: z.string().regex(/^\d{6}$/, 'PIN harus tepat 6 digit angka'),
});

export function parseCredentials(body) {
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('Data login tidak valid', parsed.error.issues.map((i) => i.message));
  }
  return parsed.data;
}

export async function authenticate({ phone, pin }) {
  const { rows } = await query(
    `SELECT id, name, role, pin_hash, is_active FROM users WHERE phone = $1 LIMIT 1`,
    [phone]
  );

  const user = rows[0];

  // Tetap jalankan bcrypt walau user tidak ada, supaya waktu respons tidak
  // membocorkan nomor HP mana yang terdaftar.
  const hash = user?.pin_hash ?? '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
  const pinValid = await bcrypt.compare(pin, hash);

  if (!user || !pinValid) {
    throw unauthorized('Nomor HP atau PIN salah');
  }

  if (!user.is_active) {
    throw unauthorized('Akun dinonaktifkan. Hubungi admin JejakPangan.');
  }

  return { userId: user.id, role: user.role, name: user.name };
}
