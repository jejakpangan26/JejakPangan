import { describe, it, expect } from 'vitest';
import {
  JEDA_FILTER_SPAM_MS,
  adalahMetaMask,
  akunSesiWc,
  ikonAman,
  kodeGalat,
  pesanGalatWallet,
  ringkasAlamat,
  tandaTanganSah,
  urutkanWallet,
  utf8KeHex,
} from './walletLogin';

const A = '0xf1912c0000000000000000000000000000a96fa0';
const B = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

describe('urutkanWallet', () => {
  it('MetaMask di depan, sisanya tetap urut', () => {
    const daftar = [
      { id: 'com.binance.wallet', rdns: 'com.binance.wallet' },
      { id: 'app.slush', rdns: 'app.slush' },
      { id: 'io.metamask', rdns: 'io.metamask' },
    ];
    expect(urutkanWallet(daftar).map((w) => w.id)).toEqual(['io.metamask', 'com.binance.wallet', 'app.slush']);
    expect(daftar[0].id).toBe('com.binance.wallet'); // masukan tidak diubah
  });
  it('mengenali MetaMask Flask dan browser di aplikasi MetaMask', () => {
    expect(adalahMetaMask({ rdns: 'io.metamask.flask' })).toBe(true);
    expect(adalahMetaMask({ rdns: 'io.metamask.mobile' })).toBe(true);
    expect(adalahMetaMask({ rdns: 'com.binance.wallet' })).toBe(false);
    expect(adalahMetaMask({})).toBe(false);
  });
});

describe('ikonAman', () => {
  it('hanya data URI gambar', () => {
    expect(ikonAman('data:image/svg+xml;base64,PHN2Zy8+')).toBe('data:image/svg+xml;base64,PHN2Zy8+');
    expect(ikonAman('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(ikonAman('https://contoh.test/ikon.png')).toBeNull();
    expect(ikonAman('javascript:alert(1)')).toBeNull();
    expect(ikonAman(null)).toBeNull();
  });
});

describe('utf8KeHex dan tanda tangan', () => {
  it('mengubah teks UTF-8 ke hex berawalan 0x', () => {
    expect(utf8KeHex('test')).toBe('0x74657374');
    expect(utf8KeHex('é')).toBe('0xc3a9');
  });
  it('tanda tangan sah hanya 65 byte hex', () => {
    expect(tandaTanganSah('0x' + 'ab'.repeat(65))).toBe(true);
    expect(tandaTanganSah('0x' + 'ab'.repeat(64))).toBe(false);
    expect(tandaTanganSah({ signature: '0x' })).toBe(false);
  });
  it('meringkas alamat', () => {
    expect(ringkasAlamat(A)).toBe('0xf191...6fa0');
    expect(ringkasAlamat('')).toBe('');
  });
});

describe('kodeGalat', () => {
  it('membaca kode dari beberapa letak', () => {
    expect(kodeGalat({ code: 4001 })).toBe(4001);
    expect(kodeGalat({ data: { originalError: { code: 4100 } } })).toBe(4100);
    expect(kodeGalat({ cause: { code: -32002 } })).toBe(-32002);
    expect(kodeGalat({ error: { code: 5000 } })).toBe(5000);
    expect(kodeGalat(undefined)).toBeUndefined();
  });
});

describe('pesanGalatWallet', () => {
  it('filter spam MetaMask: info + jeda 60 detik, bukan "belum diizinkan"', () => {
    const p = pesanGalatWallet({ code: 4100, message: 'Request blocked due to spam filter.' }, 'tanda');
    expect(p.jedaMs).toBe(JEDA_FILTER_SPAM_MS);
    expect(p.jenis).toBe('info');
    expect(p.pilihAkun).toBeUndefined();
    expect(p.teks).toMatch(/1 menit/);
  });
  it('4100 biasa: akun belum diizinkan, tawarkan pilih akun', () => {
    const p = pesanGalatWallet(
      { code: 4100, message: 'The requested account and/or method has not been authorized by the user.' },
      'tanda'
    );
    expect(p.pilihAkun).toBe(true);
    expect(p.jedaMs).toBeUndefined();
  });
  it('penolakan dibedakan per langkah', () => {
    expect(pesanGalatWallet({ code: 4001 }, 'akun').teks).toMatch(/sambung dibatalkan/);
    expect(pesanGalatWallet({ code: 4001 }, 'tanda').teks).toMatch(/tanda tangan dibatalkan/);
    expect(pesanGalatWallet({ code: 4001 }, 'pilihAkun').teks).toMatch(/Pemilihan akun dibatalkan/);
    expect(pesanGalatWallet({ code: 5000, message: 'User rejected.' }, 'tanda').jenis).toBe('info');
    expect(pesanGalatWallet({ code: 'ACTION_REJECTED' }, 'tanda').jenis).toBe('info');
  });
  it('-32002: masih ada permintaan yang menunggu', () => {
    const p = pesanGalatWallet({ code: -32002, message: 'Already processing eth_requestAccounts. Please wait.' }, 'akun');
    expect(p.teks).toMatch(/belum dijawab/);
  });
  it('extension diperbarui saat halaman terbuka', () => {
    expect(pesanGalatWallet(new Error('Extension context invalidated.'), 'akun').teks).toMatch(/Muat ulang halaman/);
  });
  it('galat lain menyertakan kode dan pesan asli', () => {
    const p = pesanGalatWallet({ code: -32603, message: 'Internal JSON-RPC error.' }, 'tanda');
    expect(p.teks).toMatch(/kode -32603: Internal JSON-RPC error\./);
    expect(pesanGalatWallet({}, 'tanda').teks).toMatch(/kode -: tanpa keterangan/);
  });
});

describe('akunSesiWc', () => {
  const sesi = (accounts) => ({ namespaces: { eip155: { accounts } } });

  it('memakai jaringan yang disetujui wallet, bukan Amoy', () => {
    expect(akunSesiWc(sesi([`eip155:1:${A}`]), A)).toEqual({ alamat: A, chain: 'eip155:1' });
  });
  it('mendahulukan alamat yang dicatat AppKit, tanpa peduli huruf besar', () => {
    const s = sesi([`eip155:137:${B}`, `eip155:137:${A}`]);
    expect(akunSesiWc(s, A.toUpperCase().replace('0X', '0x'))).toEqual({ alamat: A, chain: 'eip155:137' });
  });
  it('jatuh ke akun pertama bila alamat AppKit tidak ada di sesi', () => {
    expect(akunSesiWc(sesi([`eip155:80002:${B}`]), A)).toEqual({ alamat: B, chain: 'eip155:80002' });
  });
  it('null bila sesi kosong atau rusak', () => {
    expect(akunSesiWc(undefined, A)).toBeNull();
    expect(akunSesiWc(sesi([]), A)).toBeNull();
    expect(akunSesiWc(sesi(['solana:abc:xyz', 'eip155:1:bukan-alamat']), A)).toBeNull();
  });
});
