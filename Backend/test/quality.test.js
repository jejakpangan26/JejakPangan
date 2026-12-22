import { describe, it, expect } from 'vitest';
import { bandingkanKodeUnit } from '../src/lib/urut.js';
import { computeQualityClass, displayParams, gradeBatch, readQualityParams } from '../src/services/quality.js';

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
    ['butir kepala 74.99', { headRicePct: 74.99 }, 'BelowStandard'],
    ['benda asing 0.201', { foreignMatterPct: 0.201 }, 'BelowStandard'],
  ])('%s -> %s', (_nama, patch, kelas) => {
    expect(computeQualityClass({ ...PREMIUM, ...patch })).toBe(kelas);
  });

  it('butir gabah tidak lagi memengaruhi kelas (ruleset v2)', () => {
    expect(computeQualityClass({ ...PREMIUM, paddyGrainPer100g: 50 })).toBe('Premium');
  });

  it('syarat umum: derajat sosoh < 100 atau kadar air > 14 langsung BelowStandard', () => {
    expect(computeQualityClass({ ...PREMIUM, millingDegreePct: 99.99 })).toBe('BelowStandard');
    expect(computeQualityClass({ ...PREMIUM, moistureContentPct: 14.01 })).toBe('BelowStandard');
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

  it('BelowStandard menyertakan alasan yang bisa dibaca manusia', () => {
    const g = gradeBatch({ ...PREMIUM, headRicePct: 70, moistureContentPct: 15 });
    expect(g.qualityClass).toBe('BelowStandard');
    expect(g.reasons.map((r) => r.param).sort(bandingkanKodeUnit)).toEqual(['headRicePct', 'moistureContentPct']);
    expect(g.rulesetVersion).toBe('sni-6128-2020-v2');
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
    // Butir gabah hanya ikut kalau batch (lama) mengisinya.
    expect('paddyGrainPer100g' in p).toBe(false);
    expect(readQualityParams({ paddy_grain_per_100g: '1.00' }).paddyGrainPer100g).toBe(1);
  });

  it('displayParams menyertakan butir gabah hanya untuk batch lama yang mengisinya', () => {
    expect(displayParams({ paddy_grain_per_100g: null }).map((p) => p.key)).not.toContain('paddyGrainPer100g');
    expect(displayParams({ paddy_grain_per_100g: '0.00' }).map((p) => p.key)).toContain('paddyGrainPer100g');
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

  it('beras putih tetap wajib derajat sosoh dan dinilai SNI', () => {
    expect(gradeBatch(TANPA_SOSOH, 'sosoh_putih').missing).toEqual(['millingDegreePct']);
    expect(gradeBatch(PREMIUM).qualityClass).toBe('Premium');
  });
});
