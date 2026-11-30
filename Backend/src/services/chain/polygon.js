import { Contract, JsonRpcProvider, Network, NonceManager, Wallet, getAddress, parseUnits } from 'ethers';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { BURN_ADDRESS, JEJAKPANGAN_BATCH_ABI, RECEIPT_CONDITION } from './abi.js';

// Adapter Polygon PoS (Amoy chainId 80002 / mainnet 137).
//
// Semua transaksi ditandatangani wallet operasional ber-MINTER_ROLE
// (CHAIN_RECORDER_PRIVATE_KEY), sesuai PRD F-03 "bukan multi-sig per
// transaksi". DEFAULT_ADMIN_ROLE sebaiknya dipegang multi-sig terpisah --
// lihat Blockchain/README.md.

export const mode = 'polygon';

let ctx = null;

function context() {
  if (ctx) return ctx;

  const missing = [
    !config.CHAIN_RPC_URL && 'CHAIN_RPC_URL',
    !config.CHAIN_CONTRACT_ADDRESS && 'CHAIN_CONTRACT_ADDRESS',
    !config.CHAIN_RECORDER_PRIVATE_KEY && 'CHAIN_RECORDER_PRIVATE_KEY',
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new AppError(
      503,
      'CHAIN_NOT_CONFIGURED',
      `CHAIN_MODE=polygon tapi env berikut masih kosong: ${missing.join(', ')}. ` +
        'Isi di Backend/.env, atau kembali ke CHAIN_MODE=simulated.'
    );
  }

  // staticNetwork: jaringan tidak ditanyakan ulang ke RPC di setiap panggilan.
  // Network.from(80002) juga membawa plugin gas station Polygon bawaan ethers.
  const network = Network.from(config.CHAIN_ID);
  const provider = new JsonRpcProvider(config.CHAIN_RPC_URL, network, { staticNetwork: network });
  const wallet = new Wallet(config.CHAIN_RECORDER_PRIVATE_KEY, provider);
  const signer = new NonceManager(wallet);
  const contract = new Contract(getAddress(config.CHAIN_CONTRACT_ADDRESS), JEJAKPANGAN_BATCH_ABI, signer);

  ctx = { provider, wallet, signer, contract };
  return ctx;
}

export const network = config.CHAIN_ID === 137 ? 'polygon' : config.CHAIN_ID === 80002 ? 'amoy' : `chain-${config.CHAIN_ID}`;

export const contractAddress = config.CHAIN_CONTRACT_ADDRESS || null;

export function describe() {
  return {
    mode,
    network,
    chainId: config.CHAIN_ID,
    contractAddress,
    explorerUrl: config.CHAIN_EXPLORER_URL || null,
  };
}

// Satu wallet, satu antrean. Dua transaksi yang dikirim bersamaan dari wallet
// yang sama bisa berebut nonce; di sini dikirim berurutan.
let antrean = Promise.resolve();
function serial(fn) {
  const run = antrean.then(fn, fn);
  antrean = run.catch(() => {});
  return run;
}

// Polygon menolak transaksi dengan priority fee di bawah 25 gwei. Estimasi
// bawaan sebagian RPC memberi angka lebih kecil, jadi diberi lantai.
async function feeOverrides(provider) {
  if (!config.chainMinPriorityGwei) return {};
  const [fee, block] = await Promise.all([provider.getFeeData(), provider.getBlock('latest')]);
  const lantai = parseUnits(String(config.chainMinPriorityGwei), 'gwei');
  const tip = fee.maxPriorityFeePerGas && fee.maxPriorityFeePerGas > lantai ? fee.maxPriorityFeePerGas : lantai;
  const base = block?.baseFeePerGas ?? 0n;
  return { maxPriorityFeePerGas: tip, maxFeePerGas: base * 2n + tip };
}

function terjemahkanError(err, fn) {
  if (err instanceof AppError) return err;

  const { contract } = ctx ?? {};
  if (err.code === 'CALL_EXCEPTION' && err.data && contract) {
    try {
      const parsed = contract.interface.parseError(err.data);
      if (parsed) {
        return new AppError(502, 'CHAIN_REVERTED', `Contract menolak ${fn}: ${parsed.name}`, {
          error: parsed.name,
          args: parsed.args.map(String),
        });
      }
    } catch {
      // bukan custom error yang dikenal; jatuh ke pesan umum di bawah
    }
  }

  if (err.code === 'INSUFFICIENT_FUNDS') {
    return new AppError(502, 'CHAIN_NO_FUNDS', 'Wallet operasional kehabisan POL untuk membayar gas. Isi ulang lewat faucet/transfer.');
  }
  if (err.code === 'TIMEOUT') {
    return new AppError(504, 'CHAIN_TIMEOUT', `Transaksi ${fn} belum terkonfirmasi dalam ${config.CHAIN_TX_TIMEOUT_SEC} detik.`);
  }
  if (err.code === 'NETWORK_ERROR' || err.code === 'SERVER_ERROR') {
    return new AppError(503, 'CHAIN_UNAVAILABLE', `RPC blockchain tidak bisa dihubungi saat ${fn}.`, err.shortMessage);
  }
  return new AppError(502, 'CHAIN_ERROR', `Gagal menjalankan ${fn} di blockchain.`, err.shortMessage ?? err.message);
}

async function kirim(fn, args, { onSent } = {}) {
  return serial(async () => {
    const { contract, signer, provider } = context();

    let tx;
    try {
      tx = await contract[fn](...args, await feeOverrides(provider));
    } catch (err) {
      // Nonce lokal NonceManager sudah maju walau transaksi tidak terkirim.
      signer.reset();
      throw terjemahkanError(err, fn);
    }

    // Hash transaksi disimpan SEBELUM menunggu konfirmasi. Kalau proses mati
    // di tengah jalan, percobaan berikutnya bisa memeriksa transaksi ini alih-
    // alih mengirim ulang dan menabrak BatchAlreadyMinted.
    if (onSent) await onSent(tx.hash);

    let receipt;
    try {
      receipt = await tx.wait(1, config.CHAIN_TX_TIMEOUT_SEC * 1000);
    } catch (err) {
      throw terjemahkanError(err, fn);
    }
    if (!receipt || receipt.status !== 1) {
      throw new AppError(502, 'CHAIN_TX_FAILED', `Transaksi ${fn} gagal di blockchain (${tx.hash}).`);
    }

    logger.info({ fn, txHash: tx.hash, block: receipt.blockNumber }, 'Transaksi blockchain terkonfirmasi');
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  });
}

export async function recordBatch({ tokenId, unitCount, dataHash, ipfsCid, onSent }) {
  const r = await kirim('mintBatch', [BigInt(tokenId), BigInt(unitCount), `0x${dataHash}`, ipfsCid], { onSent });
  return { ...r, network, simulated: false };
}

export async function verifyBatch(tokenId) {
  const { contract } = context();
  let hasil;
  try {
    hasil = await contract.verifyBatch(BigInt(tokenId));
  } catch (err) {
    throw terjemahkanError(err, 'verifyBatch');
  }
  const [dataHash, ipfsCID, timestamp, exists] = hasil;
  if (!exists) return { exists: false, hash: null, ipfsCid: null, timestamp: null, txHash: null, simulated: false };
  return {
    exists: true,
    hash: dataHash.slice(2).toLowerCase(),
    ipfsCid: ipfsCID,
    timestamp: new Date(Number(timestamp) * 1000).toISOString(),
    txHash: null,
    simulated: false,
  };
}

/**
 * Serah terima (F-06 / F-10): addHandoff lalu recordReceipt.
 *
 * Idempoten terhadap kegagalan di tengah: kalau addHandoff ke alamat yang sama
 * sudah tercatat dan masih Pending, langsung lanjut ke recordReceipt; kalau
 * sudah dikonfirmasi, tidak ada transaksi baru.
 */
export async function recordHandoff({ tokenId, to, amount, condition, reportHash }) {
  const { contract } = context();
  const id = BigInt(tokenId);
  const tujuan = getAddress(to);

  let handoffTxHash = null;
  let terakhir = null;
  try {
    const jumlah = await contract.handoffCount(id);
    if (jumlah > 0n) terakhir = await contract.getHandoff(id, jumlah - 1n);
  } catch (err) {
    throw terjemahkanError(err, 'handoffCount');
  }

  const samaTujuan = terakhir && getAddress(terakhir.to) === tujuan;

  if (samaTujuan && Number(terakhir.condition) !== RECEIPT_CONDITION.Pending) {
    return { txHash: null, handoffTxHash: null, alreadyRecorded: true, network, simulated: false };
  }

  if (!samaTujuan) {
    ({ txHash: handoffTxHash } = await kirim('addHandoff', [id, tujuan, BigInt(amount)]));
  }

  const { txHash, blockNumber } = await kirim('recordReceipt', [
    id,
    tujuan,
    RECEIPT_CONDITION[condition],
    `0x${reportHash}`,
  ]);

  return { txHash, handoffTxHash, blockNumber, network, simulated: false };
}

/**
 * Burn batch yang belum diserahkan ke distributor (mis. batch uji gladi).
 *
 * Contract tidak punya fungsi burn, jadi seluruh unit yang masih dipegang
 * wallet recorder dikirim ke BURN_ADDRESS lewat safeTransferFrom ERC-1155.
 * Catatan mintBatch (hash + CID) tetap ada di contract karena blockchain tidak
 * bisa dihapus, tapi siapa pun bisa melihat bahwa tokennya sudah dimusnahkan:
 * balanceOf(BURN_ADDRESS, tokenId) > 0.
 *
 * Idempoten: kalau recorder sudah tidak memegang unit dan BURN_ADDRESS sudah
 * memegangnya, batch dianggap sudah di-burn tanpa transaksi baru.
 */
export async function burnBatch({ tokenId, onSent }) {
  const { contract, wallet } = context();
  const id = BigInt(tokenId);

  let sisa;
  let terbakar;
  try {
    [sisa, terbakar] = await Promise.all([contract.balanceOf(wallet.address, id), contract.balanceOf(BURN_ADDRESS, id)]);
  } catch (err) {
    throw terjemahkanError(err, 'balanceOf');
  }

  if (sisa === 0n) {
    if (terbakar > 0n) {
      return { txHash: null, amount: Number(terbakar), alreadyBurned: true, network, simulated: false };
    }
    throw new AppError(
      409,
      'CHAIN_NOT_HOLDER',
      `Token #${tokenId} tidak lagi dipegang wallet recorder (sudah diserahkan?), jadi tidak bisa di-burn dari server.`
    );
  }

  const r = await kirim('safeTransferFrom', [wallet.address, BURN_ADDRESS, id, sisa, '0x'], { onSent });
  return { ...r, amount: Number(sisa + terbakar), alreadyBurned: false, network, simulated: false };
}

export async function getTxStatus(txHash) {
  const { provider } = context();
  const receipt = await provider.getTransactionReceipt(txHash);
  if (receipt) {
    return { found: true, confirmed: true, success: receipt.status === 1, blockNumber: receipt.blockNumber };
  }
  const tx = await provider.getTransaction(txHash);
  return { found: Boolean(tx), confirmed: false, success: null, blockNumber: null };
}

export function explorerTxUrl(txHash) {
  return txHash && config.CHAIN_EXPLORER_URL ? `${config.CHAIN_EXPLORER_URL}/tx/${txHash}` : null;
}

export function explorerTokenUrl(tokenId) {
  return contractAddress && config.CHAIN_EXPLORER_URL
    ? `${config.CHAIN_EXPLORER_URL}/token/${contractAddress}?a=${tokenId}`
    : null;
}
