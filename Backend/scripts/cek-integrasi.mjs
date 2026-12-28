// Cek kesiapan semua integrasi JejakPangan dari satu terminal: Supabase,
// blockchain (Polygon Amoy), IPFS (Pinata), dan IoT (MQTT + data perangkat).
// Jalankan sebelum go-live, setelah mengubah Backend/.env, atau saat ada yang
// terasa aneh.
//
//   npm run cek                                                (dari root)
//   node Backend/scripts/cek-integrasi.mjs --bagian chain,ipfs  (sebagian)
//   node Backend/scripts/cek-integrasi.mjs --uji-pin            (+ uji unggah Pinata)
//
// Opsi ditulis lewat `node` langsung: PowerShell membuang `--` pada
// `npm run cek -- --opsi`, sehingga opsinya ditelan npm.
//
// Hanya membaca, kecuali --uji-pin. Tidak ada transaksi blockchain: kesiapan
// menulis ke contract diuji dengan eth_estimateGas (mintBatch disimulasikan
// atas nama wallet recorder). --uji-pin mengunggah JSON kecil ke Pinata lalu
// langsung menghapusnya, karena testAuthentication saja tidak membuktikan key
// boleh mengunggah. Rahasia di .env tidak pernah dicetak.
//
// Kode keluar 1 bila ada GAGAL, supaya bisa dipakai sebagai gerbang sebelum
// deploy.
import { readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import bcrypt from 'bcryptjs';
import mqtt from 'mqtt';
import { Contract, JsonRpcProvider, Network, Wallet, formatEther, formatUnits, getAddress, id, parseUnits } from 'ethers';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { JEJAKPANGAN_BATCH_ABI } from '../src/services/chain/abi.js';
import { simulasiDiblokir } from '../src/lib/pengamanSimulasi.js';
import { bandingkanKodeUnit } from '../src/lib/urut.js';

const SEMUA_BAGIAN = ['db', 'chain', 'ipfs', 'iot'];
const { values: opsi } = parseArgs({
  options: {
    bagian: { type: 'string', default: SEMUA_BAGIAN.join(',') },
    'uji-pin': { type: 'boolean', default: false },
  },
});
const bagian = new Set(opsi.bagian.split(',').map((s) => s.trim()).filter(Boolean));
for (const b of bagian) {
  if (!SEMUA_BAGIAN.includes(b)) {
    console.error(`Bagian tidak dikenal: ${b}. Pilihan: ${SEMUA_BAGIAN.join(', ')}`);
    process.exit(2);
  }
}

// ── Keluaran ────────────────────────────────────────────────────────────
// Hanya ASCII: PowerShell 5.1 bisa merusak karakter lain saat keluaran dialihkan.
const berwarna = process.stdout.isTTY && !process.env.NO_COLOR;
const warnai = (kode, s) => (berwarna ? `\x1b[${kode}m${s}\x1b[0m` : s);
const LABEL = { OK: warnai(32, '[ OK  ]'), WARN: warnai(33, '[WARN ]'), GAGAL: warnai(31, '[GAGAL]'), INFO: warnai(36, '[INFO ]') };
const temuan = [];

function lapor(status, judul, saran = '') {
  temuan.push({ status, judul });
  console.log(`${LABEL[status]} ${judul}`);
  if (saran && (status === 'WARN' || status === 'GAGAL')) console.log(`        -> ${saran}`);
}
const judulBagian = (s) => console.log(`\n${warnai(1, `== ${s}`)}`);

// ── Bantuan ─────────────────────────────────────────────────────────────
function batas(janji, ms, apa) {
  let t;
  const habis = new Promise((_, gagal) => {
    t = setTimeout(() => gagal(new Error(`${apa} tidak menjawab dalam ${ms / 1000} detik`)), ms);
  });
  return Promise.race([janji, habis]).finally(() => clearTimeout(t));
}
const pesanGalat = (e) => e?.shortMessage ?? e?.message ?? String(e);
const pendek = (s, n = 10) => (s ? `${String(s).slice(0, n)}...${String(s).slice(-4)}` : '-');
const hostDari = (u) => {
  try {
    return new URL(u).host;
  } catch {
    return '(tidak valid)';
  }
};
const normHex = (s) => String(s ?? '').trim().toLowerCase().replace(/^0x/, '');

function umur(waktu) {
  if (!waktu) return 'belum pernah';
  const d = Math.round((Date.now() - new Date(waktu).getTime()) / 1000);
  if (d < 90) return `${d} detik lalu`;
  if (d < 5400) return `${Math.round(d / 60)} menit lalu`;
  if (d < 129600) return `${Math.round(d / 3600)} jam lalu`;
  return `${Math.round(d / 86400)} hari lalu`;
}

// Akun uji bawaan Hardhat/Anvil (#0-#9). Kunci privatnya tercantum di
// dokumentasi Hardhat, jadi alamat ini tidak boleh punya akses apa pun di data
// sungguhan. Ditulis sebagai alamat publik, bukan diturunkan dari mnemonic, supaya
// seed phrase tidak ada di repo (SonarQube menandainya sebagai rahasia bocor).
const AKUN_HARDHAT = [
  '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266',
  '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
  '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
  '0x90f79bf6eb2c4f870365e785982e1f101e93b906',
  '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65',
  '0x9965507d1a55bcc2695c58ba16fb37d819b0a4dc',
  '0x976ea74026e726554db657fa54763abd0c3a0aa9',
  '0x14dc79964da2c08b23698b3d3cc7ca32193d9955',
  '0x23618e81e3f5cdf7f54c3d65f7fbc0abf5b21e8f',
  '0xa0ee7a142d267c1f36714e4a8f75612f20a79720',
];

// Satu percobaan koneksi database untuk bagian lain yang butuh pencocokan.
let dbStatus = null;
async function dbTersedia() {
  if (dbStatus === null) {
    dbStatus = await batas(pool.query('select 1'), 15_000, 'Database').then(
      () => true,
      () => false
    );
  }
  return dbStatus;
}

// ── Supabase ────────────────────────────────────────────────────────────
async function cekDatabase() {
  judulBagian('Supabase (Postgres)');
  const host = hostDari(config.DATABASE_URL).replace(/:\d+$/, '');
  const t0 = Date.now();
  let client;
  try {
    client = await batas(pool.connect(), 15_000, 'Database');
  } catch (e) {
    dbStatus = false;
    lapor('GAGAL', `Tidak bisa tersambung ke ${host}: ${pesanGalat(e)}`, 'Periksa DATABASE_URL dan DATABASE_SSL di Backend/.env.');
    return;
  }
  dbStatus = true;
  try {
    await client.query('BEGIN READ ONLY');
    const { versi } = (await client.query("select split_part(version(), ' ', 2) versi")).rows[0];
    lapor('OK', `Tersambung ke ${host} (Postgres ${versi}, ${Date.now() - t0} ms, SSL ${config.databaseSsl ? 'aktif' : 'MATI'})`);
    if (!config.databaseSsl && !/^(localhost|127\.)/.test(host)) {
      lapor('WARN', 'Koneksi database tanpa SSL', 'Set DATABASE_SSL=true di Backend/.env.');
    }

    const berkas = (await readdir(fileURLToPath(new URL('../db/migrations/', import.meta.url))))
      .filter((f) => f.endsWith('.sql'))
      .sort(bandingkanKodeUnit);
    const sudah = new Set((await client.query('select filename from schema_migrations')).rows.map((r) => r.filename));
    const belum = berkas.filter((f) => !sudah.has(f));
    if (belum.length) lapor('GAGAL', `${belum.length} migrasi belum dijalankan: ${belum.join(', ')}`, 'Jalankan: npm run migrate --workspace Backend');
    else lapor('OK', `Semua ${berkas.length} migrasi sudah dijalankan`);

    const tanpaRls = (
      await client.query(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`
      )
    ).rows.map((r) => r.relname);
    if (tanpaRls.length) {
      lapor('WARN', `RLS mati di ${tanpaRls.length} tabel: ${tanpaRls.join(', ')}`, 'Tanpa RLS, tabel ini terbuka lewat API Supabase untuk siapa pun yang memegang anon key.');
    } else lapor('OK', 'RLS aktif di semua tabel public');

    const n = (
      await client.query(
        `select (select count(*) from batches)::int batch, (select count(*) from farmers)::int petani,
                (select count(*) from users where is_active)::int user_aktif, (select count(*) from iot_devices)::int perangkat`
      )
    ).rows[0];
    lapor('INFO', `Isi: ${n.batch} batch, ${n.petani} petani, ${n.user_aktif} user aktif, ${n.perangkat} perangkat IoT`);

    const ujiAktif = (
      await client.query('select role, wallet_address from users where is_active and lower(wallet_address) = any($1)', [AKUN_HARDHAT])
    ).rows;
    for (const u of ujiAktif) {
      lapor(
        config.isProd ? 'GAGAL' : 'WARN',
        `Wallet uji Hardhat #${AKUN_HARDHAT.indexOf(u.wallet_address.toLowerCase())} (${pendek(u.wallet_address)}) aktif sebagai ${u.role}`,
        'Kunci privatnya publik, jadi siapa pun bisa login dengan wallet ini. Nonaktifkan (is_active=false) atau ganti alamatnya sebelum go-live.'
      );
    }
    if (!ujiAktif.length) lapor('OK', 'Tidak ada wallet uji Hardhat yang aktif di tabel users');

    // PIN bawaan db/seed.mjs tertulis di repo, dan juga PIN yang paling sering
    // ditebak. Akun Admin Sistem dengan PIN ini bisa mendaftarkan wallet siapa
    // pun sebagai Admin Pabrik.
    const PIN_SEED = '123456';
    const akunPin = (await client.query('select name, role, pin_hash from users where is_active and pin_hash is not null')).rows;
    let pinBawaan = 0;
    for (const u of akunPin) {
      if (!(await bcrypt.compare(PIN_SEED, u.pin_hash))) continue;
      pinBawaan += 1;
      lapor(
        config.isProd ? 'GAGAL' : 'WARN',
        `Akun ${u.role} "${u.name}" masih memakai PIN ${PIN_SEED} dari seed`,
        'Ganti lewat Dashboard > Pengguna > Edit (PIN 6 digit). Jangan jalankan npm run seed ke database ini: seed mengembalikan PIN ini dan mengaktifkan lagi wallet demo.'
      );
    }
    if (akunPin.length && !pinBawaan) lapor('OK', `Tidak ada akun aktif yang memakai PIN ${PIN_SEED} dari seed`);
  } catch (e) {
    lapor('GAGAL', `Pemeriksaan database terhenti: ${pesanGalat(e)}`);
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
  }
}

// ── Blockchain ──────────────────────────────────────────────────────────
async function cekChain() {
  judulBagian(`Blockchain (CHAIN_MODE=${config.CHAIN_MODE}, CHAIN_ID=${config.CHAIN_ID})`);
  const polygon = config.CHAIN_MODE === 'polygon';
  // Selama simulasi, masalah konfigurasi Amoy belum memblokir apa pun.
  const berat = polygon ? 'GAGAL' : 'WARN';
  if (!polygon) {
    lapor(
      config.isProd ? 'WARN' : 'INFO',
      simulasiDiblokir(config)
        ? 'CHAIN_MODE=simulated dengan database bersama: Backend ini menolak mencatat batch'
        : 'CHAIN_MODE=simulated: batch baru dicatat di tabel chain_records, belum ke Amoy',
      'Untuk go-live on-chain, set CHAIN_MODE=polygon setelah semua cek di bawah OK.'
    );
  }

  const kurang = ['CHAIN_RPC_URL', 'CHAIN_CONTRACT_ADDRESS', 'CHAIN_RECORDER_PRIVATE_KEY'].filter((k) => !config[k]);
  if (kurang.length) {
    lapor(berat, `Env blockchain kosong: ${kurang.join(', ')}`, 'Isi di Backend/.env.');
    return;
  }

  // Sama dengan services/chain/polygon.js. staticNetwork berarti ethers tidak
  // menanyakan chain ke RPC, jadi eth_chainId dipanggil langsung di bawah.
  const network = Network.from(config.CHAIN_ID);
  const provider = new JsonRpcProvider(config.CHAIN_RPC_URL, network, { staticNetwork: network });
  const rpcHost = hostDari(config.CHAIN_RPC_URL);
  try {
    const t0 = Date.now();
    let chainIdHex;
    let blok;
    try {
      [chainIdHex, blok] = await batas(Promise.all([provider.send('eth_chainId', []), provider.getBlock('latest')]), 15_000, 'RPC');
    } catch (e) {
      lapor(berat, `RPC ${rpcHost} tidak bisa dihubungi: ${pesanGalat(e)}`, 'Periksa CHAIN_RPC_URL, atau ganti ke RPC Amoy lain.');
      return;
    }
    if (Number(chainIdHex) !== config.CHAIN_ID) {
      lapor('GAGAL', `RPC ${rpcHost} menunjuk ke chain ${Number(chainIdHex)}, padahal CHAIN_ID=${config.CHAIN_ID}`, 'CHAIN_RPC_URL salah jaringan.');
      return;
    }
    const telat = Math.round(Date.now() / 1000 - Number(blok.timestamp));
    lapor(
      telat > 120 ? 'WARN' : 'OK',
      `RPC ${rpcHost}: chain ${config.CHAIN_ID}, blok ${blok.number} (${telat} detik lalu, ${Date.now() - t0} ms)`,
      'RPC tertinggal dari jaringan; transaksi bisa lambat terkonfirmasi. Pertimbangkan RPC lain.'
    );

    const alamat = getAddress(config.CHAIN_CONTRACT_ADDRESS);
    const kode = await provider.getCode(alamat);
    if (kode === '0x') {
      lapor('GAGAL', `Tidak ada contract di ${alamat} pada chain ${config.CHAIN_ID}`, 'CHAIN_CONTRACT_ADDRESS salah, atau contract di-deploy ke jaringan lain.');
      return;
    }
    lapor('OK', `Contract ada (${(kode.length - 2) / 2} byte): ${config.CHAIN_EXPLORER_URL}/address/${alamat}`);

    let recorder;
    try {
      recorder = new Wallet(config.CHAIN_RECORDER_PRIVATE_KEY).address;
    } catch {
      lapor('GAGAL', 'CHAIN_RECORDER_PRIVATE_KEY bukan private key yang valid', 'Isi dengan 0x diikuti 64 karakter hex.');
      return;
    }
    if (AKUN_HARDHAT.includes(recorder.toLowerCase())) {
      lapor('GAGAL', `Wallet recorder ${pendek(recorder)} adalah akun uji Hardhat`, 'Kunci privatnya publik: siapa pun bisa menguras atau memakai wallet ini. Pakai wallet baru.');
    }

    const contract = new Contract(alamat, JEJAKPANGAN_BATCH_ABI, provider);
    const [punyaRole, saldo] = await Promise.all([
      contract.MINTER_ROLE().then((role) => contract.hasRole(role, recorder)),
      provider.getBalance(recorder),
    ]);
    if (punyaRole) lapor('OK', `Wallet recorder ${recorder} punya MINTER_ROLE`);
    else lapor(berat, `Wallet recorder ${recorder} TIDAK punya MINTER_ROLE`, 'Admin contract harus menjalankan grantRole(MINTER_ROLE, alamat ini).');

    // Biaya mint: mintBatch disimulasikan atas nama recorder (tanpa transaksi),
    // lalu dihargai dengan aturan fee yang sama dengan polygon.js (feeOverrides).
    try {
      const tokenUji = BigInt(Date.now()) * 1000n + 777n; // jauh di atas token_id sungguhan
      const gas = await contract.mintBatch.estimateGas(tokenUji, 1n, id('cek-integrasi'), 'bafkreicekintegrasi', { from: recorder });
      const fee = await provider.getFeeData();
      const lantai = parseUnits(String(config.chainMinPriorityGwei || 0), 'gwei');
      const tip = fee.maxPriorityFeePerGas && fee.maxPriorityFeePerGas > lantai ? fee.maxPriorityFeePerGas : lantai;
      const maksPerGas = (blok.baseFeePerGas ?? fee.gasPrice ?? 0n) * 2n + tip;
      const biaya = gas * maksPerGas;
      const muat = biaya > 0n ? Number(saldo / biaya) : Number.POSITIVE_INFINITY;
      const ket =
        `Saldo recorder ${Number(formatEther(saldo)).toFixed(4)} POL; 1 mint ~${gas} gas, maks ${Number(formatEther(biaya)).toFixed(4)} POL ` +
        `(${Math.round(Number(formatUnits(maksPerGas, 'gwei')))} gwei) -> cukup untuk ${muat} mint`;
      if (muat < 1) lapor(berat, ket, 'Isi POL ke wallet recorder (faucet Amoy atau transfer).');
      else if (muat < 20) lapor('WARN', ket, 'Saldo menipis. Serah terima dan konfirmasi terima juga butuh gas; isi ulang sebelum go-live.');
      else lapor('OK', ket);
    } catch (e) {
      const nama = e.revert?.name ?? (e.data ? contract.interface.parseError(e.data)?.name : null) ?? pesanGalat(e);
      lapor(berat, `Simulasi mintBatch oleh recorder ditolak: ${nama}`, 'Wallet recorder belum bisa mencatat batch ke contract.');
    }

    if (!(await dbTersedia())) {
      lapor('INFO', 'Pencocokan batch dengan contract dilewati (database tidak tersedia)');
      return;
    }
    // Adapter simulasi menyimpan setiap "transaksi"-nya di chain_records. Batch
    // yang tx_hash-nya tidak ada di sana dicatat lewat adapter polygon, jadi
    // harus ada di contract dengan hash dan CID yang sama.
    const { rows: nyata } = await pool.query(
      `select b.token_id, b.data_hash, b.metadata_cid, b.ipfs_cid, b.tx_hash from batches b
       where b.token_id is not null and b.tx_hash is not null
         and not exists (select 1 from chain_records c where c.tx_hash = b.tx_hash)
       order by b.token_id`
    );
    const { simulasi } = (
      await pool.query(`select count(*)::int simulasi from batches b where exists (select 1 from chain_records c where c.tx_hash = b.tx_hash)`)
    ).rows[0];
    let cocok = 0;
    for (const b of nyata) {
      const v = await contract.verifyBatch(BigInt(b.token_id));
      if (v.exists && normHex(v.dataHash) === normHex(b.data_hash) && [b.metadata_cid, b.ipfs_cid].includes(v.ipfsCID)) cocok += 1;
      else {
        lapor(
          'GAGAL',
          `Batch token ${b.token_id}: ${v.exists ? 'hash atau CID di contract berbeda dengan database' : 'tidak ada di contract'}`,
          'Database dan blockchain tidak sinkron. Jangan tampilkan batch ini sebagai terverifikasi sebelum diselidiki.'
        );
      }
    }
    if (nyata.length) lapor(cocok === nyata.length ? 'OK' : 'INFO', `${cocok} dari ${nyata.length} batch on-chain cocok dengan database (hash + CID)`);
    lapor('INFO', `${simulasi} batch tercatat lewat simulasi (chain_records), tidak ada di Amoy`);

    // RPC publik sering membuang index transaksi lama. Data di contract tetap
    // aman; yang terdampak hanya txStatus di GET /batches/:id/tx.
    const terlama = nyata[0];
    if (terlama && !(await provider.getTransactionReceipt(terlama.tx_hash))) {
      lapor(
        'INFO',
        `RPC ${rpcHost} tidak menyimpan riwayat transaksi lama (tx batch token ${terlama.token_id} tidak ditemukan, padahal datanya ada di contract). ` +
          'Untuk batch lama, GET /batches/:id/tx mengembalikan txStatus.found=false walau onChain=true. Butuh riwayat penuh: pakai RPC dengan index tx lengkap.'
      );
    }
  } catch (e) {
    lapor(berat, `Pemeriksaan blockchain terhenti: ${pesanGalat(e)}`);
  } finally {
    provider.destroy();
  }
}

// ── IPFS (Pinata) ───────────────────────────────────────────────────────
// Pinata tidak menjelaskan kenapa JWT ditolak. Field yang hilang dari payload
// biasanya tanda JWT terpotong atau ada karakter yang berubah saat disalin.
function petunjukJwt(jwt) {
  if (jwt !== config.PINATA_JWT) return 'ada spasi di awal/akhir nilai PINATA_JWT';
  const potong = jwt.split('.');
  if (potong.length !== 3) return `bukan JWT (${potong.length} bagian, seharusnya 3)`;
  let isi;
  try {
    isi = JSON.parse(Buffer.from(potong[1], 'base64url').toString('utf8'));
  } catch {
    return 'bagian tengah JWT tidak bisa dibaca (terpotong?)';
  }
  if (isi.exp && isi.exp * 1000 < Date.now()) return `JWT kedaluwarsa sejak ${new Date(isi.exp * 1000).toISOString().slice(0, 10)}`;
  const hilang = ['userInformation', 'authenticationType', 'scopedKeyKey', 'scopedKeySecret', 'iat'].filter((k) => !(k in isi));
  if (hilang.length) return `field ${hilang.join(', ')} tidak ada di payload: kemungkinan karakter JWT berubah saat disalin`;
  return '';
}

async function cekIpfs() {
  judulBagian('IPFS (Pinata)');
  // services/ipfs/index.js memakai Pinata begitu PINATA_JWT terisi; JWT yang
  // ditolak berarti setiap unggahan foto dan metadata batch gagal.
  if (!config.PINATA_JWT) {
    lapor(config.isProd ? 'WARN' : 'INFO', 'PINATA_JWT kosong: foto dan metadata disimpan sebagai CID simulasi', 'Isi PINATA_JWT untuk menyimpan ke IPFS sungguhan.');
    return;
  }
  const jwt = config.PINATA_JWT.trim();
  const H = { Authorization: `Bearer ${jwt}` };
  let jwtDiterima = false;
  try {
    const res = await batas(fetch('https://api.pinata.cloud/data/testAuthentication', { headers: H }), 15_000, 'Pinata');
    if (res.ok) {
      jwtDiterima = true;
      lapor('OK', 'JWT Pinata diterima');
    } else {
      const teks = await res.text();
      let alasan = '';
      try {
        const j = JSON.parse(teks);
        alasan = j.error?.details ?? j.error?.reason ?? j.error ?? j.message ?? '';
      } catch {
        alasan = teks.slice(0, 80);
      }
      const petunjuk = petunjukJwt(jwt);
      if (res.status === 403) {
        jwtDiterima = true;
        lapor('WARN', `JWT valid tapi tidak diizinkan memanggil testAuthentication (HTTP 403)`, 'Jalankan dengan --uji-pin untuk memastikan key boleh mengunggah.');
      } else {
        lapor(
          'GAGAL',
          `Pinata menolak JWT (HTTP ${res.status}${alasan ? `: ${alasan}` : ''})${petunjuk ? `; ${petunjuk}` : ''}`,
          'Buat API key baru di app.pinata.cloud > API Keys (izin pinFileToIPFS, pinJSONToIPFS, unpin), salin JWT-nya, lalu jalankan node Backend/scripts/pasang-pinata.mjs (menguji lalu memasangnya ke .env). Restart Backend sesudahnya.'
        );
      }
    }
  } catch (e) {
    lapor('GAGAL', `Pinata tidak bisa dihubungi: ${pesanGalat(e)}`, 'Periksa koneksi internet server.');
  }

  if (opsi['uji-pin'] && jwtDiterima) {
    try {
      const res = await batas(
        fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
          method: 'POST',
          headers: { ...H, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pinataContent: { app: 'jejakpangan', uji: 'cek-integrasi', waktu: new Date().toISOString() },
            pinataMetadata: { name: 'cek-integrasi (boleh dihapus)', keyvalues: { app: 'jejakpangan-uji' } },
            pinataOptions: { cidVersion: 1 },
          }),
        }),
        30_000,
        'Pinata'
      );
      if (!res.ok) {
        lapor('GAGAL', `Uji unggah JSON ditolak (HTTP ${res.status})`, 'Key tidak punya izin pinJSONToIPFS. Buat key dengan izin unggah.');
      } else {
        const { IpfsHash } = await res.json();
        lapor('OK', `Uji unggah JSON berhasil (${pendek(IpfsHash, 14)})`);
        const hapus = await fetch(`https://api.pinata.cloud/pinning/unpin/${IpfsHash}`, { method: 'DELETE', headers: H });
        if (hapus.ok) lapor('OK', 'File uji sudah dihapus lagi');
        else lapor('WARN', `File uji belum terhapus (HTTP ${hapus.status})`, 'Hapus manual di dashboard Pinata (nama: cek-integrasi), atau beri key izin unpin.');
      }
    } catch (e) {
      lapor('GAGAL', `Uji unggah gagal: ${pesanGalat(e)}`);
    }
  } else if (opsi['uji-pin']) {
    lapor('INFO', 'Uji unggah dilewati karena JWT ditolak');
  }

  // Gateway memakai key terpisah (PINATA_GATEWAY_KEY); halaman verifikasi
  // publik memuat foto dan metadata lewat gateway ini.
  if (!(await dbTersedia())) {
    lapor('INFO', 'Uji gateway dilewati (database tidak tersedia untuk mencari CID)');
    return;
  }
  const { rows: cid } = await pool.query(
    `select cid, cid like 'bafysim%' simulasi from (
       select cid from ipfs_files
       union select ipfs_cid from batch_photos where ipfs_cid is not null
       union select metadata_cid from batches where metadata_cid is not null
       union select ipfs_cid from batches where ipfs_cid is not null) s`
  );
  const asli = cid.filter((r) => !r.simulasi);
  const jumlahSimulasi = cid.length - asli.length;
  const gateway = config.PINATA_GATEWAY.replace(/\/$/, '');
  if (!asli.length) {
    lapor('INFO', `Belum ada CID IPFS asli di database untuk menguji gateway ${hostDari(gateway)}`);
  } else {
    try {
      const res = await batas(
        fetch(`${gateway}/ipfs/${asli[0].cid}`, {
          headers: { ...(config.PINATA_GATEWAY_KEY ? { 'x-pinata-gateway-token': config.PINATA_GATEWAY_KEY } : {}), Range: 'bytes=0-0' },
        }),
        20_000,
        'Gateway'
      );
      await res.body?.cancel();
      if (res.ok) lapor('OK', `Gateway ${hostDari(gateway)} bisa membuka file dari database (${pendek(asli[0].cid, 14)})`);
      else lapor('GAGAL', `Gateway ${hostDari(gateway)} menolak (HTTP ${res.status})`, 'Periksa PINATA_GATEWAY dan PINATA_GATEWAY_KEY. Foto di halaman verifikasi tidak akan tampil.');
    } catch (e) {
      lapor('GAGAL', `Gateway ${hostDari(gateway)} tidak bisa dihubungi: ${pesanGalat(e)}`);
    }
  }
  if (jumlahSimulasi) {
    lapor('INFO', `${jumlahSimulasi} CID di database adalah CID simulasi (awalan bafysim), dari masa mode simulasi; tidak bisa dibuka lewat gateway`);
  }
}

// ── IoT ─────────────────────────────────────────────────────────────────
async function cekIot() {
  judulBagian('IoT (MQTT + data perangkat)');
  const prefix = config.MQTT_TOPIC_PREFIX;

  // Arsitektur go-live: broker RiceGrader ada di LAN pabrik dan tidak dibuka ke
  // internet, jadi Backend di hosting tidak subscribe MQTT. Data masuk lewat
  // jembatan HTTP (scripts/jembatan-ricegrader.mjs) yang berjalan di server RiceGrader.
  if (!config.MQTT_URL) {
    lapor('INFO', 'MQTT_URL kosong: Backend tidak memakai broker; data RiceGrader masuk lewat jembatan HTTP (POST /iot/results)');
  } else {
    let url = null;
    try {
      url = new URL(config.MQTT_URL);
    } catch {
      lapor('GAGAL', 'MQTT_URL tidak valid', 'Contoh: mqtts://broker.contoh.id:8883');
    }
    if (url) {
      const lokal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
      if (lokal && config.isProd) {
        lapor(
          'GAGAL',
          `Backend production memakai broker lokal ${url.host}`,
          'Kosongkan MQTT_URL di production. Data RiceGrader masuk lewat jembatan HTTP (Backend/README.md, "Jembatan RiceGrader").'
        );
      } else if (lokal) {
        lapor('INFO', `Broker dev lokal ${url.host} (simulator dan pengujian). Data RiceGrader asli masuk lewat jembatan HTTP, bukan broker ini`);
      } else {
        if (url.protocol === 'mqtt:' || url.protocol === 'ws:') {
          lapor('WARN', `Broker ${url.host} tanpa TLS (${url.protocol}//)`, 'Username/password dan data perangkat terkirim tanpa enkripsi. Pakai mqtts:// (port 8883).');
        }
        if (!config.MQTT_USERNAME) {
          lapor('WARN', `Broker ${url.host} tanpa MQTT_USERNAME`, 'Bila broker tidak mewajibkan login, siapa pun bisa mengirim data palsu ke topik perangkat.');
        }
      }

      // clientId sendiri dan clean:true. Memakai MQTT_CLIENT_ID milik Backend
      // akan menendang sesi persisten Backend (clean:false) dari broker.
      const t0 = Date.now();
      const client = mqtt.connect(config.MQTT_URL, {
        clientId: `cek-integrasi-${randomUUID().slice(0, 8)}`,
        clean: true,
        username: config.MQTT_USERNAME || undefined,
        password: config.MQTT_PASSWORD || undefined,
        reconnectPeriod: 0,
        connectTimeout: 8_000,
      });
      try {
        await batas(
          new Promise((berhasil, gagal) => {
            client.once('connect', berhasil);
            client.once('error', gagal);
            client.once('close', () => gagal(new Error('koneksi ditutup broker')));
          }),
          10_000,
          'Broker MQTT'
        );
        lapor('OK', `Tersambung ke broker ${url.host} (${Date.now() - t0} ms)`);

        // Pesan retained (mis. status terakhir perangkat) datang begitu berlangganan.
        const terlihat = new Set();
        client.on('message', (topic) => {
          const p = topic.split('/').slice(prefix.split('/').length);
          if (p[0] === 'devices' && p[1]) terlihat.add(`${p[1]}:${p.slice(2).join('/')}`);
        });
        await new Promise((selesai) => client.subscribe(`${prefix}/devices/+/+`, { qos: 0 }, () => selesai()));
        await new Promise((selesai) => setTimeout(selesai, 2_500));
        lapor(
          'INFO',
          terlihat.size
            ? `Pesan retained di ${prefix}/devices/+/+: ${[...terlihat].join(', ')}`
            : `Tidak ada pesan retained di ${prefix}/devices/+/+ (wajar bila perangkat tidak mengirim status retained)`
        );
      } catch (e) {
        lapor(
          'GAGAL',
          `Tidak bisa tersambung ke broker ${url.host}: ${pesanGalat(e)}`,
          lokal ? 'Broker lokal belum jalan: npm run dev:mqtt (atau npm run dev:all).' : 'Periksa alamat, port, dan username/password broker.'
        );
      } finally {
        client.end(true);
      }
    }
  }

  if (config.isProd && config.IOT_API_KEY.length < 24) {
    lapor('WARN', `IOT_API_KEY hanya ${config.IOT_API_KEY.length} karakter`, 'Kunci ini mengautentikasi perangkat lewat HTTP. Pakai string acak minimal 32 karakter.');
  }

  if (!(await dbTersedia())) {
    lapor('INFO', 'Data perangkat di database dilewati (database tidak tersedia)');
    return;
  }
  // Hasil IoT dipasangkan ke batch yang sedang digiling di MILL_DEVICE_ID, jadi
  // ID ini harus sama dengan DEVICE_ID Raspberry Pi RiceGrader.
  const mesin = config.MILL_DEVICE_ID;
  if (mesin === 'gateway-01') {
    lapor(
      config.isProd ? 'WARN' : 'INFO',
      'MILL_DEVICE_ID=gateway-01 (ID bawaan simulator)',
      'Dengan RiceGrader asli, samakan MILL_DEVICE_ID dengan DEVICE_ID Raspberry Pi (ricegrader-001).'
    );
  }
  const { rows: perangkat } = await pool.query('select device_id, label, online, last_seen_at from iot_devices order by last_seen_at desc nulls last');
  if (!perangkat.some((d) => d.device_id === mesin)) {
    lapor('INFO', `Perangkat penggilingan ${mesin} (MILL_DEVICE_ID) belum pernah mengirim data. Pastikan DEVICE_ID di Raspberry Pi = ${mesin} dan jembatan RiceGrader berjalan`);
  }
  for (const d of perangkat) {
    lapor(
      'INFO',
      `Perangkat ${d.device_id}${d.device_id === mesin ? ' [MILL_DEVICE_ID]' : ''}${d.label ? ` (${d.label})` : ''}: ${d.online ? 'online' : 'offline'}, terakhir terlihat ${umur(d.last_seen_at)}`
    );
  }
  const r = (
    await pool.query(
      `select max(received_at) terakhir, count(*) filter (where received_at > now() - interval '24 hours')::int sehari from iot_readings`
    )
  ).rows[0];
  lapor('INFO', `Reading terakhir diterima ${umur(r.terakhir)}; ${r.sehari} reading dalam 24 jam`);
  const { rows: yatim } = await pool.query(
    `select reason, count(*)::int n, max(received_at) terakhir from orphan_readings
     where received_at > now() - interval '7 days' group by reason order by n desc`
  );
  if (yatim.length) {
    const baru = yatim.some((o) => Date.now() - new Date(o.terakhir).getTime() < 86_400_000);
    lapor(
      baru ? 'WARN' : 'INFO',
      `Pesan perangkat yang ditolak (orphan_readings) 7 hari terakhir: ${yatim.map((o) => `${o.reason} x${o.n}`).join(', ')}`,
      'Topik atau payload dari perangkat tidak sesuai kontrak. Lihat isi payload di tabel orphan_readings.'
    );
  }
}

// ── Jalankan ────────────────────────────────────────────────────────────
const modeIpfs = config.PINATA_JWT ? 'pinata' : 'simulasi';
console.log(
  `Cek integrasi JejakPangan | NODE_ENV=${config.NODE_ENV} | chain=${config.CHAIN_MODE} | ipfs=${modeIpfs} | mqtt=${config.MQTT_URL ? hostDari(config.MQTT_URL) : 'mati'}`
);
try {
  if (bagian.has('db')) await cekDatabase();
  if (bagian.has('chain')) await cekChain();
  if (bagian.has('ipfs')) await cekIpfs();
  if (bagian.has('iot')) await cekIot();
} finally {
  await pool.end().catch(() => {});
}

const jumlah = (s) => temuan.filter((t) => t.status === s).length;
console.log(`\nRingkasan: ${jumlah('OK')} OK, ${jumlah('WARN')} peringatan, ${jumlah('GAGAL')} gagal`);
for (const t of temuan.filter((x) => x.status === 'GAGAL')) console.log(`  ${LABEL.GAGAL} ${t.judul}`);
process.exit(jumlah('GAGAL') ? 1 : 0);
