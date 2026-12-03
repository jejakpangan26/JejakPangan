import { describe, it, expect } from 'vitest';
import { bandingkanKodeUnit } from '../src/lib/urut.js';
import { computeQualityClass, gradeBatch, readQualityParams } from '../src/services/quality.js';

// Titik-titik batas tabel SNI 6128:2020 di PRD v1.2. Batas harus inklusif
// (>= untuk minimum, <= untuk maksimum) persis seperti computeQualityClass PRD.

const PREMIUM = {
  millingDegreePct: 100,
  moistureContentPct: 14,
  headRicePct: 85,
  brokenGrainPct: 14.5,
  menirPct: 0.5,
  paddyGrainPer100g: 1,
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
    ['gabah 2 butir', { paddyGrainPer100g: 2 }, 'MediumI'],
    ['benda asing 0.021', { foreignMatterPct: 0.021 }, 'MediumI'],
    ['butir kepala 79.99', { headRicePct: 79.99 }, 'MediumII'],
    ['butir patah 22 (batas Medium II)', { brokenGrainPct: 22 }, 'MediumII'],
    ['butir kepala 74.99', { headRicePct: 74.99 }, 'BelowStandard'],
    ['benda asing 0.201', { foreignMatterPct: 0.201 }, 'BelowStandard'],
  ])('%s -> %s', (_nama, patch, kelas) => {
    expect(computeQualityClass({ ...PREMIUM, ...patch })).toBe(kelas);
  });

  it('syarat umum: derajat sosoh < 100 atau kadar air > 14 langsung BelowStandard', () => {
    expect(computeQualityClass({ ...PREMIUM, millingDegreePct: 99.99 })).toBe('BelowStandard');
    expect(computeQualityClass({ ...PREMIUM, moistureContentPct: 14.01 })).toBe('BelowStandard');
  });
});

describe('gradeBatch', () => {
  it('parameter tidak lengkap -> kelas null, bukan dianggap lolos', () => {
    const g = gradeBatch({ ...PREMIUM, paddyGrainPer100g: null });
    expect(g.qualityClass).toBeNull();
    expect(g.complete).toBe(false);
    expect(g.missing).toEqual(['paddyGrainPer100g']);
  });

  it('BelowStandard menyertakan alasan yang bisa dibaca manusia', () => {
    const g = gradeBatch({ ...PREMIUM, headRicePct: 70, moistureContentPct: 15 });
    expect(g.qualityClass).toBe('BelowStandard');
    expect(g.reasons.map((r) => r.param).sort(bandingkanKodeUnit)).toEqual(['headRicePct', 'moistureContentPct']);
    expect(g.rulesetVersion).toBe('sni-6128-2020');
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
    expect(p.paddyGrainPer100g).toBeNull();
  });
});
