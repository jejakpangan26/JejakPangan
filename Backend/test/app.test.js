import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

// Smoke test: memastikan aplikasi bisa di-boot dan kontrak response-nya utuh.
// Sengaja TIDAK butuh Postgres jalan -- /health justru harus tetap menjawab
// saat database mati, karena itulah gunanya endpoint health.
describe('smoke test API', () => {
  it('GET /api/v1/health menjawab dan menyebutkan mode yang sedang aktif', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.error).toBeNull();
    // Mode ini wajib terlihat: jangan sampai ada yang mengira batch sudah
    // on-chain sungguhan padahal masih simulasi.
    expect(res.body.data.chainMode).toBe('simulated');
    expect(res.body.data.authProviders).toEqual(['phone_pin', 'wallet']);
    expect(res.body.data.hashVersion).toBe('2');
    expect(res.body.data.mqtt).toEqual({ enabled: false, connected: false });
  });

  it('respons API tidak boleh di-cache browser atau CDN', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('endpoint tak dikenal tetap memakai envelope yang sama', async () => {
    const res = await request(app).get('/api/v1/tidak-ada');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, data: null });
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('login menolak nomor HP dan PIN yang tidak valid dengan pesan per field', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ phone: '123', pin: 'abc' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'pin', message: 'PIN harus tepat 6 digit angka' }])
    );
  });

  it('JSON rusak dijawab 400, bukan 500', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"phone": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('endpoint ber-JWT menolak request tanpa token', async () => {
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('daftar referensi dropdown tersedia tanpa login', async () => {
    const res = await request(app).get('/api/v1/reference');

    expect(res.status).toBe(200);
    expect(res.body.data.varieties).toContain('IR64');
    expect(res.body.data.qualityClasses.map((c) => c.value)).toEqual([
      'Premium', 'MediumI', 'MediumII', 'CukupBaik', 'Sedang', 'Rendah', 'SangatRendah', 'BelowStandard',
    ]);
  });

  it('gambar boleh dimuat lintas origin (QR dan foto di <img> Frontend)', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });
});
