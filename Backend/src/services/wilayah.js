import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { cacheGet, cacheSet } from './cache.js';

// Nama wilayah (provinsi, kab/kota, kecamatan, kel/desa) untuk satu titik
// koordinat, dipakai kartu lokasi sawah di Frontend. Dua sumber:
//
// 1. Nominatim (OpenStreetMap): satu-satunya sumber gratis tanpa API key yang
//    sampai ke kecamatan dan kel/desa. Kunci alamatnya tidak konsisten untuk
//    Indonesia (kecamatan bisa muncul sebagai city_district, municipality,
//    district, atau town) dan data OSM di pedesaan masih bolong, jadi hasilnya
//    "perkiraan" dan field yang tidak ketemu dibiarkan null.
// 2. data/indonesia-kabkota.json (GADM, 394 kab/kota): cadangan offline untuk
//    kab/kota dan provinsi saat Nominatim gagal atau tidak mengembalikan
//    county/city. Datanya lama (kab/kota hasil pemekaran setelah ~2009 belum
//    ada), jadi hanya dipakai kalau Nominatim tidak punya jawaban.

const backendRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const FILE_KABKOTA = join(backendRoot, 'data', 'indonesia-kabkota.json');

// Batas wilayah jarang berubah; titik yang sama tidak perlu ditanya ulang.
const CACHE_TTL_SEC = 30 * 24 * 60 * 60;
// Kebijakan pemakaian Nominatim publik: maksimal 1 request per detik.
const JEDA_NOMINATIM_MS = 1100;
const TIMEOUT_NOMINATIM_MS = 8000;

// ─── Nominatim ────────────────────────────────────────────────────────────

let antrean = Promise.resolve();
let terakhirKirim = 0;

function tungguGiliranNominatim() {
  const giliran = antrean.then(async () => {
    const tunggu = terakhirKirim + JEDA_NOMINATIM_MS - Date.now();
    if (tunggu > 0) await new Promise((r) => setTimeout(r, tunggu));
    terakhirKirim = Date.now();
  });
  antrean = giliran.catch(() => {});
  return giliran;
}

const pertama = (...nilai) => nilai.find((v) => typeof v === 'string' && v.trim() !== '')?.trim() ?? null;

// Relasi batas di OSM Indonesia kadang dinamai "Batas Desa X".
const rapikan = (nama) => (nama ? nama.replace(/^Batas\s+/i, '') : null);

function denganAwalan(nama, awalan) {
  if (!nama) return null;
  if (/^(Kabupaten|Kab\.|Kota)\s/i.test(nama)) return nama;
  return `${awalan} ${nama}`;
}

// Memetakan `address` Nominatim ke empat tingkat wilayah Indonesia. Urutan
// prioritas diambil dari sampel nyata (Sidoarjo, Klaten, Bandung, Tangerang
// Selatan, Yogyakarta, Banjarmasin, Lombok Tengah).
export function petakanAlamatOsm(address = {}) {
  const a = address ?? {};
  let kabKota = null;
  if (a.county) kabKota = denganAwalan(a.county.trim(), 'Kabupaten');
  else if (a.city) kabKota = denganAwalan(a.city.trim(), 'Kota');

  return {
    provinsi: pertama(a.state),
    kabKota,
    // Di bawah county, `city` kadang berisi desa yang salah tag -- tidak dipakai.
    kecamatan: pertama(a.city_district, a.municipality, a.district, a.subdistrict, a.town),
    kelDesa: rapikan(pertama(a.village, a.suburb, a.quarter)),
  };
}

async function tanyaNominatim(lat, lng) {
  const url = new URL('/reverse', config.GEOCODER_URL);
  url.search = new URLSearchParams({
    format: 'jsonv2',
    lat: String(lat),
    lon: String(lng),
    // Zoom 18 = objek terdekat setingkat bangunan/jalan; alamatnya paling
    // sering memuat kecamatan dibanding zoom 14 (tingkat desa).
    zoom: '18',
    addressdetails: '1',
    'accept-language': 'id',
  }).toString();

  await tungguGiliranNominatim();
  const res = await fetch(url, {
    headers: { 'User-Agent': config.GEOCODER_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_NOMINATIM_MS),
  });
  if (!res.ok) throw new Error(`Nominatim menjawab HTTP ${res.status}`);
  const body = await res.json();
  if (body.error) return null; // Titik di laut / di luar data OSM.
  if (body.address?.country_code && body.address.country_code !== 'id') return null;
  return petakanAlamatOsm(body.address);
}

// ─── Cadangan GADM (kab/kota) ─────────────────────────────────────────────

let kabKotaPromise = null;

function muatKabKota() {
  kabKotaPromise ??= readFile(FILE_KABKOTA, 'utf8')
    .then((teks) =>
      JSON.parse(teks)
        .features.filter((f) => f.geometry && f.properties?.TYPE_2 !== 'Unknown')
        .map((f) => {
          const poligon = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
          return { properties: f.properties, poligon, bbox: hitungBbox(poligon) };
        })
    )
    .catch((err) => {
      logger.warn({ err: err.message }, 'data/indonesia-kabkota.json tidak bisa dibaca, cadangan kab/kota mati');
      return [];
    });
  return kabKotaPromise;
}

function hitungBbox(poligon) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [cincinLuar] of poligon) {
    for (const [x, y] of cincinLuar) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return [minX, minY, maxX, maxY];
}

// Ray casting; koordinat GeoJSON berurutan [lng, lat].
function dalamCincin(x, y, cincin) {
  let dalam = false;
  for (let i = 0, j = cincin.length - 1; i < cincin.length; j = i++) {
    const [xi, yi] = cincin[i];
    const [xj, yj] = cincin[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}

const dalamPoligon = (x, y, [luar, ...lubang]) =>
  dalamCincin(x, y, luar) && !lubang.some((l) => dalamCincin(x, y, l));

export async function cariKabKotaOffline(lat, lng) {
  const daftar = await muatKabKota();
  for (const { properties: p, poligon, bbox } of daftar) {
    if (lng < bbox[0] || lng > bbox[2] || lat < bbox[1] || lat > bbox[3]) continue;
    if (!poligon.some((pg) => dalamPoligon(lng, lat, pg))) continue;
    return {
      provinsi: p.NAME_1 ?? null,
      kabKota: denganAwalan(p.NAME_2, p.TYPE_2 === 'Kotamadya' ? 'Kota' : 'Kabupaten'),
    };
  }
  return null;
}

// ─── Gabungan ─────────────────────────────────────────────────────────────

const sedangDicari = new Map();

export async function cariWilayah(lat, lng) {
  // 5 desimal ~ 1 meter: cukup untuk menyatukan titik yang sama.
  const kunci = `wilayah:${lat.toFixed(5)},${lng.toFixed(5)}`;
  const tersimpan = await cacheGet(kunci);
  if (tersimpan) return tersimpan;

  // Dua request bersamaan untuk titik yang sama cukup satu kali ke Nominatim.
  if (sedangDicari.has(kunci)) return sedangDicari.get(kunci);
  const janji = cariTanpaCache(lat, lng, kunci).finally(() => sedangDicari.delete(kunci));
  sedangDicari.set(kunci, janji);
  return janji;
}

async function cariTanpaCache(lat, lng, kunci) {
  let osm = null;
  let osmGagal = false;
  if (config.GEOCODER_URL) {
    try {
      osm = await tanyaNominatim(lat, lng);
    } catch (err) {
      osmGagal = true;
      logger.warn({ err: err.message }, 'Nominatim gagal, kab/kota diambil dari data offline');
    }
  }

  const hasil = {
    provinsi: osm?.provinsi ?? null,
    kabKota: osm?.kabKota ?? null,
    kecamatan: osm?.kecamatan ?? null,
    kelDesa: osm?.kelDesa ?? null,
    sumber: osm ? 'osm' : null,
  };

  if (!hasil.kabKota) {
    const offline = await cariKabKotaOffline(lat, lng);
    if (offline) {
      hasil.kabKota = offline.kabKota;
      hasil.provinsi ??= offline.provinsi;
      hasil.sumber ??= 'gadm';
    }
  }

  // Kegagalan Nominatim bersifat sementara (timeout, rate limit) -- jangan
  // di-cache supaya request berikutnya mencoba lagi.
  if (!osmGagal) await cacheSet(kunci, hasil, CACHE_TTL_SEC);
  return hasil;
}
