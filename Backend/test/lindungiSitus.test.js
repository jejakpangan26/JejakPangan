import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pasangPerlindungan, robotsTxt } from '../src/lib/lindungiSitus.js';

// Laporan QA, QA-01: production tetap melayani /verify untuk konsumen, rute
// internal noindex; staging wajib login dan seluruhnya noindex.

function buatApp(opsi) {
  const app = express();
  pasangPerlindungan(app, opsi);
  app.get(/.*/, (_req, res) => res.send('ok'));
  return app;
}

const basic = (u) => `Basic ${Buffer.from(u).toString('base64')}`;

describe('production', () => {
  const app = buatApp({ staging: false });

  it('/verify tetap terbuka tanpa login dan boleh diindeks', async () => {
    const res = await request(app).get('/verify/69');
    expect(res.status).toBe(200);
    expect(res.headers['x-robots-tag']).toBeUndefined();
  });

  it('rute internal dan API diberi X-Robots-Tag noindex', async () => {
    for (const p of ['/admin/batch', '/pabrik', '/login', '/daftar', '/api/v1/health', '/v/0123456789abcdef']) {
      const res = await request(app).get(p);
      expect(res.headers['x-robots-tag'], p).toBe('noindex, nofollow');
    }
  });

  it('robots.txt menolak rute internal tapi mengizinkan /verify', async () => {
    const res = await request(app).get('/robots.txt');
    expect(res.text).toContain('Disallow: /admin');
    expect(res.text).toContain('Allow: /verify/');
    expect(res.text).not.toMatch(/^Disallow: \/$/m);
  });
});

describe('staging', () => {
  const app = buatApp({ staging: true, basicAuth: 'tim:rahasia-staging' });

  it('tanpa login ditolak 401 dengan tantangan Basic Auth dan noindex', async () => {
    const res = await request(app).get('/verify/69');
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toMatch(/^Basic/);
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('kredensial salah ditolak', async () => {
    const res = await request(app).get('/').set('Authorization', basic('tim:salah'));
    expect(res.status).toBe(401);
  });

  it('kredensial benar diterima, tetap noindex', async () => {
    const res = await request(app).get('/').set('Authorization', basic('tim:rahasia-staging'));
    expect(res.status).toBe(200);
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('health tetap terbuka untuk pengecekan deploy', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
  });

  it('robots.txt staging menolak semua', () => {
    expect(robotsTxt(true)).toBe('User-agent: *\nDisallow: /\n');
  });
});
