import { describe, it, expect } from 'vitest';
import { bandingkanKodeUnit } from '../src/lib/urut.js';
import { BATAS_STANDAR, computeQualityClass, gradeBatch, KELAS_SNI, metadataParams, QUALITY_CLASS_LABEL, QUALITY_KEYS, readQualityParams } from '../src/services/quality.js';

// Titik-titik batas tabel SNI 6128:2020 di PRD v1.2. Batas harus inklusif
// (>= untuk minimum, <= untuk maksimum) persis seperti computeQualityClass PRD.
// Ruleset v2 (14 Des 2026): butir gabah bukan lagi syarat kelas mutu.

const PREMIUM = {
  millingDegreePct: 100,
  moistureContentPct: 14,
  headRicePct: 85,
  brokenGrainPct: 14.5,
  menirPct: 0.5,
  foreignMatterPct: 0.02,
};

describe('computeQualityClass (fungsi PRD v1.2)', () => {
  it('tepat di batas Premium masih Premium', () => {
    expect(computeQualityClass(PREMIUM)).toBe('Premium');
  });

  it.each([
    ['butir kepala 84.99', { headRicePct: 84.99 }, 'MediumI'],
    ['butir patah 14.51', { brokenGrainPct: 14.51 }, 'MediumI'],
    ['menir 0.51', { menirPct: 0.51 }, 'MediumI'],
    ['benda asing 0.021', { foreignMatterPct: 0.021 }, 'MediumI'],
    ['butir kepala 79.99', { headRicePct: 79.99 }, 'MediumII'],
    ['butir patah 22 (batas Medium II)', { brokenGrainPct: 22 }, 'MediumII'],
    ['kadar air 14.01', { moistureContentPct: 14.01 }, 'CukupBaik'],
    ['butir kepala 74.99', { headRicePct: 74.99 }, 'CukupBaik'],
    ['butir patah 25', { brokenGrainPct: 25 }, 'CukupBaik'],
    ['butir patah 40 (batas submedium Perbadan 2/2023)', { brokenGrainPct: 40 }, 'Sedang'],
    ['butir kepala 39.99', { headRicePct: 39.99 }, 'Rendah'],
    ['menir 50', { menirPct: 50 }, 'Rendah'],
    ['menir 50.01', { menirPct: 50.01 }, 'SangatRendah'],
    ['benda asing 0.8', { foreignMatterPct: 0.8 }, 'Sedang'],
    ['kadar air 26.01', { moistureContentPct: 26.01 }, 'SangatRendah'],
    ['parameter terburuk yang menentukan', { moistureContentPct: 15, headRicePct: 30, menirPct: 8 }, 'Rendah'],
    ['sampel nyata batch #79', { moistureContentPct: 23.26, headRicePct: 22.9, brokenGrainPct: 29, menirPct: 48.11, foreignMatterPct: 0.8 }, 'Rendah'],
  ])('%s -> %s', (_nama, patch, kelas) => {
    expect(computeQualityClass({ ...PREMIUM, ...patch })).toBe(kelas);
  });

  it('butir gabah tidak lagi memengaruhi kelas (ruleset v2)', () => {
    expect(computeQualityClass({ ...PREMIUM, paddyGrainPer100g: 50 })).toBe('Premium');
  });

  it('derajat sosoh tidak memengaruhi kelas (ruleset v3)', () => {
    expect(computeQualityClass({ ...PREMIUM, millingDegreePct: 95 })).toBe('Premium');
    expect(computeQualityClass({ ...PREMIUM, millingDegreePct: null })).toBe('Premium');
  });

  it('batas tiap tingkat makin longgar, dan semua label tersedia', () => {
    for (const { type, value, levels } of Object.values(BATAS_STANDAR)) {
      const arah = type === 'min' ? -1 : 1;
      const semua = [value, ...levels];
      expect(semua).toEqual([...semua].sort((a, b) => arah * (a - b)));
      expect(new Set(semua).size).toBe(4);
    }
    for (const k of [...KELAS_SNI, 'CukupBaik', 'Sedang', 'Rendah', 'SangatRendah']) expect(QUALITY_CLASS_LABEL[k]).toBeTruthy();
  });
});

describe('gradeBatch', () => {
  it('parameter tidak lengkap -> kelas null, bukan dianggap lolos', () => {
    const g = gradeBatch({ ...PREMIUM, foreignMatterPct: null });
    expect(g.qualityClass).toBeNull();
    expect(g.complete).toBe(false);
    expect(g.missing).toEqual(['foreignMatterPct']);
  });

  it('butir gabah kosong tidak membuat parameter dianggap kurang', () => {
    const g = gradeBatch({ ...PREMIUM, paddyGrainPer100g: null });
    expect(g.complete).toBe(true);
    expect(g.qualityClass).toBe('Premium');
  });

  it('di bawah SNI menyertakan parameter penyebabnya', () => {
    const g = gradeBatch({ ...PREMIUM, headRicePct: 70, moistureContentPct: 15 });
    expect(g.qualityClass).toBe('CukupBaik');
    expect(g.reasons.map((r) => r.param).sort(bandingkanKodeUnit)).toEqual(['headRicePct', 'moistureContentPct']);
    expect(g.rulesetVersion).toBe('jejakpangan-5-tingkat-v1');
  });

  it('derajat sosoh tidak pernah menjadi alasan penolakan', () => {
    const g = gradeBatch({ ...PREMIUM, millingDegreePct: 60, moistureContentPct: 15 });
    expect(g.reasons.map((r) => r.param)).toEqual(['moistureContentPct']);
  });

  it('membaca NUMERIC dari database (string) sebagai angka', () => {
    const p = readQualityParams({
      moisture_content_pct: '13.40',
      milling_degree_pct: '100.00',
      head_rice_pct: '86.25',
      broken_grain_pct: '12.10',
      menir_pct: '0.40',
      paddy_grain_per_100g: null,
      foreign_matter_pct: '0.015',
    });
    expect(p.moistureContentPct).toBe(13.4);
    // Derajat sosoh dan butir gabah tidak ikut, walau kolomnya terisi (batch lama).
    expect(Object.keys(p)).toEqual(QUALITY_KEYS);
    expect(QUALITY_KEYS).not.toContain('millingDegreePct');
    expect(readQualityParams({ paddy_grain_per_100g: '1.00' })).not.toHaveProperty('paddyGrainPer100g');
  });

  it('metadata memuat parameter lama hanya untuk batch yang sudah mengisinya', () => {
    const kunci = (row) => metadataParams(row).map((p) => p.key);
    expect(kunci({ moisture_content_pct: '13.40', milling_degree_pct: null })).toEqual(['moistureContentPct']);
    expect(kunci({ paddy_grain_per_100g: '0.00', milling_degree_pct: '95.00' })).toEqual(['millingDegreePct', 'paddyGrainPer100g']);
  });
});

// Dua mesin giling (23 Des 2026): beras tanpa pemutihan tidak diberi kelas SNI.
describe('gradeBatch untuk beras tanpa pemutihan', () => {
  const TANPA_SOSOH = { ...PREMIUM, millingDegreePct: null };

  it('tidak pernah diberi kelas, tapi lengkap tanpa derajat sosoh', () => {
    const g = gradeBatch(TANPA_SOSOH, 'tanpa_sosoh');
    expect(g).toMatchObject({ qualityClass: null, complete: true, missing: [], reasons: [] });
    expect(g.rulesetVersion).toBe('tanpa-kelas-sni-v1');
  });

  it('angka di bawah SNI tidak membuatnya ditolak', () => {
    const g = gradeBatch({ ...TANPA_SOSOH, millingDegreePct: 60, headRicePct: 50, moistureContentPct: 16 }, 'tanpa_sosoh');
    expect(g.qualityClass).toBeNull();
    expect(g.complete).toBe(true);
  });

  it('parameter terukur lain tetap wajib', () => {
    const g = gradeBatch({ ...TANPA_SOSOH, headRicePct: null }, 'tanpa_sosoh');
    expect(g.complete).toBe(false);
    expect(g.missing).toEqual(['headRicePct']);
  });

  it('beras putih dinilai SNI walau derajat sosoh kosong (ruleset v3)', () => {
    expect(gradeBatch(TANPA_SOSOH, 'sosoh_putih')).toMatchObject({ qualityClass: 'Premium', complete: true, missing: [] });
    expect(gradeBatch(PREMIUM).qualityClass).toBe('Premium');
  });
});
