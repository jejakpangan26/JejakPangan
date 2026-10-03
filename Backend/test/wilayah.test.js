import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { cariKabKotaOffline, cariWilayah, petakanAlamatOsm } from '../src/services/wilayah.js';

// Sampel `address` diambil dari jawaban Nominatim sungguhan (Okt 2026). Kunci
// kecamatan berbeda-beda per daerah -- test ini mengunci urutan prioritasnya.
describe('petakanAlamatOsm', () => {
  it('kabupaten: county + town (Sidoarjo)', () => {
    expect(
      petakanAlamatOsm({ village: 'Sidokumpul', town: 'Sidoarjo', county: 'Sidoarjo', state: 'Jawa Timur' })
    ).toEqual({ provinsi: 'Jawa Timur', kabKota: 'Kabupaten Sidoarjo', kecamatan: 'Sidoarjo', kelDesa: 'Sidokumpul' });
  });

  it('kabupaten: kecamatan sebagai municipality (Klaten)', () => {
    expect(
      petakanAlamatOsm({ village: 'Mlese', municipality: 'Ceper', county: 'Klaten', state: 'Jawa Tengah' })
    ).toMatchObject({ kabKota: 'Kabupaten Klaten', kecamatan: 'Ceper', kelDesa: 'Mlese' });
  });

  it('kota: kecamatan sebagai district, kelurahan sebagai suburb (Bandung)', () => {
    expect(
      petakanAlamatOsm({ suburb: 'Babakan Ciamis', district: 'Sumur Bandung', city: 'Kota Bandung', state: 'Jawa Barat' })
    ).toMatchObject({ kabKota: 'Kota Bandung', kecamatan: 'Sumur Bandung', kelDesa: 'Babakan Ciamis' });
  });

  it('city_district didahulukan dari district yang salah (Yogyakarta)', () => {
    expect(
      petakanAlamatOsm({
        village: 'Ngampilan',
        city_district: 'Ngampilan',
        city: 'Kota Yogyakarta',
        district: 'Depok',
        state: 'Daerah Istimewa Yogyakarta',
      })
    ).toMatchObject({ kabKota: 'Kota Yogyakarta', kecamatan: 'Ngampilan' });
  });

  it('nama kota tanpa awalan diberi "Kota"; city di bawah county tidak dianggap kab/kota', () => {
    expect(petakanAlamatOsm({ city: 'Tangerang Selatan' }).kabKota).toBe('Kota Tangerang Selatan');
    expect(petakanAlamatOsm({ city: 'Tanjangrono', county: 'Mojokerto' })).toMatchObject({
      kabKota: 'Kabupaten Mojokerto',
      kecamatan: null,
      kelDesa: null,
    });
  });

  it('awalan "Batas" pada nama desa dibuang', () => {
    expect(petakanAlamatOsm({ village: 'Batas Desa Barabali' }).kelDesa).toBe('Desa Barabali');
  });

  it('address kosong menghasilkan semua null', () => {
    expect(petakanAlamatOsm(undefined)).toEqual({ provinsi: null, kabKota: null, kecamatan: null, kelDesa: null });
  });
});

describe('cadangan kab/kota offline', () => {
  it('menemukan kabupaten dan kota yang bernama sama', async () => {
    await expect(cariKabKotaOffline(-7.4478, 112.7183)).resolves.toEqual({
      provinsi: 'Jawa Timur',
      kabKota: 'Kabupaten Sidoarjo',
    });
    await expect(cariKabKotaOffline(-6.9147, 107.6098)).resolves.toMatchObject({ kabKota: 'Kota Bandung' });
  });

  it('titik di laut tidak cocok dengan kab/kota mana pun', async () => {
    await expect(cariKabKotaOffline(-5.0, 110.0)).resolves.toBeNull();
  });

  it('Nominatim mati (GEOCODER_URL kosong) -> kab/kota tetap terisi', async () => {
    await expect(cariWilayah(-7.4478, 112.7183)).resolves.toEqual({
      provinsi: 'Jawa Timur',
      kabKota: 'Kabupaten Sidoarjo',
      kecamatan: null,
      kelDesa: null,
      sumber: 'gadm',
    });
  });
});

describe('GET /api/v1/geo/wilayah', () => {
  it('menolak request tanpa token', async () => {
    const res = await request(createApp()).get('/api/v1/geo/wilayah?lat=-7.4&lng=112.7');
    expect(res.status).toBe(401);
  });
});
