import { describe, expect, it } from 'vitest';
import {
  bandingkanStandar,
  batasTingkat,
  getQualityClassLabel,
  parameterKurang,
  QUALITY_CLASS_LABEL,
  QUALITY_PARAM_FALLBACK,
  TINGKAT_MUTU,
  tingkatKelas,
} from './qualityClass';
// Cadangan di Frontend harus sama dengan aturan yang dipakai Backend.
import { BATAS_STANDAR, computeQualityClass, QUALITY_CLASS_LABEL as LABEL_BACKEND } from '../../../Backend/src/services/quality.js';

const def = (key) => QUALITY_PARAM_FALLBACK.find((p) => p.key === key);

describe('bandingkanStandar', () => {
  it('batas cadangan sama dengan Backend', () => {
    const cadangan = Object.fromEntries(QUALITY_PARAM_FALLBACK.filter((p) => p.standard).map((p) => [p.key, p.standard]));
    expect(cadangan).toEqual(BATAS_STANDAR);
  });

  const tingkat = (key, nilai) => bandingkanStandar(def(key), nilai).tingkat;

  it('lima tingkat, warnanya hijau / kuning / merah', () => {
    const label = (key, nilai) => bandingkanStandar(def(key), nilai).label;
    expect([5, 10, 25, 50, 50.01].map((v) => label('menirPct', v))).toEqual(TINGKAT_MUTU.map((t) => t.label));
    expect([75, 74.99, 40, 20, 19.99].map((v) => tingkat('headRicePct', v))).toEqual(['aman', 'waspada', 'waspada', 'gagal', 'gagal']);
    expect(bandingkanStandar(def('moistureContentPct'), 25.45)).toEqual({ batas: 'maks. 14 %', tingkat: 'gagal', label: 'Rendah' });
    expect(tingkat('foreignMatterPct', '0.800')).toBe('waspada');
  });

  it('tingkat parameter terburuk sama dengan penilaian Backend', () => {
    const sampel = { moistureContentPct: 23.26, headRicePct: 22.9, brokenGrainPct: 29, menirPct: 48.11, foreignMatterPct: 0.8 };
    const urut = TINGKAT_MUTU.map((t) => t.label);
    const terburuk = Math.max(...Object.entries(sampel).map(([k, v]) => urut.indexOf(bandingkanStandar(def(k), v).label)));
    expect(urut[terburuk]).toBe(getQualityClassLabel(computeQualityClass(sampel)));
  });

  it('label dan warna tersedia untuk semua kelas Backend', () => {
    expect(QUALITY_CLASS_LABEL).toEqual(LABEL_BACKEND);
    for (const k of Object.keys(LABEL_BACKEND)) expect(tingkatKelas(k)).toBeTruthy();
    expect(tingkatKelas(null)).toBeNull();
  });

  it('tabel batas lima tingkat', () => {
    expect(batasTingkat(def('headRicePct'))).toEqual(['≥ 75', '≥ 60', '≥ 40', '≥ 20', '< 20']);
    expect(batasTingkat(def('testedGrainCount'))).toBeNull();
  });

  it('nilai kosong tidak dinilai, parameter tanpa batas menghasilkan null', () => {
    expect(bandingkanStandar(def('menirPct'), null)).toEqual({ batas: 'maks. 5 %', tingkat: null, label: null });
    expect(bandingkanStandar(def('testedGrainCount'), 146)).toBeNull();
    expect(def('millingDegreePct')).toBeUndefined();
  });

  it('parameterKurang hanya menyebut parameter di bawah SNI yang sudah terukur', () => {
    // Batch #80: butir patah memenuhi, derajat sosoh tidak ikut disebut.
    const hasil = { millingDegreePct: 95, moistureContentPct: 27.99, headRicePct: 4.35, brokenGrainPct: 10.2, menirPct: null, foreignMatterPct: 0.8, testedGrainCount: 1883 };
    expect(parameterKurang(QUALITY_PARAM_FALLBACK, hasil)).toEqual([
      'Kadar air 27,99 % (maks. 14 %)',
      'Butir kepala 4,35 % (min. 75 %)',
      'Benda asing 0,8 % (maks. 0,2 %)',
    ]);
  });

  it('memakai cadangan bila /reference belum mengirim standard', () => {
    expect(bandingkanStandar({ key: 'brokenGrainPct', unit: '%', decimals: 2 }, 24).tingkat).toBe('waspada');
  });
});
