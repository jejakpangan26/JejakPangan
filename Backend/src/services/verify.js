import { query } from '../db/pool.js';
import { notFound } from '../lib/errors.js';
import { dateJakarta } from '../lib/dates.js';
import { logger } from '../lib/logger.js';
import { ambilBatch, ambilBatchDariKode, ambilFarmerUntuk, ambilFoto, buatAlert, labelStatus } from './batches.js';
import { cacheGet, cacheSet } from './cache.js';
import { chain } from './chain/index.js';
import { BURN_ADDRESS } from './chain/abi.js';
import { hashFromRow } from './hash/index.js';
import { ipfs } from './ipfs/index.js';
import { bentukJenis } from './mesin.js';
import { aggregateForBatch } from './metrics.js';
import { periksaScan } from './scanAnomali.js';
import { KELAS_SNI, QUALITY_CLASS_LABEL, QUALITY_PARAMS, readQualityParams, readTestedGrainCount } from './quality.js';
import { ambilRingkasanSensor } from './sensor.js';

// Verifikasi publik (PRD v1.2 F-05). Tanpa login, tanpa data pribadi konsumen.
//
// Yang di-cache hanya pembacaan blockchain (lihat cache.js). Hash dari
// database dihitung ulang di SETIAP request, jadi data yang dirusak langsung
// memunculkan peringatan (AC-07) -- tidak tertunda sampai cache kedaluwarsa.

const BADGE = {
  VERIFIED: 'VERIFIED — Asal & Keamanan Terverifikasi',
  DATA_WARNING: 'DATA WARNING — Data batch tidak cocok dengan catatan blockchain',
  REJECTED: 'DITOLAK — Batch ini ditolak saat serah terima',
  NOT_RECORDED: 'Belum tercatat di blockchain',
  CHAIN_UNAVAILABLE: 'Blockchain sedang tidak bisa dihubungi',
  BURNED: 'DIBATALKAN — Batch ini sudah di-burn dan tidak berlaku',
};

async function simpanScan(batch, verified, userAgent) {
  try {
    await query(`INSERT INTO scan_logs (batch_id, verified, user_agent) VALUES ($1, $2, $3)`, [
      batch.batch_id,
      verified,
      userAgent ? String(userAgent).slice(0, 255) : null,
    ]);
  } catch {
    return;
  }
  // Deteksi scan tidak wajar tidak boleh menggagalkan halaman konsumen.
  await periksaScan(batch).catch((err) =>
    logger.warn({ tokenId: Number(batch.token_id), err: err.message }, 'Pemeriksaan scan tidak wajar gagal')
  );
}

// Batch yang di-burn (mis. batch uji gladi): tidak ada data produk, asal,
// mutu, maupun sensor yang dikirim, hanya bukti pembatalannya. Alasan burn
// sengaja tidak ikut karena ditulis bebas oleh admin untuk keperluan internal.
async function bentukBurned(batch, { userAgent, catatScan }) {
  const tokenId = Number(batch.token_id);
  if (catatScan) await simpanScan(batch, false, userAgent);

  return {
    batchId: tokenId,
    verified: false,
    badge: { status: 'BURNED', label: BADGE.BURNED },
    status: batch.status,
    statusLabel: labelStatus(batch),
    product: null,
    origin: null,
    quality: null,
    iot: null,
    sensor: null,
    photos: [],
    blockchain: {
      recorded: true,
      network: chain.describe().network,
      simulated: chain.mode === 'simulated',
      contractAddress: chain.describe().contractAddress,
      txHash: batch.tx_hash,
      explorerUrl: chain.explorerTxUrl(batch.tx_hash),
      tokenUrl: chain.explorerTokenUrl(tokenId),
      burnTxHash: batch.burn_tx_hash,
      burnExplorerUrl: chain.explorerTxUrl(batch.burn_tx_hash),
      burnAddress: BURN_ADDRESS,
      burnedAt: batch.burned_at,
    },
    custody: [],
    warning: 'Batch ini sudah dibatalkan permanen (di-burn) dan tidak berlaku. Jangan gunakan sebagai jaminan asal atau mutu beras.',
    verifiedAt: new Date().toISOString(),
  };
}

// Ringkasan IoT yang ditampilkan ke konsumen: hanya time-series selama
// giling / di gudang, bukan parameter mutu (itu ditampilkan terpisah).
const METRIK_RINGKASAN = ['moistureContentPct', 'temperatureC', 'humidityPct'];

async function bacaRantai(tokenId) {
  const kunci = `chain:${chain.mode}:${tokenId}`;
  const tersimpan = await cacheGet(kunci);
  if (tersimpan) return { ...tersimpan, source: 'cache' };

  const hasil = await chain.verifyBatch(tokenId);
  // Hanya yang sudah tercatat yang di-cache: catatan on-chain tidak berubah
  // lagi, sedangkan "belum tercatat" bisa berubah beberapa detik kemudian.
  if (hasil.exists) await cacheSet(kunci, hasil);
  return { ...hasil, source: 'chain' };
}

async function riwayatSerahTerima(batchUuid) {
  const { rows } = await query(
    `SELECT e.event_type, e.payload, e.tx_hash, e.created_at, u.name AS actor_name
       FROM batch_events e LEFT JOIN users u ON u.id = e.actor_id
      WHERE e.batch_id = $1 AND e.event_type IN ('handoff','rejected') AND e.payload ? 'report'
      ORDER BY e.created_at`,
    [batchUuid]
  );
  return rows.map((e) => ({
    type: e.event_type === 'handoff' ? 'received' : 'rejected',
    at: e.created_at,
    distributorName: e.actor_name,
    condition: e.payload.report?.condition ?? null,
    reason: e.payload.report?.reason ?? null,
    reportHash: e.payload.reportHash ?? null,
    txHash: e.tx_hash,
    explorerUrl: chain.explorerTxUrl(e.tx_hash),
  }));
}

/** Data lengkap untuk pemegang kemasan: dibuka dengan kode acak dari QR. */
export async function verifikasiKode(kode, opsi = {}) {
  return verifikasiBatch(await ambilBatchDariKode(kode), opsi);
}

/**
 * Status per nomor batch. Nomornya berurutan dan mudah ditebak, jadi data
 * produk, asal, mutu, foto, dan riwayat tidak dikirim. Tidak dihitung sebagai
 * scan konsumen. Pemeriksaan hash tetap dijalankan (AC-07).
 */
export async function verifikasiNomor(ref) {
  let batch;
  try {
    batch = await ambilBatch(ref);
  } catch {
    throw notFound('Kode QR ini tidak terdaftar di sistem JejakPangan');
  }
  const v = await verifikasiBatch(batch, { catatScan: false });
  if (v.badge.status === 'BURNED') return v;
  return {
    batchId: v.batchId,
    limited: true,
    verified: v.verified,
    badge: v.badge,
    status: v.status,
    statusLabel: v.statusLabel,
    blockchain: { recorded: v.blockchain.recorded, network: v.blockchain.network, simulated: v.blockchain.simulated },
    custody: [],
    warning: v.warning,
    verifiedAt: v.verifiedAt,
  };
}

async function verifikasiBatch(batch, { baseUrl = '', userAgent = null, catatScan = true } = {}) {
  if (batch.status === 'burned') return bentukBurned(batch, { userAgent, catatScan });

  const tokenId = Number(batch.token_id);
  const [farmer, photos, agregat, custody, sensor] = await Promise.all([
    ambilFarmerUntuk(batch),
    ambilFoto(batch.batch_id),
    aggregateForBatch(batch.batch_id),
    riwayatSerahTerima(batch.batch_id),
    ambilRingkasanSensor(batch.batch_id),
  ]);

  let rantai = { exists: false, hash: null, ipfsCid: null, timestamp: null, txHash: null, source: 'chain' };
  let rantaiError = null;
  try {
    rantai = await bacaRantai(tokenId);
  } catch (err) {
    // RPC mati tidak boleh membuat halaman konsumen error 500.
    rantaiError = err.message;
    logger.warn({ tokenId, err: err.message }, 'Gagal membaca blockchain untuk verifikasi');
  }

  // Hash dihitung ulang dari database saat ini.
  let terhitung = null;
  if (rantai.exists) {
    try {
      terhitung = hashFromRow(batch, { metrics: agregat.forHash, decimals: agregat.decimals }).hash;
    } catch (err) {
      logger.error({ tokenId, err: err.message }, 'Hash batch tidak bisa dihitung ulang');
    }
  }

  const cidCocok = String(batch.hash_version) === '1' || rantai.ipfsCid === batch.metadata_cid;
  const verified = Boolean(rantai.exists && terhitung && terhitung === rantai.hash && cidCocok);

  // AC-07: data diubah di DB tanpa update blockchain -> peringatan + alert admin.
  if (rantai.exists && !verified) {
    logger.error(
      { tokenId, hashDiRantai: rantai.hash, hashDihitungUlang: terhitung, cidRantai: rantai.ipfsCid, cidDb: batch.metadata_cid },
      'INTEGRITAS: data batch tidak cocok dengan catatan on-chain'
    );
    await buatAlert(null, {
      batchId: batch.batch_id,
      alertType: 'hash_mismatch',
      message: `Data batch #${tokenId} tidak cocok dengan catatan on-chain. DB=${terhitung} rantai=${rantai.hash}`,
    }).catch(() => {});
  }

  if (catatScan) await simpanScan(batch, verified, userAgent);

  let badge;
  if (rantaiError) badge = 'CHAIN_UNAVAILABLE';
  else if (!rantai.exists) badge = 'NOT_RECORDED';
  else if (!verified) badge = 'DATA_WARNING';
  else if (batch.status === 'rejected') badge = 'REJECTED';
  else badge = 'VERIFIED';

  const params = readQualityParams(batch);
  const sumber = batch.quality_sources ?? {};

  let warning = null;
  if (badge === 'DATA_WARNING') warning = 'Data batch ini berbeda dengan yang tercatat di blockchain. Jangan gunakan sebagai jaminan keaslian.';
  else if (badge === 'NOT_RECORDED')
    warning =
      batch.status === 'rejected'
        ? 'Batch ini tidak lolos pemeriksaan dan tidak diedarkan.'
        : 'Batch ini belum dikunci ke blockchain, jadi keasliannya belum bisa dipastikan.';
  else if (badge === 'REJECTED') warning = 'Batch ini ditolak distributor saat serah terima. Lihat alasan di riwayat.';
  else if (badge === 'CHAIN_UNAVAILABLE') warning = 'Status blockchain tidak bisa diperiksa saat ini. Coba lagi beberapa saat.';

  return {
    batchId: tokenId,
    verified,
    badge: { status: badge, label: BADGE[badge] },
    status: batch.status,
    statusLabel: labelStatus(batch),

    product: {
      riceVariety: batch.rice_variety,
      millingType: bentukJenis(batch).millingType,
      millingTypeLabel: bentukJenis(batch).millingTypeLabel,
      qualityClass: batch.quality_class,
      qualityClassLabel: batch.quality_class ? QUALITY_CLASS_LABEL[batch.quality_class] : null,
      harvestDate: batch.harvest_date,
      millingDate: dateJakarta(batch.milling_finished_at),
      weightKg: Number(batch.final_weight_kg ?? batch.weight_kg),
      unitCount: batch.unit_count,
      millName: batch.mill_name ?? null,
    },

    // Nama petani hanya kalau consent tercatat (NFR PRD §7.2). Koordinat sawah
    // TIDAK PERNAH masuk payload publik.
    origin: {
      producerName: farmer?.consent_recorded ? farmer.farmer_name : 'Petani mitra JejakPangan',
      nameDisclosed: Boolean(farmer?.consent_recorded),
      villageName: farmer?.village_name ?? null,
      regionCode: farmer?.region_code ?? null,
    },

    quality: {
      graded: Boolean(batch.quality_class),
      // null = tidak dinilai; false = tercatat dengan tingkat mutu di bawah SNI.
      meetsSni: batch.quality_class ? KELAS_SNI.includes(batch.quality_class) : null,
      // false = beras tanpa pemutihan, sengaja tidak diberi kelas SNI 6128.
      gradedBySni: bentukJenis(batch).graded,
      rulesetVersion: batch.grading_ruleset_version,
      params: QUALITY_PARAMS.map((p) => ({
        key: p.key,
        label: p.label,
        unit: p.unit,
        value: params[p.key],
        source: sumber[p.key] ?? null,
      })),
      testedGrainCount: readTestedGrainCount(batch),
    },

    iot: {
      available: Boolean(batch.iot_data_flag && agregat.hasData),
      dataFlag: batch.iot_data_flag,
      averages: Object.values(agregat.perMetric)
        .filter((m) => METRIK_RINGKASAN.includes(m.metricKey))
        .map((m) => ({ key: m.metricKey, label: m.label, unit: m.unit, average: m.average, min: m.min, max: m.max, samples: m.sampleCount })),
    },

    // Ringkasan pengukuran alat mutu (RiceGrader). Salinan yang sama ada di
    // metadata IPFS (properties.sensor), yang CID-nya terkunci on-chain.
    sensor,

    photos: photos.map((p) => ({ cid: p.ipfs_cid, url: ipfs.gatewayUrl(p.ipfs_cid, baseUrl) })),

    blockchain: {
      recorded: rantai.exists,
      network: chain.describe().network,
      simulated: chain.mode === 'simulated',
      contractAddress: chain.describe().contractAddress,
      txHash: rantai.txHash ?? batch.tx_hash,
      explorerUrl: chain.explorerTxUrl(rantai.txHash ?? batch.tx_hash),
      tokenUrl: rantai.exists ? chain.explorerTokenUrl(tokenId) : null,
      dataHash: rantai.hash,
      recomputedHash: terhitung,
      hashVersion: batch.hash_version,
      metadataCid: batch.metadata_cid,
      metadataUrl: batch.metadata_cid ? ipfs.gatewayUrl(batch.metadata_cid, baseUrl) : null,
      recordedAt: rantai.timestamp,
      source: rantai.source,
      error: rantaiError,
    },

    custody,
    warning,
    verifiedAt: new Date().toISOString(),
  };
}
