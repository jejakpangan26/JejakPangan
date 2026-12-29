import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { Interface, Wallet, verifyMessage } from 'ethers';
import { buildSiweMessage, siweAsal } from '../src/auth/providers/wallet.js';
import { config } from '../src/config.js';
import { qrPng, qrSvg, qrVersion, susunQr } from '../src/services/qr.js';
import { bacaPng } from '../src/lib/png.js';
import { nilaiScan } from '../src/services/scanAnomali.js';
import { parseTopic } from '../src/services/mqtt.js';
import { JEJAKPANGAN_BATCH_ABI } from '../src/services/chain/abi.js';
import { custodyAddress } from '../src/services/chain/custody.js';
import { buatLaporan } from '../src/services/handoff.js';
import { addDays, todayJakarta } from '../src/lib/dates.js';
import { newFarmerId } from '../src/lib/ids.js';
import { fetchFromGateway } from '../src/services/ipfs/pinata.js';

describe('Sign-In with Ethereum (EIP-4361)', () => {
  // Wallet acak: test hanya butuh pasangan kunci yang konsisten, bukan alamat tertentu.
  const wallet = Wallet.createRandom();
  const pesan = buildSiweMessage({
    domain: 'localhost:5173',
    address: wallet.address,
    statement: 'Masuk ke dasbor JejakPangan.',
    uri: 'http://localhost:5173',
    chainId: 80002,
    nonce: 'ABCDEFGH12345678',
    issuedAt: '2026-09-24T03:00:00.000Z',
    expirationTime: '2026-09-24T03:05:00.000Z',
  });

  it('mengikuti tata bahasa EIP-4361', () => {
    const baris = pesan.split('\n');
    expect(baris[0]).toBe('localhost:5173 wants you to sign in with your Ethereum account:');
    expect(baris[1]).toBe(wallet.address);
    expect(baris[2]).toBe('');
    expect(baris[4]).toBe('');
    expect(baris.slice(5)).toEqual([
      'URI: http://localhost:5173',
      'Version: 1',
      'Chain ID: 80002',
      'Nonce: ABCDEFGH12345678',
      'Issued At: 2026-09-24T03:00:00.000Z',
      'Expiration Time: 2026-09-24T03:05:00.000Z',
    ]);
  });

  it('tanda tangan personal_sign bisa dipulihkan ke alamat penandatangan', async () => {
    const sig = await wallet.signMessage(pesan);
    expect(verifyMessage(pesan, sig)).toBe(wallet.address);
    // Pesan yang diubah satu karakter memulihkan alamat lain.
    expect(verifyMessage(pesan.replace('80002', '80001'), sig)).not.toBe(wallet.address);
  });

  describe('domain pesan mengikuti origin Frontend yang terdaftar', () => {
    const bawaan = { domain: config.SIWE_DOMAIN, uri: config.SIWE_URI };
    const asli = config.corsOrigins;
    beforeAll(() => {
      config.corsOrigins = ['https://jejakpangan.com', 'https://www.jejakpangan.com'];
    });
    afterAll(() => {
      config.corsOrigins = asli;
    });

    it('www dan domain utama masing-masing mendapat domainnya sendiri', () => {
      expect(siweAsal('https://www.jejakpangan.com')).toEqual({
        domain: 'www.jejakpangan.com',
        uri: 'https://www.jejakpangan.com',
      });
      expect(siweAsal('https://jejakpangan.com')).toEqual({ domain: 'jejakpangan.com', uri: 'https://jejakpangan.com' });
    });

    it('origin tak terdaftar atau tanpa Origin memakai SIWE_DOMAIN/SIWE_URI', () => {
      expect(siweAsal('https://jejakpangan.com.situs-palsu.test')).toEqual(bawaan);
      expect(siweAsal('http://jejakpangan.com')).toEqual(bawaan);
      expect(siweAsal(undefined)).toEqual(bawaan);
      expect(siweAsal('null')).toEqual(bawaan);
    });
  });
});

describe('QR Code (F-04)', () => {
  const KODE = '0123456789abcdef';

  it('URL dengan kode acak muat di QR versi 4-Q', () => {
    expect(qrVersion(`https://jejakpangan.com/v/${KODE}`)).toBeLessThanOrEqual(4);
  });

  it('PNG membawa chunk pHYs 300 dpi tepat setelah IHDR', async () => {
    const { buffer, widthPx } = await qrPng(KODE, { sizeCm: 3 });
    expect(widthPx).toBe(354);
    expect(buffer.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(buffer.subarray(37, 41).toString('ascii')).toBe('pHYs');
    expect(buffer.readUInt32BE(41)).toBe(11811); // piksel per meter = 300 dpi
    expect(buffer.readUInt8(49)).toBe(1);
  });

  it('SVG berisi URL verifikasi yang benar', async () => {
    const { svg, text } = await qrSvg(KODE);
    expect(text).toBe(`https://jejakpangan.id/v/${KODE}`);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<image href="data:image/png;base64,');
  });

  it('modul di tengah dikosongkan untuk logo, finder pattern tetap utuh', () => {
    const qr = susunQr(`https://jejakpangan.com/v/${KODE}`);
    const tengah = (qr.n - 1) / 2;
    for (let d = -3; d <= 3; d += 1) {
      expect(qr.gelap(tengah + d, tengah)).toBe(false);
      expect(qr.gelap(tengah, tengah + d)).toBe(false);
    }
    // Sudut finder pattern kiri atas, kanan atas, kiri bawah
    expect(qr.gelap(0, 0) && qr.gelap(0, qr.n - 1) && qr.gelap(qr.n - 1, 0)).toBe(true);
    // Logo seluruhnya di dalam lubang 7 x 7 modul (versi 4)
    expect(qr.logo.w).toBeLessThanOrEqual(7);
  });

  it('PNG memuat logo berwarna di tengah, tepi tetap hitam-putih', async () => {
    const { buffer, widthPx } = await qrPng(KODE, { sizeCm: 3 });
    const { rgb } = bacaPng(buffer);
    const piksel = (x, y) => [...rgb.subarray((y * widthPx + x) * 3, (y * widthPx + x) * 3 + 3)];
    const warnaBerbeda = (x, y) => new Set(piksel(x, y)).size > 1;
    let berwarna = 0;
    const c = Math.floor(widthPx / 2);
    for (let y = c - 20; y <= c + 20; y += 1) for (let x = c - 20; x <= c + 20; x += 1) if (warnaBerbeda(x, y)) berwarna += 1;
    expect(berwarna).toBeGreaterThan(200);
    expect(warnaBerbeda(40, 40)).toBe(false);
  });
});

describe('deteksi scan tidak wajar', () => {
  const BATAS = { maksPerKemasan: 5, lonjakanJumlah: 20, lonjakanMenit: 10 };
  const nilai = (x) => nilaiScan({ tokenId: 7, status: 'distributed', unitCount: 48, total: 1, dalamJendela: 1, ...x }, BATAS);
  const jenis = (x) => nilai(x).map((t) => t.alertType);

  it('scan wajar tidak menghasilkan apa-apa', () => {
    expect(jenis({ total: 240, dalamJendela: 19 })).toEqual([]);
  });

  it('batch yang sudah ditolak masih dipindai', () => {
    expect(jenis({ status: 'rejected' })).toEqual(['scan_rejected_batch']);
  });

  it('scan melebihi jumlah kemasan x batas, naik bertingkat kelipatan dua', () => {
    expect(nilai({ total: 241 })[0]).toMatchObject({ alertType: 'scan_excess', threshold: 240, actual: 241 });
    expect(nilai({ total: 480 })[0].threshold).toBe(240);
    expect(nilai({ total: 481 })[0].threshold).toBe(480);
    expect(nilai({ total: 5000 })[0].threshold).toBe(3840);
  });

  it('batch tanpa jumlah kemasan tidak dinilai berlebih', () => {
    expect(jenis({ unitCount: 0, total: 9999 })).toEqual([]);
  });

  it('lonjakan dalam jendela waktu', () => {
    expect(nilai({ dalamJendela: 20 })[0]).toMatchObject({ alertType: 'scan_burst', actual: 20, threshold: 20 });
  });
});

describe('topik MQTT', () => {
  it('mengenali topik perangkat', () => {
    expect(parseTopic('jejakpangan/devices/gateway-01/readings')).toEqual({ deviceId: 'gateway-01', kind: 'readings' });
    expect(parseTopic('jejakpangan/devices/gateway-01/result')).toEqual({ deviceId: 'gateway-01', kind: 'result' });
  });

  it('mengabaikan topik yang diterbitkan backend sendiri dan topik asing', () => {
    expect(parseTopic('jejakpangan/devices/gateway-01/cmd')).toBeNull();
    expect(parseTopic('jejakpangan/devices/gateway-01/state')).toBeNull();
    expect(parseTopic('lain/devices/gateway-01/readings')).toBeNull();
    expect(parseTopic('jejakpangan/devices/../readings/x')).toBeNull();
  });
});

describe('blockchain', () => {
  it('alamat kustodi deterministik; wallet terdaftar didahulukan', () => {
    const a = custodyAddress({ id: 'd1', wallet_address: null });
    expect(a).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(custodyAddress({ id: 'd1', wallet_address: null })).toBe(a);
    expect(custodyAddress({ id: 'd2', wallet_address: null })).not.toBe(a);
    expect(custodyAddress({ id: 'd1', wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' })).toBe(
      '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
    );
  });

  it('hash laporan serah terima tidak bergantung urutan field', () => {
    const a = buatLaporan({ batchId: 1, condition: 'Baik', notes: null });
    const b = buatLaporan({ notes: null, condition: 'Baik', batchId: '1' });
    expect(a.hash).toBe(b.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  // ABI di Backend ditulis tangan supaya deploy Backend tidak butuh build
  // Hardhat. Test ini memastikan tidak menyimpang dari hasil compile.
  const artefak = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../Blockchain/artifacts/contracts/JejakPanganBatch.sol/JejakPanganBatch.json'
  );

  it.skipIf(!existsSync(artefak))('ABI backend cocok dengan hasil compile contract', () => {
    const compiled = new Interface(JSON.parse(readFileSync(artefak, 'utf8')).abi);
    const backend = new Interface(JEJAKPANGAN_BATCH_ABI);
    backend.forEachFunction((f) => {
      expect(compiled.getFunction(f.selector)?.format('full'), f.name).toBe(f.format('full'));
    });
    backend.forEachEvent((e) => {
      expect(compiled.getEvent(e.topicHash)?.format('full'), e.name).toBe(e.format('full'));
    });
    backend.forEachError((e) => {
      expect(compiled.getError(e.selector)?.format('full'), e.name).toBe(e.format('full'));
    });
  });
});

describe('helper', () => {
  it('tanggal WIB: 23.30 UTC sudah hari berikutnya di Jakarta', () => {
    expect(todayJakarta(new Date('2026-09-23T23:30:00Z'))).toBe('2026-09-24');
    expect(todayJakarta(new Date('2026-09-23T16:59:00Z'))).toBe('2026-09-23');
  });

  it('addDays melintasi batas bulan', () => {
    expect(addDays('2026-09-01', -30)).toBe('2026-08-02');
  });

  it('farmerId anonim berformat PTN-XXXXXXXX tanpa huruf ambigu', () => {
    for (let i = 0; i < 50; i += 1) expect(newFarmerId()).toMatch(/^PTN-[0-9A-HJKMNP-TV-Z]{8}$/);
  });
});

describe('gateway Pinata (GET /files/:cid)', () => {
  let server;
  let gateway;
  const KEY = 'kunci-gateway-uji';

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.headers['x-pinata-gateway-token'] !== KEY) {
        res.writeHead(401).end('This content cannot be requested through the gateway you are using - ERR_ID:00024');
      } else if (req.url === '/ipfs/besar') {
        res.writeHead(200, { 'content-length': String(7 * 1024 * 1024) }).end();
      } else if (req.url === '/ipfs/lambat') {
        // tidak pernah menjawab
      } else {
        res.writeHead(200, { 'content-type': 'image/png' }).end(`isi ${req.url}`);
      }
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    gateway = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('mengirim gateway key lewat header, bukan query string', async () => {
    const data = await fetchFromGateway('bafkreiabc', { gateway, key: KEY });
    expect(data.toString()).toBe('isi /ipfs/bafkreiabc');
  });

  it('tanpa key yang benar -> 502 IPFS_UNAVAILABLE, bukan 401 yang diteruskan ke klien', async () => {
    await expect(fetchFromGateway('bafkreiabc', { gateway, key: 'salah' })).rejects.toMatchObject({ status: 502, code: 'IPFS_UNAVAILABLE' });
  });

  it('menolak file di atas batas dan request yang menggantung', async () => {
    await expect(fetchFromGateway('besar', { gateway, key: KEY })).rejects.toMatchObject({ status: 502 });
    await expect(fetchFromGateway('lambat', { gateway, key: KEY, timeoutMs: 200 })).rejects.toMatchObject({ status: 502, details: 'Timeout 200 ms' });
  });
});
