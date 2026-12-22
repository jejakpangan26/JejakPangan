import { describe, expect, it } from 'vitest';
import { keteranganOperator, nomorBatch, penggilinganBatch } from './nomorBatch';

describe('nomorBatch', () => {
  it('memakai nomor per operator bila ada', () => {
    expect(nomorBatch({ nomorOperator: 1, tokenId: 73 })).toBe('#1');
  });

  it('batch lama tanpa nomor operator memakai tokenId', () => {
    expect(nomorBatch({ nomorOperator: null, tokenId: 68 })).toBe('#68');
  });

  it('aman untuk data kosong', () => {
    expect(nomorBatch(null)).toBe('#-');
  });
});

describe('keteranganOperator', () => {
  it('nama operator dan nomor batch operator', () => {
    const b = { nomorOperator: 1, operator: { name: 'Hans Bima', millName: 'UD Sumber Beras' } };
    expect(keteranganOperator(b)).toBe('Hans Bima · Batch #1');
  });

  it('tanpa penggilingan atau nomor tetap terbaca', () => {
    expect(keteranganOperator({ operator: { name: 'Operator Demo' } })).toBe('Operator Demo');
  });

  it('null bila data operator tidak ada', () => {
    expect(keteranganOperator({ tokenId: 5 })).toBeNull();
  });
});

describe('penggilinganBatch', () => {
  it('memakai isian penggilingan pada batch lebih dulu', () => {
    expect(penggilinganBatch({ millName: 'UD Padi Jaya', operator: { millName: 'UD Lama' } })).toBe('UD Padi Jaya');
  });

  it('kembali ke penggilingan akun operator bila isian batch kosong', () => {
    expect(penggilinganBatch({ millName: '  ', operator: { millName: 'UD Sumber Beras' } })).toBe('UD Sumber Beras');
  });

  it('null bila keduanya kosong', () => {
    expect(penggilinganBatch({ millName: null, operator: { millName: null } })).toBeNull();
  });
});
