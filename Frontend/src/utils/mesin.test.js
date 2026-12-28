import { describe, expect, it } from 'vitest';
import { dinilaiSni, jenisBatch, kelasDaftar, labelJenis } from './mesin';
import { getQualityClassLabel } from './qualityClass';

describe('jenis beras per mesin', () => {
  it('batch lama tanpa millingType dianggap beras putih', () => {
    expect(jenisBatch({})).toBe('sosoh_putih');
    expect(labelJenis({})).toBe('Beras putih (disosoh, komersial)');
    expect(dinilaiSni({})).toBe(true);
  });

  it('membaca jenis dari batch maupun dari respons verifikasi (product)', () => {
    expect(jenisBatch({ millingType: 'tanpa_sosoh' })).toBe('tanpa_sosoh');
    expect(labelJenis({ product: { millingType: 'tanpa_sosoh', millingTypeLabel: 'Beras giling (tanpa pemutihan)' } })).toBe(
      'Beras giling (tanpa pemutihan)'
    );
    expect(dinilaiSni({ quality: { gradedBySni: false } })).toBe(false);
  });

  it('kelas di daftar: "Tanpa kelas SNI" hanya setelah batch tanpa pemutihan selesai', () => {
    const tanpa = { millingType: 'tanpa_sosoh', quality: { qualityClass: null, gradedBySni: false } };
    expect(kelasDaftar({ ...tanpa, status: 'milling' }, getQualityClassLabel)).toBeNull();
    expect(kelasDaftar({ ...tanpa, status: 'on_chain_minted' }, getQualityClassLabel)).toBe('Tanpa kelas SNI');
    expect(kelasDaftar({ quality: { qualityClass: 'MediumI' }, status: 'distributed' }, getQualityClassLabel)).toBe('Standar SNI (Medium I)');
  });

  it('label kelas tidak menyebut "Tidak lengkap" untuk beras tanpa pemutihan', () => {
    expect(getQualityClassLabel(null, false)).toBe('Tanpa kelas SNI');
    expect(getQualityClassLabel(null)).toBe('Tidak lengkap');
  });
});
