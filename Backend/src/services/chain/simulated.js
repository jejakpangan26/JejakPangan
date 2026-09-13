import { createHash } from 'node:crypto';
import { query } from '../../db/pool.js';

// Adapter blockchain "simulasi".
//
// Ini yang membuat seluruh alur petani -> IoT -> hash -> QR -> verifikasi
// bisa jalan end-to-end HARI INI, tanpa smart contract, tanpa faucet, tanpa
// RPC, dan tanpa menunggu tim blockchain. Semua catatan disimpan di tabel
// chain_records dengan network='simulated'.
//
// Perilakunya sengaja dibuat sama persis dengan adapter Polygon: input sama,
// bentuk output sama. Jadi saat contract-nya siap, yang berubah cuma satu
// baris di .env (CHAIN_MODE=polygon) -- bukan kode route atau controller.
//
// Yang TIDAK disimulasikan, dan memang tidak boleh: batch bermode simulated
// ditandai di response verifikasi, supaya tidak ada yang salah mengira data
// pilot sudah benar-benar terkunci di blockchain.

const fakeTx = (kind, batchId, payloadHash) =>
  '0x' + createHash('sha256').update(`${kind}:${batchId}:${payloadHash}`).digest('hex');

export const mode = 'simulated';

export async function recordBatch({ batchId, dataHash, ipfsCid, timestamp }) {
  const txHash = fakeTx('record', batchId, dataHash);

  await query(
    `INSERT INTO chain_records (batch_id, event_type, data_hash, ipfs_cid, tx_hash, network, recorded_at)
     VALUES ($1, 'record', $2, $3, $4, 'simulated', $5)
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchId, dataHash, ipfsCid ?? null, txHash, timestamp ?? new Date()]
  );

  return { txHash, network: 'simulated', blockNumber: null, explorerUrl: null, simulated: true };
}

export async function addHandoff({ batchId, actorRef, conditionHash, timestamp }) {
  const payloadHash = createHash('sha256')
    .update(`${batchId}|${actorRef}|${conditionHash}`)
    .digest('hex');
  const txHash = fakeTx('handoff', batchId, payloadHash);

  await query(
    `INSERT INTO chain_records (batch_id, event_type, data_hash, tx_hash, network, actor_ref, recorded_at)
     VALUES ($1, 'handoff', $2, $3, 'simulated', $4, $5)
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchId, payloadHash, txHash, actorRef, timestamp ?? new Date()]
  );

  return { txHash, network: 'simulated', blockNumber: null, explorerUrl: null, simulated: true };
}

export async function verifyBatch(batchId) {
  const { rows } = await query(
    `SELECT data_hash, recorded_at, tx_hash
       FROM chain_records
      WHERE batch_id = $1 AND event_type = 'record'
      ORDER BY recorded_at DESC
      LIMIT 1`,
    [batchId]
  );

  if (rows.length === 0) {
    return { exists: false, hash: null, timestamp: null, txHash: null, simulated: true };
  }

  return {
    exists: true,
    hash: rows[0].data_hash,
    timestamp: rows[0].recorded_at,
    txHash: rows[0].tx_hash,
    simulated: true,
  };
}
