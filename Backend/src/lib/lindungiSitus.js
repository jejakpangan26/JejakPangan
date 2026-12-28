import { timingSafeEqual } from 'node:crypto';

// Laporan QA, QA-01: perlindungan situs dari mesin pencari dan akses publik.
//
// Production (jejakpangan.com): halaman konsumen tetap terbuka dan boleh
// diindeks (landing, /verify untuk QR yang sudah tercetak, /pindai). Rute
// internal dan API diberi X-Robots-Tag noindex; robots.txt menolaknya juga,
// tetapi header inilah yang dipatuhi crawler yang benar.
//
// Staging (STAGING=true): seluruh situs noindex, robots.txt menolak semua,
// dan wajib HTTP Basic Auth (STAGING_BASIC_AUTH=user:pass), kecuali
// /api/v1/health untuk pengecekan deploy.

// /v/<kode> (halaman dari QR kemasan) publik, tapi tidak boleh muncul di hasil
// pencarian. Sengaja tidak ditulis di robots.txt: crawler yang dilarang masuk
// tidak akan membaca header noindex-nya.
const RUTE_INTERNAL = /^\/(admin|pabrik|distributor|login|daftar|api|v)(\/|$)/;
const NOINDEX = 'noindex, nofollow';

export function robotsTxt(staging) {
  if (staging) return 'User-agent: *\nDisallow: /\n';
  return [
    'User-agent: *',
    'Disallow: /admin',
    'Disallow: /pabrik',
    'Disallow: /distributor',
    'Disallow: /login',
    'Disallow: /daftar',
    'Disallow: /api/',
    'Allow: /verify/',
    '',
  ].join('\n');
}

function samaAman(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function pasangPerlindungan(app, { staging = false, basicAuth = '' } = {}) {
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(robotsTxt(staging));
  });

  app.use((req, res, next) => {
    if (staging || RUTE_INTERNAL.test(req.path)) res.set('X-Robots-Tag', NOINDEX);
    if (!staging || req.path === '/api/v1/health' || req.path === '/robots.txt') return next();

    const [skema, isi] = String(req.get('authorization') ?? '').split(' ');
    const masuk = skema === 'Basic' && isi ? Buffer.from(isi, 'base64').toString('utf8') : '';
    if (masuk && samaAman(masuk, basicAuth)) return next();

    res.set('WWW-Authenticate', 'Basic realm="JejakPangan staging", charset="UTF-8"');
    return res.status(401).type('text/plain').send('Staging JejakPangan: login diperlukan.');
  });
}
