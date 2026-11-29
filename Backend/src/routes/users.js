import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { isAddress } from 'ethers';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query } from '../db/pool.js';
import { phoneSchema, pinSchema } from '../auth/providers/phonePin.js';

export const usersRouter = Router();

// F-09 "Manajemen pengguna". Tidak ada pendaftaran mandiri: akun Admin
// Pabrik dan distributor dibuat oleh Admin Sistem. Petani tidak punya akun.
const ROLE = ['admin', 'mill_operator', 'distributor'];

const wallet = z
  .string()
  .refine((a) => isAddress(a), 'Alamat wallet tidak valid')
  .transform((a) => a.toLowerCase());

const skemaBuat = z
  .object({
    name: z.string().trim().min(1, 'Nama wajib diisi').max(255),
    role: z.enum(ROLE, { message: `Role harus ${ROLE.join(', ')}` }),
    phone: phoneSchema.nullable().optional(),
    pin: pinSchema.nullable().optional(),
    walletAddress: wallet.nullable().optional(),
  })
  .refine((d) => !d.phone === !d.pin, { message: 'Nomor HP dan PIN harus diisi bersamaan', path: ['pin'] })
  .refine((d) => d.phone || d.walletAddress, { message: 'Isi nomor HP + PIN, atau alamat wallet', path: ['phone'] })
  .refine((d) => d.role !== 'mill_operator' || d.walletAddress, {
    message: 'Admin Pabrik masuk dengan wallet: alamat wallet wajib diisi',
    path: ['walletAddress'],
  });

const skemaUbah = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  isActive: z.boolean().optional(),
  pin: pinSchema.optional(),
  walletAddress: wallet.nullable().optional(),
});

const bentukUser = (u) => ({
  id: u.id,
  name: u.name,
  role: u.role,
  phone: u.phone,
  walletAddress: u.wallet_address,
  isActive: u.is_active,
  createdAt: u.created_at,
  lastLoginAt: u.last_login_at ?? null,
});

function tanganiDuplikat(err) {
  if (err.code === '23505') {
    const kolom = err.constraint?.includes('wallet') ? 'Alamat wallet' : 'Nomor HP';
    throw conflict(`${kolom} sudah dipakai akun lain`);
  }
  throw err;
}

usersRouter.use('/users', requireAuth, requireRole('admin'));

// `q` mencari nama, nomor HP, atau alamat wallet (sebagian, tanpa beda huruf
// besar-kecil). `roleCounts` = jumlah akun per role di seluruh tabel, tidak
// ikut filter, untuk tab peran di halaman Pengguna.
const skemaDaftar = z.object({
  role: z.enum([...ROLE, 'farmer']).optional(),
  q: z.string().trim().max(100).optional(),
});

usersRouter.get('/users', async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const { role, q } = parseOrThrow(skemaDaftar, req.query);
  const { limit, offset } = toOffset(page);

  const nilai = [limit, offset];
  const syarat = [];
  if (role) {
    nilai.push(role);
    syarat.push(`u.role = $${nilai.length}`);
  }
  if (q) {
    // % dan _ dari pengguna dicari apa adanya, bukan sebagai pola LIKE.
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    const n = nilai.length;
    syarat.push(`(u.name ILIKE $${n} OR u.phone ILIKE $${n} OR u.wallet_address ILIKE $${n})`);
  }

  const [{ rows }, perRole] = await Promise.all([
    query(
      `SELECT u.*, (SELECT max(created_at) FROM login_events l WHERE l.user_id = u.id AND l.success) AS last_login_at,
              count(*) OVER() AS total_baris
         FROM users u
        ${syarat.length ? `WHERE ${syarat.join(' AND ')}` : ''}
        ORDER BY u.created_at DESC LIMIT $1 OFFSET $2`,
      nilai
    ),
    query(`SELECT role, count(*)::int AS n FROM users GROUP BY role`),
  ]);
  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;
  const roleCounts = Object.fromEntries(ROLE.map((r) => [r, perRole.rows.find((x) => x.role === r)?.n ?? 0]));
  return ok(res, { items: rows.map(bentukUser), meta: buildMeta(page, total), roleCounts });
});

usersRouter.post('/users', async (req, res) => {
  const d = parseOrThrow(skemaBuat, req.body);
  const pinHash = d.pin ? await bcrypt.hash(d.pin, 10) : null;
  const { rows } = await query(
    `INSERT INTO users (name, role, phone, pin_hash, wallet_address, display_consent)
     VALUES ($1, $2, $3, $4, $5, FALSE) RETURNING *`,
    [d.name, d.role, d.phone ?? null, pinHash, d.walletAddress ?? null]
  ).catch(tanganiDuplikat);
  return ok(res, bentukUser(rows[0]), 'Akun dibuat', 201);
});

usersRouter.patch('/users/:id', async (req, res) => {
  const d = parseOrThrow(skemaUbah, req.body);
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw notFound('Akun tidak ditemukan');
  if (req.params.id === req.user.id && d.isActive === false) {
    throw badRequest('Tidak bisa menonaktifkan akun sendiri');
  }

  const set = [];
  const nilai = [req.params.id];
  const tambah = (kolom, v) => {
    nilai.push(v);
    set.push(`${kolom} = $${nilai.length}`);
  };
  if (d.name !== undefined) tambah('name', d.name);
  if (d.isActive !== undefined) tambah('is_active', d.isActive);
  if (d.walletAddress !== undefined) tambah('wallet_address', d.walletAddress);
  if (d.pin !== undefined) tambah('pin_hash', await bcrypt.hash(d.pin, 10));
  if (set.length === 0) throw badRequest('Tidak ada yang diubah');

  const { rows } = await query(`UPDATE users SET ${set.join(', ')} WHERE id = $1 RETURNING *`, nilai).catch(tanganiDuplikat);
  if (rows.length === 0) throw notFound('Akun tidak ditemukan');
  return ok(res, bentukUser(rows[0]), 'Akun diperbarui');
});

// F-09: log aktivitas login (audit trail).
usersRouter.get('/users/:id/logins', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw notFound('Akun tidak ditemukan');
  const page = parseOrThrow(paginationSchema, req.query);
  const { limit, offset } = toOffset(page);
  const { rows } = await query(
    `SELECT *, count(*) OVER() AS total_baris FROM login_events
      WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [req.params.id, limit, offset]
  );
  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;
  return ok(res, {
    items: rows.map((l) => ({
      method: l.method,
      success: l.success,
      ip: l.ip,
      userAgent: l.user_agent,
      createdAt: l.created_at,
    })),
    meta: buildMeta(page, total),
  });
});
