import { query } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { newFarmerId } from '../lib/ids.js';

// Data petani (PRD v1.2 "koleksi farmers"). Petani tidak punya akun; datanya
// diinput Admin Pabrik saat petani datang membawa batch ("Dapat mendata Petani"
// di diagram v1.2).

const num = (v) => (v === null || v === undefined ? null : Number(v));

export function bentukFarmer(f) {
  return {
    farmerId: f.farmer_id,
    farmerName: f.farmer_name,
    contact: f.contact,
    consentRecorded: f.consent_recorded,
    consentTimestamp: f.consent_timestamp,
    fieldLocation: f.field_lat === null ? null : { lat: num(f.field_lat), lng: num(f.field_lng) },
    regionCode: f.region_code,
    villageName: f.village_name,
    isActive: f.is_active,
    // Operator yang mendata; diisi hanya pada daftar untuk Admin JejakPangan.
    recordedBy: f.pencatat_nama !== undefined ? { name: f.pencatat_nama, millName: f.pencatat_pabrik ?? null } : undefined,
    createdAt: f.created_at,
    updatedAt: f.updated_at,
  };
}

// Admin Pabrik hanya mengakses petani yang ia data sendiri (keputusan Hans,
// 22 Desember 2026); Admin JejakPangan mengakses semua. Petani operator lain
// dijawab "tidak ditemukan" supaya keberadaannya tidak bocor.
export async function ambilFarmer(farmerId, user = null) {
  const { rows } = await query('SELECT * FROM farmers WHERE farmer_id = $1', [farmerId]);
  if (rows.length === 0) throw notFound(`Petani ${farmerId} tidak ditemukan`);
  if (user?.role === 'mill_operator' && rows[0].created_by !== user.id) {
    throw notFound(`Petani ${farmerId} tidak ditemukan`);
  }
  return rows[0];
}

export async function buatFarmer(data, user) {
  // ID acak 40 bit; tabrakan hampir mustahil, tapi kalau terjadi PRIMARY KEY
  // menolaknya dan kita coba lagi dengan ID baru.
  for (let percobaan = 0; percobaan < 3; percobaan += 1) {
    try {
      const { rows } = await query(
        `INSERT INTO farmers (farmer_id, farmer_name, contact, consent_recorded, consent_timestamp,
                              field_lat, field_lng, region_code, village_name, created_by)
         VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() END, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          newFarmerId(),
          data.farmerName,
          data.contact ?? null,
          data.consentRecorded ?? false,
          data.fieldLocation?.lat ?? null,
          data.fieldLocation?.lng ?? null,
          data.regionCode ?? null,
          data.villageName ?? null,
          user.id,
        ]
      );
      return rows[0];
    } catch (err) {
      if (err.code === '23505' && err.constraint === 'farmers_pkey') continue;
      throw err;
    }
  }
  throw new Error('Gagal membuat farmerId unik setelah 3 percobaan');
}

export async function daftarFarmer({ q, includeInactive }, { limit, offset }, user) {
  const syarat = [];
  const nilai = [];
  if (!includeInactive) syarat.push('f.is_active');
  if (user.role === 'mill_operator') {
    nilai.push(user.id);
    syarat.push(`f.created_by = $${nilai.length}`);
  }
  if (q) {
    nilai.push(`%${q.toLowerCase()}%`);
    syarat.push(`(lower(f.farmer_name) LIKE $${nilai.length} OR f.farmer_id ILIKE $${nilai.length} OR lower(coalesce(f.village_name, '')) LIKE $${nilai.length})`);
  }
  const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT f.*, ${user.role === 'admin' ? 'u.name AS pencatat_nama, u.mill_name AS pencatat_pabrik,' : ''}
            count(*) OVER() AS total_baris
       FROM farmers f LEFT JOIN users u ON u.id = f.created_by ${where}
      ORDER BY f.farmer_name LIMIT $${nilai.length + 1} OFFSET $${nilai.length + 2}`,
    [...nilai, limit, offset]
  );
  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;
  return { rows, total };
}

export async function ubahFarmer(farmerId, data, user) {
  await ambilFarmer(farmerId, user);

  // Hanya kolom yang dikirim yang diubah. Waktu consent dicatat saat pertama
  // kali diberikan (tidak ikut bergeser kalau dikirim ulang), dan dikosongkan
  // saat dicabut.
  const set = [];
  const nilai = [farmerId];
  const tambah = (kolom, v) => {
    nilai.push(v);
    set.push(`${kolom} = $${nilai.length}`);
  };

  if (data.farmerName !== undefined) tambah('farmer_name', data.farmerName);
  if (data.contact !== undefined) tambah('contact', data.contact);
  if (data.regionCode !== undefined) tambah('region_code', data.regionCode);
  if (data.villageName !== undefined) tambah('village_name', data.villageName);
  if (data.isActive !== undefined) tambah('is_active', data.isActive);
  if (data.fieldLocation !== undefined) {
    tambah('field_lat', data.fieldLocation?.lat ?? null);
    tambah('field_lng', data.fieldLocation?.lng ?? null);
  }
  if (data.consentRecorded !== undefined) {
    tambah('consent_recorded', data.consentRecorded);
    set.push(`consent_timestamp = CASE WHEN $${nilai.length} THEN coalesce(consent_timestamp, now()) ELSE NULL END`);
  }

  if (set.length === 0) return ambilFarmer(farmerId);

  const { rows } = await query(
    `UPDATE farmers SET ${set.join(', ')}, updated_at = now() WHERE farmer_id = $1 RETURNING *`,
    nilai
  );
  return rows[0];
}
