import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../../db/pool.js';
import { badRequest, unauthorized } from '../../lib/errors.js';

// Identitas berbasis nomor HP + PIN 6 digit (PRD F-01 / F-06).
// Dipakai distributor dan Admin Sistem; Admin Pabrik memakai wallet.

export const id = 'phone_pin';

export const phoneSchema = z.string().regex(/^0\d{8,14}$/, 'Nomor HP harus diawali 0 dan terdiri dari 9-15 digit');
export const pinSchema = z.string().regex(/^\d{6}$/, 'PIN harus tepat 6 digit angka');

const credentialsSchema = z.object({ phone: phoneSchema, pin: pinSchema });

export function parseCredentials(body) {
  const parsed = credentialsSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw badRequest(
      'Data login tidak valid',
      parsed.error.issues.map((i) => ({ field: i.path.join('.') || '(root)', message: i.message }))
    );
  }
  return parsed.data;
}

// Hash pengganti untuk nomor yang tidak terdaftar. Dibangkitkan sungguhan
// (bukan string karangan) supaya bcrypt benar-benar menghabiskan waktu yang
// sama -- hash yang formatnya salah membuat compare gagal seketika.
const HASH_PENGGANTI = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);

export async function authenticate({ phone, pin }) {
  const { rows } = await query(
    `SELECT id, name, role, pin_hash, is_active FROM users WHERE phone = $1 LIMIT 1`,
    [phone]
  );

  const user = rows[0];

  // Tetap jalankan bcrypt walau user tidak ada, supaya waktu respons tidak
  // membocorkan nomor HP mana yang terdaftar.
  const pinValid = await bcrypt.compare(pin, user?.pin_hash ?? HASH_PENGGANTI);

  if (!user || !pinValid) {
    throw unauthorized('Nomor HP atau PIN salah');
  }

  if (!user.is_active) {
    throw unauthorized('Akun dinonaktifkan. Hubungi admin JejakPangan.');
  }

  return { userId: user.id, role: user.role, name: user.name, identifier: phone };
}
