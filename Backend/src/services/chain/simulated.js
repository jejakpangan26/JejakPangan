import { createHash } from 'node:crypto';
import { config } from '../../config.js';
import { query } from '../../db/pool.js';
import { tolakSimulasi } from '../../lib/pengamanSimulasi.js';
import { BURN_ADDRESS } from './abi.js';

// Adapter blockchain "simulasi".
//
// Membuat seluruh alur Admin Pabrik -> IoT -> hash -> mint -> QR ->
// verifikasi -> serah terima bisa jalan end-to-end tanpa RPC, faucet, atau
// contract yang sudah di-deploy. Semua catatan disimpan di tabel
// chain_records dengan network='simulated'.
//
// Interface-nya sama persis dengan adapter Polygon: input sama, bentuk output
// sama. Saat contract siap, yang berubah cuma CHAIN_MODE=polygon di .env.
//
// Yang TIDAK disimulasikan, dan memang tidak boleh: setiap response membawa
// simulated: true, supaya tidak ada yang mengira data pilot sudah terkunci di
// blockchain publik.
//
// Semua fungsi tulis menolak bekerja ke database bersama (lib/pengamanSimulasi.js).

const sha = (s) => createHash('sha256').update(s).digest('hex');
const fakeTx = (kind, tokenId, payloadHash) => '0x' + sha(`${kind}:${tokenId}:${payloadHash}`);

export const mode = 'simulated';
export const network = 'simulated';
export const contractAddress = null;

export function describe() {
  return { mode, network, chainId: null, contractAddress: null, explorerUrl: null };
}

export async function recordBatch({ batchUuid, tokenId, unitCount, dataHash, ipfsCid, onSent }) {
  tolakSimulasi(config);
  const txHash = fakeTx('record', tokenId, dataHash);
  if (onSent) await onSent(txHash);

  await query(
    `INSERT INTO chain_records (batch_id, token_id, event_type, data_hash, ipfs_cid, unit_count, tx_hash, network)
     VALUES ($1, $2, 'record', $3, $4, $5, $6, 'simulated')
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchUuid, tokenId, dataHash, ipfsCid, unitCount, txHash]
  );

  return { txHash, blockNumber: null, network, simulated: true };
}

export async function verifyBatch(tokenId) {
  const { rows } = await query(
    `SELECT data_hash, ipfs_cid, recorded_at, tx_hash
       FROM chain_records
      WHERE token_id = $1 AND event_type = 'record'
      ORDER BY recorded_at ASC
      LIMIT 1`,
    [tokenId]
  );

  if (rows.length === 0) {
    return { exists: false, hash: null, ipfsCid: null, timestamp: null, txHash: null, simulated: true };
  }

  const r = rows[0];
  return {
    exists: true,
    hash: r.data_hash,
    ipfsCid: r.ipfs_cid,
    timestamp: r.recorded_at,
    txHash: r.tx_hash,
    simulated: true,
  };
}

/**
 * Serah terima ke distributor: addHandoff (transfer token) lalu recordReceipt
 * (kondisi OK/Defect + hash laporan). Idempoten: memanggil ulang dengan data
 * yang sama tidak menambah catatan.
 */
export async function recordHandoff({ batchUuid, tokenId, to, amount, condition, reportHash }) {
  tolakSimulasi(config);
  const handoffHash = sha(`${tokenId}|${to.toLowerCase()}|${amount}`);
  const handoffTxHash = fakeTx('handoff', tokenId, handoffHash);
  const txHash = fakeTx('receipt', tokenId, reportHash);

  await query(
    `INSERT INTO chain_records (batch_id, token_id, event_type, data_hash, unit_count, to_address, tx_hash, network)
     VALUES ($1, $2, 'handoff', $3, $4, $5, $6, 'simulated')
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchUuid, tokenId, handoffHash, amount, to.toLowerCase(), handoffTxHash]
  );
  await query(
    `INSERT INTO chain_records (batch_id, token_id, event_type, data_hash, to_address, condition, report_hash, tx_hash, network)
     VALUES ($1, $2, 'receipt', $3, $4, $5, $3, $6, 'simulated')
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchUuid, tokenId, reportHash, to.toLowerCase(), condition, txHash]
  );

  return { txHash, handoffTxHash, network, simulated: true };
}

/** Burn: seluruh unit "dikirim" ke alamat mati, sama seperti adapter Polygon. */
export async function burnBatch({ batchUuid, tokenId, amount, onSent }) {
  tolakSimulasi(config);
  const burnHash = sha(`burn:${tokenId}`);
  const txHash = fakeTx('burn', tokenId, burnHash);
  if (onSent) await onSent(txHash);

  const { rowCount } = await query(
    `INSERT INTO chain_records (batch_id, token_id, event_type, data_hash, unit_count, to_address, tx_hash, network)
     VALUES ($1, $2, 'burn', $3, $4, $5, $6, 'simulated')
     ON CONFLICT (batch_id, event_type, data_hash) DO NOTHING`,
    [batchUuid, tokenId, burnHash, amount, BURN_ADDRESS.toLowerCase(), txHash]
  );

  return { txHash, amount, alreadyBurned: rowCount === 0, network, simulated: true };
}

export async function getTxStatus(txHash) {
  const { rows } = await query(`SELECT 1 FROM chain_records WHERE tx_hash = $1 LIMIT 1`, [txHash]);
  return { found: rows.length > 0, confirmed: rows.length > 0, success: rows.length > 0, blockNumber: null };
}

export function explorerTxUrl() {
  return null;
}

export function explorerTokenUrl() {
  return null;
}
