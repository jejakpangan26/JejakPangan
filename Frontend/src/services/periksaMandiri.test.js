import { describe, expect, it } from 'vitest';
import { periksaMandiri } from './periksaMandiri';
import { cidRawDariBytes, hashDariMetadata } from '../utils/verifikasiMandiri';

// ethers tiruan: cukup untuk Contract.verifyBatch / balanceOf. Alur yang sama
// sudah diuji terhadap node Hardhat sungguhan saat fitur ini dibuat.
function ethersTiruan(catatan) {
  return async () => ({
    Network: { from: (id) => ({ chainId: id }) },
    JsonRpcProvider: class {
      constructor(url) {
        this.url = url;
      }
      destroy() {}
    },
    Contract: class {
      constructor(address, _abi, provider) {
        this.provider = provider;
      }
      async verifyBatch() {
        if (catatan.rpcMati?.includes(this.provider.url)) throw new Error('fetch failed');
        return [`0x${catatan.dataHash}`, catatan.cid, 1764558000n, catatan.exists ?? true];
      }
      async balanceOf() {
        return catatan.dibakar ?? 0n;
      }
    },
  });
}

const HASH_INPUT = {
  hashVersion: '2',
  batchId: '69',
  farmerId: 'PTN-7K2M9QXA',
  riceVariety: 'IR64',
  harvestDate: '2026-11-30',
  qualityClass: 'Premium',
  weightKg: '250.00',
  unitCount: '50',
  moistureContentPct: '13.40',
  millingDegreePct: '100.00',
  headRicePct: '88.50',
  brokenGrainPct: '10.80',
  menirPct: '0.40',
  paddyGrainPer100g: '0.00',
  foreignMatterPct: '0.005',
};

async function siapkan() {
  const metadata = { name: 'JejakPangan Batch #69', properties: { hashVersion: '2', hashInput: HASH_INPUT, origin: { villageName: null }, sensor: null } };
  const bytes = new TextEncoder().encode(JSON.stringify(metadata));
  const cid = await cidRawDariBytes(bytes);
  const dataHash = await hashDariMetadata(metadata, cid);
  const verify = {
    batchId: 69,
    badge: { status: 'VERIFIED' },
    product: { riceVariety: 'IR64', harvestDate: '2026-11-30', qualityClass: 'Premium', weightKg: 250, unitCount: 50 },
    origin: { villageName: null },
    quality: {
      params: [
        { key: 'moistureContentPct', label: 'Kadar air', value: 13.4 },
        { key: 'millingDegreePct', label: 'Derajat sosoh', value: 100 },
        { key: 'headRicePct', label: 'Butir kepala', value: 88.5 },
        { key: 'brokenGrainPct', label: 'Butir patah', value: 10.8 },
        { key: 'menirPct', label: 'Butir menir', value: 0.4 },
        { key: 'paddyGrainPer100g', label: 'Butir gabah', value: 0 },
        { key: 'foreignMatterPct', label: 'Benda asing', value: 0.005 },
      ],
    },
    sensor: null,
    blockchain: {
      network: 'amoy',
      simulated: false,
      contractAddress: '0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75',
      metadataUrl: `https://jejakpangan.com/api/v1/files/${cid}`,
    },
  };
  const ambil = (isi = bytes) => async () => new Response(isi, { status: 200 });
  return { bytes, cid, dataHash, verify, ambil };
}

describe('periksaMandiri', () => {
  it('semua cocok: catatan on-chain, CID metadata, hash, dan data yang tampil', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const h = await periksaMandiri(verify, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash }) });
    expect(h.kesimpulan).toBe('cocok');
    expect(h.langkah.map((l) => [l.id, l.status])).toEqual([
      ['rantai', 'ok'],
      ['metadata', 'ok'],
      ['hash', 'ok'],
      ['tampilan', 'ok'],
    ]);
  });

  it('RPC pertama mati -> pindah ke RPC berikutnya', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const h = await periksaMandiri(verify, {
      ambil: ambil(),
      muatEthers: ethersTiruan({ cid, dataHash, rpcMati: ['https://polygon-amoy-bor-rpc.publicnode.com'] }),
    });
    expect(h.kesimpulan).toBe('cocok');
    expect(h.langkah[0].detail).toMatch(/rpc-amoy\.polygon\.technology/);
  });

  it('server menampilkan angka berbeda -> tidak cocok', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const palsu = { ...verify, product: { ...verify.product, qualityClass: 'MediumI' } };
    const h = await periksaMandiri(palsu, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash }) });
    expect(h.kesimpulan).toBe('tidak_cocok');
    expect(h.langkah.find((l) => l.id === 'tampilan')).toMatchObject({ status: 'gagal' });
  });

  it('metadata yang diubah ketahuan dari CID-nya', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const diubah = new TextEncoder().encode(new TextDecoder().decode((await siapkan()).bytes).replace('IR64', 'IR65'));
    const h = await periksaMandiri(verify, { ambil: ambil(diubah), muatEthers: ethersTiruan({ cid, dataHash }) });
    expect(h.kesimpulan).toBe('tidak_cocok');
    expect(h.langkah.find((l) => l.id === 'metadata').status).toBe('gagal');
  });

  it('batch yang di-burn: dibatalkan bila token ada di alamat mati', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const burned = { ...verify, badge: { status: 'BURNED' }, product: null };
    const h = await periksaMandiri(burned, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash, dibakar: 50n }) });
    expect(h.kesimpulan).toBe('dibatalkan');
    expect(h.langkah.map((l) => l.id)).toEqual(['rantai', 'burn']);
  });

  it('token sudah di-burn padahal halaman menyatakan terverifikasi -> tidak cocok', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const h = await periksaMandiri(verify, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash, dibakar: 50n }) });
    expect(h.kesimpulan).toBe('tidak_cocok');
    expect(h.langkah.find((l) => l.id === 'burn').status).toBe('gagal');
  });

  it('contract dari server berbeda dengan contract resmi -> ditandai', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const lain = { ...verify, blockchain: { ...verify.blockchain, contractAddress: '0x1111111111111111111111111111111111111111' } };
    const h = await periksaMandiri(lain, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash }) });
    expect(h.kesimpulan).toBe('tidak_cocok');
    expect(h.langkah[0]).toMatchObject({ id: 'contract', status: 'gagal' });
  });

  it('batch tidak ada di contract', async () => {
    const { cid, dataHash, verify, ambil } = await siapkan();
    const h = await periksaMandiri(verify, { ambil: ambil(), muatEthers: ethersTiruan({ cid, dataHash, exists: false }) });
    expect(h.kesimpulan).toBe('tidak_cocok');
  });

  it('mode simulasi tidak diperiksa ke jaringan publik', async () => {
    const { verify } = await siapkan();
    const h = await periksaMandiri({ ...verify, blockchain: { ...verify.blockchain, simulated: true } });
    expect(h.kesimpulan).toBe('tidak_didukung');
  });
});
