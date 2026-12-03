import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { Interface, Wallet, verifyMessage } from 'ethers';
import { buildSiweMessage, siweAsal } from '../src/auth/providers/wallet.js';
import { config } from '../src/config.js';
import { qrPng, qrSvg, qrVersion } from '../src/services/qr.js';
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
  it('URL verifikasi muat di QR versi 4-M sampai tokenId miliaran', () => {
    expect(qrVersion('https://jejakpangan.id/verify/1')).toBeLessThanOrEqual(4);
    expect(qrVersion('https://jejakpangan.id/verify/9999999999')).toBeLessThanOrEqual(4);
  });

  it('URL dengan UUID tidak muat di versi 4 -- alasan tokenId dipakai di QR', () => {
    expect(qrVersion('https://jejakpangan.id/verify/3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBeGreaterThan(4);
  });

  it('PNG membawa chunk pHYs 300 dpi tepat setelah IHDR', async () => {
    const { buffer, widthPx } = await qrPng(12, { sizeCm: 3 });
    expect(widthPx).toBe(354);
    expect(buffer.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(buffer.subarray(37, 41).toString('ascii')).toBe('pHYs');
    expect(buffer.readUInt32BE(41)).toBe(11811); // piksel per meter = 300 dpi
    expect(buffer.readUInt8(49)).toBe(1);
  });

  it('SVG berisi URL verifikasi yang benar', async () => {
    const { svg, text } = await qrSvg(12);
    expect(text).toBe('https://jejakpangan.id/verify/12');
    expect(svg.startsWith('<svg')).toBe(true);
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
