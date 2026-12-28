import {
  BURN_ADDRESS,
  CHAIN_ID_JARINGAN,
  CONTRACT_RESMI,
  GATEWAY_IPFS_PUBLIK,
  RPC_PUBLIK,
  bandingkanTampilan,
  cidBisaDiperiksa,
  cidRawDariBytes,
  hashDariMetadata,
  singkat,
} from '../utils/verifikasiMandiri';

// "Periksa sendiri": browser membaca contract langsung lewat RPC publik,
// mengambil metadata IPFS, lalu menghitung ulang CID dan hash. Putusan server
// JejakPangan tidak dipakai sama sekali; data dari server hanya dicocokkan.
//
// ethers dimuat hanya saat tombol ditekan, supaya halaman verifikasi tetap
// ringan untuk konsumen yang tidak memakainya.

const ABI = [
  'function verifyBatch(uint256 batchId) view returns (bytes32 dataHash, string ipfsCID, uint256 timestamp, bool exists)',
  'function balanceOf(address account, uint256 id) view returns (uint256)',
];

const BATAS_RPC_MS = 15_000;
const BATAS_IPFS_MS = 20_000;

function batasWaktu(promise, ms, pesan) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, tolak) => {
      timer = setTimeout(() => tolak(new Error(pesan)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function bacaRantai({ chainId, contractAddress, rpcUrls, tokenId, muatEthers }) {
  const { Contract, JsonRpcProvider, Network } = await muatEthers();
  const network = Network.from(chainId);
  let terakhir = null;

  for (const url of rpcUrls) {
    // staticNetwork: tidak bertanya chainId ke RPC, dan tidak mencoba ulang tanpa henti saat RPC mati.
    const provider = new JsonRpcProvider(url, network, { staticNetwork: network });
    try {
      const c = new Contract(contractAddress, ABI, provider);
      const id = BigInt(tokenId);
      const [rec, dibakar] = await batasWaktu(
        Promise.all([c.verifyBatch(id), c.balanceOf(BURN_ADDRESS, id)]),
        BATAS_RPC_MS,
        `RPC ${new URL(url).host} tidak menjawab`
      );
      return {
        rpc: new URL(url).host,
        dataHash: rec[0].slice(2).toLowerCase(),
        ipfsCid: rec[1],
        timestamp: Number(rec[2]),
        exists: Boolean(rec[3]),
        burned: BigInt(dibakar),
      };
    } catch (err) {
      terakhir = err;
    } finally {
      provider.destroy();
    }
  }
  throw new Error(`Blockchain tidak bisa dibaca dari browser: ${terakhir?.shortMessage ?? terakhir?.message ?? 'tanpa RPC'}`);
}

async function ambilMetadata(cid, { urlServer, ambil }) {
  const sumber = [...(urlServer ? [urlServer] : []), ...GATEWAY_IPFS_PUBLIK.map((g) => `${g}${cid}`)];
  for (const url of sumber) {
    try {
      const res = await batasWaktu(ambil(url), BATAS_IPFS_MS, 'timeout');
      if (!res.ok) continue;
      return { bytes: new Uint8Array(await res.arrayBuffer()), sumber: new URL(url).host };
    } catch {
      // coba sumber berikutnya
    }
  }
  throw new Error('Metadata IPFS tidak bisa diambil dari server maupun gateway IPFS publik.');
}

/**
 * @param {object} verify  respons GET /verify/kode/:kode
 * @param {object} [opsi]  untuk test: ambil (fetch), muatEthers, jaringan {chainId, contractAddress, rpcUrls}
 * @returns {Promise<{kesimpulan: 'cocok'|'tidak_cocok'|'dibatalkan'|'gagal'|'tidak_didukung', langkah: object[], contractAddress?: string, chainId?: number, ipfsCid?: string}>}
 */
export async function periksaMandiri(verify, opsi = {}) {
  const ambil = opsi.ambil ?? ((url) => fetch(url, { cache: 'no-store' }));
  const muatEthers = opsi.muatEthers ?? (() => import('ethers'));
  const chainId = opsi.jaringan?.chainId ?? CHAIN_ID_JARINGAN[verify?.blockchain?.network];
  const contractAddress = opsi.jaringan?.contractAddress ?? CONTRACT_RESMI[chainId];
  const rpcUrls = opsi.jaringan?.rpcUrls ?? RPC_PUBLIK[chainId] ?? [];
  const langkah = [];
  const catat = (id, judul, status, detail, extra = {}) => langkah.push({ id, judul, status, detail, ...extra });

  if (verify?.blockchain?.simulated || !chainId || !contractAddress || rpcUrls.length === 0) {
    catat('jaringan', 'Jaringan blockchain', 'lewati', 'Batch ini tidak dicatat di jaringan publik yang bisa diperiksa dari browser.');
    return { kesimpulan: 'tidak_didukung', langkah };
  }

  const dariServer = verify?.blockchain?.contractAddress;
  if (dariServer && dariServer.toLowerCase() !== contractAddress.toLowerCase()) {
    catat('contract', 'Alamat contract', 'gagal', `Server menyebut contract ${singkat(dariServer)}, berbeda dengan contract resmi ${singkat(contractAddress)}.`);
  }

  // 1. Catatan on-chain, dibaca langsung oleh browser.
  let rantai;
  try {
    rantai = await bacaRantai({ chainId, contractAddress, rpcUrls, tokenId: verify.batchId, muatEthers });
  } catch (err) {
    catat('rantai', 'Catatan di blockchain', 'gagal', err.message);
    return { kesimpulan: 'gagal', langkah, chainId, contractAddress };
  }
  if (!rantai.exists) {
    catat('rantai', 'Catatan di blockchain', 'gagal', `Batch #${verify.batchId} tidak ada di contract ${singkat(contractAddress)}.`);
    return { kesimpulan: 'tidak_cocok', langkah, chainId, contractAddress };
  }
  const tanggal = new Date(rantai.timestamp * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  catat('rantai', 'Catatan di blockchain', 'ok', `Ditemukan di contract ${singkat(contractAddress)} (dibaca lewat ${rantai.rpc}), dicatat ${tanggal} WIB.`);

  // 2. Status burn: token di alamat mati.
  const dibakar = rantai.burned > 0n;
  if (verify.badge?.status === 'BURNED') {
    catat(
      'burn',
      'Status burn',
      dibakar ? 'ok' : 'gagal',
      dibakar
        ? `${rantai.burned} unit token sudah dikirim ke alamat mati ${singkat(BURN_ADDRESS)}. Batch ini memang dibatalkan.`
        : 'Halaman menyatakan batch di-burn, tapi token belum ada di alamat mati.'
    );
    return { kesimpulan: dibakar ? 'dibatalkan' : 'tidak_cocok', langkah, chainId, contractAddress, ipfsCid: rantai.ipfsCid };
  }
  if (dibakar) {
    catat('burn', 'Status burn', 'gagal', `Token batch ini sudah di-burn (${rantai.burned} unit di alamat mati), padahal halaman tidak menyebutnya.`);
  }

  // 3. Metadata IPFS + CID dihitung ulang dari isinya.
  let berkas;
  try {
    berkas = await ambilMetadata(rantai.ipfsCid, { urlServer: verify.blockchain?.metadataUrl, ambil });
  } catch (err) {
    catat('metadata', 'Metadata IPFS', 'gagal', err.message);
    return { kesimpulan: 'gagal', langkah, chainId, contractAddress, ipfsCid: rantai.ipfsCid };
  }
  if (cidBisaDiperiksa(rantai.ipfsCid)) {
    const cid = await cidRawDariBytes(berkas.bytes);
    catat(
      'metadata',
      'Keaslian metadata IPFS',
      cid === rantai.ipfsCid ? 'ok' : 'gagal',
      cid === rantai.ipfsCid
        ? `Isi berkas (diambil dari ${berkas.sumber}) menghasilkan CID yang sama dengan di blockchain.`
        : `Isi berkas dari ${berkas.sumber} menghasilkan CID ${singkat(cid, 10, 6)}, bukan ${singkat(rantai.ipfsCid, 10, 6)}.`
    );
  } else {
    catat('metadata', 'Keaslian metadata IPFS', 'lewati', `Format CID ${singkat(rantai.ipfsCid, 10, 6)} belum bisa dihitung ulang di browser.`);
  }

  // 4. Hash data dihitung ulang dari metadata.
  let metadata;
  try {
    metadata = JSON.parse(new TextDecoder().decode(berkas.bytes));
    const hash = await hashDariMetadata(metadata, rantai.ipfsCid);
    catat(
      'hash',
      'Hash data',
      hash === rantai.dataHash ? 'ok' : 'gagal',
      hash === rantai.dataHash
        ? `SHA-256 data batch sama dengan dataHash di blockchain (${singkat(hash, 8, 6)}).`
        : `Hasil hitung ${singkat(hash, 8, 6)} berbeda dengan dataHash di blockchain ${singkat(rantai.dataHash, 8, 6)}.`
    );
  } catch (err) {
    catat('hash', 'Hash data', 'gagal', `Metadata tidak bisa dibaca: ${err.message}`);
    return { kesimpulan: 'tidak_cocok', langkah, chainId, contractAddress, ipfsCid: rantai.ipfsCid };
  }

  // 5. Yang tampil di halaman = yang terkunci?
  const banding = bandingkanTampilan(verify, metadata);
  const beda = banding.filter((b) => !b.cocok);
  catat(
    'tampilan',
    'Data yang tampil di halaman',
    beda.length === 0 ? 'ok' : 'gagal',
    beda.length === 0
      ? `${banding.length} data yang tampil sama dengan yang terkunci di metadata.`
      : `Berbeda dengan yang terkunci: ${beda.map((b) => b.label).join(', ')}.`,
    { banding }
  );

  const lolos = langkah.every((l) => l.status === 'ok' || l.status === 'lewati');
  return { kesimpulan: lolos ? 'cocok' : 'tidak_cocok', langkah, chainId, contractAddress, ipfsCid: rantai.ipfsCid };
}
