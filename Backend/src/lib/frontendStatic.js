import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import express from 'express';

// Menyajikan hasil build Frontend (Vite) dari proses backend yang sama, untuk
// hosting satu-aplikasi (Hostinger dengan satu website Node.js). Frontend lalu
// memanggil API di origin yang sama: VITE_API_URL=/api/v1.
//
// - File di /assets punya hash di namanya: aman di-cache setahun.
// - index.html `no-store`, tanpa ETag/Last-Modified: setiap reload (termasuk
//   reload biasa, bukan Ctrl+Shift+R) selalu mengambil HTML terbaru dari
//   server, dan HTML itu menunjuk ke aset ber-hash versi terbaru. Efeknya sama
//   dengan hard refresh (permintaan Hans, 2026-11-29).
// - File statis lain tanpa hash (favicon, ikon) `no-cache`: boleh disimpan,
//   tapi selalu dicek ulang ke server.
// - Rute React (/login, /verify/:id, ...) jatuh ke index.html.
// - Path /api tidak pernah ditangani di sini: 404 API tetap JSON.
export function pasangFrontend(app, folderDist) {
  const indexHtml = join(folderDist, 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error(`FRONTEND_DIST: ${indexHtml} tidak ditemukan. Jalankan build Frontend dulu.`);
  }

  const folderAset = join(folderDist, 'assets');
  const TANPA_SIMPAN = 'no-store, max-age=0';

  // HTML dikirim lewat res.end, bukan res.sendFile: sendFile Express 5 tetap
  // menambahkan ETag walau dimatikan, dan ETag membuat browser bisa memakai
  // salinan lama (304). File dibaca per request (kecil, ~2 KB), jadi build
  // baru langsung terpakai tanpa restart.
  const kirimHtml = async (_req, res, next) => {
    try {
      const isi = await readFile(indexHtml);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', TANPA_SIMPAN);
      res.end(isi);
    } catch (err) {
      next(err);
    }
  };

  // Didaftarkan sebelum express.static supaya /index.html tidak lewat jalur
  // file statis (yang menambahkan ETag/Last-Modified).
  app.get('/index.html', kirimHtml);

  app.use(
    express.static(folderDist, {
      index: false,
      setHeaders(res, path) {
        if (path.startsWith(folderAset)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  app.get(/^(?!\/api(?:\/|$)).*/, (req, res, next) => {
    if (!req.accepts('html')) return next();
    return kirimHtml(req, res, next);
  });
}
