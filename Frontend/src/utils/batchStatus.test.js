import { describe, expect, it } from 'vitest';
import { nadaStatus, paramSaring, SARING_STATUS } from './batchStatus';

describe('nadaStatus', () => {
  it('memberi nada menurut kelompok status', () => {
    expect(nadaStatus('milling')).toBe('proses');
    expect(nadaStatus('on_chain_minted')).toBe('hijau');
    expect(nadaStatus('burned')).toBe('merah');
  });

  it('status lama atau tidak dikenal memakai abu', () => {
    expect(nadaStatus('draft')).toBe('abu');
    expect(nadaStatus(undefined)).toBe('abu');
  });
});

describe('paramSaring', () => {
  it('tab status tanpa batch uji, tab uji sendiri, Semua tanpa saringan', () => {
    expect(paramSaring('')).toEqual({});
    expect(paramSaring('iot_complete')).toEqual({ status: 'iot_complete', isTest: false });
    expect(paramSaring('uji')).toEqual({ isTest: true });
  });
});

describe('SARING_STATUS', () => {
  it('diawali "Semua" dan nilainya tidak ada yang kembar', () => {
    expect(SARING_STATUS[0]).toEqual({ value: '', label: 'Semua' });
    expect(new Set(SARING_STATUS.map((s) => s.value)).size).toBe(SARING_STATUS.length);
  });
});
