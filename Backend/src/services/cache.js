import { config } from '../config.js';
import { logger } from '../lib/logger.js';

// Cache untuk PEMBACAAN BLOCKCHAIN dan nama wilayah (services/wilayah.js) --
// bukan cache putusan verifikasi.
//
// PRD F-05 meminta hasil verifikasi di-cache 5 menit di Redis. Kalau yang
// di-cache adalah putusannya, data yang dirusak di database akan tetap tampil
// "Terverifikasi" selama 5 menit dan AC-07 gagal. Jadi yang di-cache hanya
// hasil verifyBatch() dari rantai (immutable setelah mint), sementara hash
// dari database dihitung ulang di SETIAP request.
//
// REDIS_URL kosong = Map di memori proses. Cukup untuk pilot satu instance.

const memori = new Map();
let redis = null;
let redisGagal = false;

async function klienRedis() {
  if (!config.REDIS_URL || redisGagal) return null;
  if (redis) return redis;
  try {
    const { createClient } = await import('redis');
    const c = createClient({ url: config.REDIS_URL, socket: { connectTimeout: 5000, reconnectStrategy: false } });
    c.on('error', (err) => logger.warn({ err: err.message }, 'Redis bermasalah, cache jatuh ke memori'));
    await c.connect();
    redis = c;
    return redis;
  } catch (err) {
    // Redis mati tidak boleh mematikan halaman verifikasi konsumen.
    redisGagal = true;
    logger.warn({ err: err.message }, 'Tidak bisa terhubung ke Redis, cache memakai memori proses');
    return null;
  }
}

export const cacheMode = () => (redis ? 'redis' : 'memory');

export async function cacheGet(key) {
  const r = await klienRedis();
  if (r) {
    try {
      const v = await r.get(key);
      return v ? JSON.parse(v) : null;
    } catch {
      return null;
    }
  }
  const entri = memori.get(key);
  if (!entri) return null;
  if (Date.now() > entri.expires) {
    memori.delete(key);
    return null;
  }
  return entri.value;
}

export async function cacheSet(key, value, ttlSec = config.VERIFY_CACHE_TTL_SEC) {
  const r = await klienRedis();
  if (r) {
    try {
      await r.set(key, JSON.stringify(value), { EX: ttlSec });
      return;
    } catch {
      // jatuh ke memori
    }
  }
  memori.set(key, { value, expires: Date.now() + ttlSec * 1000 });
}

export async function cacheDel(key) {
  const r = await klienRedis();
  if (r) {
    try {
      await r.del(key);
    } catch {
      // tetap hapus salinan di memori di bawah
    }
  }
  memori.delete(key);
}

// Hanya untuk test. Sengaja tidak menyentuh Redis: flushDb pada Redis yang
// dipakai bersama akan ikut menghapus data aplikasi lain.
export function cacheClearMemory() {
  memori.clear();
}

export async function closeCache() {
  if (redis) await redis.quit().catch(() => {});
  redis = null;
}
