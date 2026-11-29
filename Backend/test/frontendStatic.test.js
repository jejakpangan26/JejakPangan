import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pasangFrontend } from '../src/lib/frontendStatic.js';

let folder;
let app;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'jp-dist-'));
  mkdirSync(join(folder, 'assets'));
  writeFileSync(join(folder, 'index.html'), '<!doctype html><title>JP</title>');
  writeFileSync(join(folder, 'assets', 'app-abc123.js'), 'console.log(1)');
  writeFileSync(join(folder, 'favicon.ico'), 'ico');

  app = express();
  app.get('/api/v1/ping', (_req, res) => res.json({ ok: true }));
  pasangFrontend(app, folder);
  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
});

afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe('pasangFrontend', () => {
  it('rute React jatuh ke index.html tanpa cache sama sekali (reload = hard refresh)', async () => {
    for (const path of ['/', '/login']) {
      const res = await request(app).get(path).set('Accept', 'text/html');
      expect(res.status).toBe(200);
      expect(res.text).toContain('<title>JP</title>');
      expect(res.headers['cache-control']).toBe('no-store, max-age=0');
      // Tanpa validator, browser tidak bisa mendapat 304 dari cache.
      expect(res.headers.etag).toBeUndefined();
      expect(res.headers['last-modified']).toBeUndefined();
    }
  });

  it('index.html yang diminta langsung juga no-store', async () => {
    const res = await request(app).get('/index.html');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store, max-age=0');
  });

  it('aset ber-hash di-cache lama', async () => {
    const res = await request(app).get('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('file statis lain disajikan apa adanya', async () => {
    const res = await request(app).get('/favicon.ico');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('API tetap dilayani API, dan 404 API tetap JSON', async () => {
    expect((await request(app).get('/api/v1/ping')).body).toEqual({ ok: true });
    const res = await request(app).get('/api/v1/tidak-ada').set('Accept', 'text/html');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'NOT_FOUND' });
  });

  it('gagal jelas bila build Frontend belum ada', () => {
    expect(() => pasangFrontend(express(), join(folder, 'tidak-ada'))).toThrow(/FRONTEND_DIST/);
  });
});
