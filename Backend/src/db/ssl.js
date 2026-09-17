import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Satu tempat untuk menentukan konfigurasi TLS koneksi database. Dipakai oleh
// src/config.js, db/migrate.mjs, dan db/seed.mjs -- sengaja tidak bergantung
// pada config.js, supaya skrip migrasi bisa jalan hanya dengan DATABASE_URL
// tanpa menuntut JWT_SECRET dan kawan-kawan ikut terisi.

// File ini ada di Backend/src/db/ssl.js -- naik tiga tingkat untuk sampai ke Backend/.
const backendRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const caPath = join(backendRoot, 'certs', 'supabase-prod-ca-2021.crt');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

let cachedCa = null;
function supabaseCa() {
  if (cachedCa === null) {
    try {
      cachedCa = readFileSync(caPath, 'utf8');
    } catch {
      cachedCa = false;
    }
  }
  return cachedCa;
}

/**
 * @param {string} url   connection string Postgres
 * @param {'auto'|'true'|'false'} mode
 * @returns {false | import('node:tls').ConnectionOptions}
 */
export function resolveSsl(url, mode = 'auto') {
  if (mode === 'false') return false;

  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    host = '';
  }

  // Postgres lokal umumnya tanpa TLS.
  if (mode === 'auto' && LOCAL_HOSTS.has(host)) return false;

  // Supabase memakai CA miliknya sendiri (Supabase Root 2021 CA), bukan CA
  // publik -- jadi verifikasi terhadap trust store bawaan Node pasti gagal
  // dengan "self-signed certificate in certificate chain".
  //
  // Jawabannya adalah mem-pin CA itu, BUKAN mematikan rejectUnauthorized.
  // Mematikan verifikasi berarti koneksi ke database produksi bisa disadap
  // tanpa terdeteksi, dan di sanalah seluruh data batch mitra berada.
  //
  // certs/supabase-prod-ca-2021.crt diunduh dari sumber resmi Supabase lewat
  // HTTPS terverifikasi, dan sidik jari SHA-256-nya sudah dicocokkan dengan
  // root CA yang benar-benar disodorkan pooler:
  //   80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:
  //   82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA
  if (host.endsWith('.supabase.co') || host.endsWith('.supabase.com')) {
    const ca = supabaseCa();
    if (!ca) {
      throw new Error(
        `Sertifikat CA Supabase tidak ditemukan di ${caPath}. ` +
          `File itu harus ikut ter-commit di repo -- isinya sertifikat publik, bukan rahasia.`
      );
    }
    // rejectUnauthorized tetap true: rantai sertifikat DAN nama host
    // sama-sama diverifikasi, hanya akarnya yang kita tentukan sendiri.
    return { ca, rejectUnauthorized: true };
  }

  return { rejectUnauthorized: true };
}
