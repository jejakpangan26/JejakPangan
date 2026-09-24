import { Router } from 'express';
import { query } from '../db/pool.js';
import { config } from '../config.js';
import { ok } from '../lib/response.js';
import { chain } from '../services/chain/index.js';
import { enabledProviders } from '../auth/index.js';
import { CURRENT_HASH_VERSION } from '../services/hash/index.js';
import { ipfs } from '../services/ipfs/index.js';
import { mqttStatus } from '../services/mqtt.js';
import { cacheMode } from '../services/cache.js';

export const healthRouter = Router();

// Satu endpoint yang menjawab "sistem ini sedang berjalan dalam mode apa".
// Mode adapter sengaja ditampilkan supaya tidak ada yang salah mengira batch
// sudah on-chain sungguhan padahal masih simulasi.
healthRouter.get('/health', async (_req, res) => {
  let database = 'down';
  try {
    await query('SELECT 1');
    database = 'up';
  } catch {
    database = 'down';
  }

  return ok(res, {
    status: database === 'up' ? 'healthy' : 'degraded',
    env: config.NODE_ENV,
    database,
    authProviders: enabledProviders,
    chainMode: chain.mode,
    chain: chain.describe(),
    ipfsMode: ipfs.mode,
    mqtt: mqttStatus(),
    verifyCache: cacheMode(),
    hashVersion: CURRENT_HASH_VERSION,
    time: new Date().toISOString(),
  });
});
