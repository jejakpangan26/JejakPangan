import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';

// Menyajikan hasil build Frontend (Vite) dari proses backend yang sama, untuk
// hosting satu-aplikasi (Hostinger dengan satu website Node.js). Frontend lalu
// memanggil API di origin yang sama: VITE_API_URL=/api/v1.
//
// - File di /assets punya hash di namanya: aman di-cache setahun.
// - index.html tidak di-cache, supaya deploy baru langsung terlihat.
// - Rute React (/login, /verify/:id, ...) jatuh ke index.html.
// - Path /api tidak pernah ditangani di sini: 404 API tetap JSON.
export function pasangFrontend(app, folderDist) {
  const indexHtml = join(folderDist, 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error(`FRONTEND_DIST: ${indexHtml} tidak ditemukan. Jalankan build Frontend dulu.`);
  }

  const folderAset = join(folderDist, 'assets');
  app.use(
    express.static(folderDist, {
      index: false,
      setHeaders(res, path) {
        res.setHeader(
          'Cache-Control',
          path.startsWith(folderAset) ? 'public, max-age=31536000, immutable' : 'no-cache'
        );
      },
    })
  );

  app.get(/^(?!\/api(?:\/|$)).*/, (req, res, next) => {
    if (!req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });
}
