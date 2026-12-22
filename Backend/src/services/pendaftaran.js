import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { conflict } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { phoneSchema, pinSchema } from '../auth/providers/phonePin.js';
import { buktikanWallet } from '../auth/providers/wallet.js';

// Pendaftaran mandiri Admin Pabrik (keputusan Hans, 22 Desember 2026).
// Akun dibuat berstatus 'pending' dan baru bisa dipakai masuk setelah
// disetujui Admin JejakPangan (PATCH /users/:id/review). Hanya peran
// mill_operator yang bisa didaftarkan dengan cara ini.

const dataPabrik = {
  name: z.string().trim().min(1, 'Nama wajib diisi').max(255),
  millName: z.string().trim().min(2, 'Nama penggilingan wajib diisi').max(255),
  regency: z.string().trim().min(2, 'Kabupaten/kota wajib diisi').max(100),
};

const skemaHp = z.object({ ...dataPabrik, phone: phoneSchema, pin: pinSchema });
const skemaWallet = z.object({
  ...dataPabrik,
  nonce: z.string().min(8).max(128),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/, 'Tanda tangan tidak valid'),
});

const bentukPendaftaran = (u) => ({
  id: u.id,
  name: u.name,
  millName: u.mill_name,
  regency: u.regency,
  status: u.status,
  loginMethod: u.phone ? 'phone_pin' : 'wallet',
});

// Identitas (nomor HP atau wallet) yang sudah dipakai akun lain ditolak.
// Pengecualian: pendaftaran yang pernah DITOLAK boleh diajukan ulang dengan
// identitas yang sama; datanya diganti dan statusnya kembali 'pending'.
async function simpan({ kolom, nilai, data, pinHash = null }) {
  const { rows: ada } = await query(`SELECT id, status FROM users WHERE ${kolom} = $1 LIMIT 1`, [nilai]);
  const label = kolom === 'phone' ? 'Nomor HP' : 'Wallet';

  if (ada[0] && ada[0].status !== 'rejected') {
    throw conflict(
      ada[0].status === 'pending'
        ? `${label} ini sudah mendaftar dan masih menunggu persetujuan Admin JejakPangan.`
        : `${label} ini sudah terdaftar. Silakan masuk.`
    );
  }

  if (ada[0]) {
    const { rows } = await query(
      `UPDATE users SET name = $2, mill_name = $3, regency = $4, pin_hash = coalesce($5, pin_hash),
              status = 'pending', is_active = TRUE, reviewed_by = NULL, reviewed_at = NULL, review_note = NULL
        WHERE id = $1 RETURNING *`,
      [ada[0].id, data.name, data.millName, data.regency, pinHash]
    );
    return bentukPendaftaran(rows[0]);
  }

  const { rows } = await query(
    `INSERT INTO users (name, role, ${kolom}, pin_hash, mill_name, regency, status, display_consent)
     VALUES ($1, 'mill_operator', $2, $3, $4, $5, 'pending', FALSE) RETURNING *`,
    [data.name, nilai, pinHash, data.millName, data.regency]
  ).catch((err) => {
    // Dua pendaftaran bersamaan dengan identitas yang sama.
    if (err.code === '23505') throw conflict(`${label} ini sudah terdaftar.`);
    throw err;
  });
  return bentukPendaftaran(rows[0]);
}

export async function daftarDenganHp(body) {
  const d = parseOrThrow(skemaHp, body);
  const pinHash = await bcrypt.hash(d.pin, 10);
  return simpan({ kolom: 'phone', nilai: d.phone, data: d, pinHash });
}

// Wallet dibuktikan dulu lewat tantangan + tanda tangan yang sama dengan
// login (POST /auth/wallet/challenge), supaya tidak ada yang bisa
// mendaftarkan wallet milik orang lain.
export async function daftarDenganWallet(body) {
  const d = parseOrThrow(skemaWallet, body);
  const alamat = await buktikanWallet({ nonce: d.nonce, signature: d.signature });
  return simpan({ kolom: 'wallet_address', nilai: alamat, data: d });
}
