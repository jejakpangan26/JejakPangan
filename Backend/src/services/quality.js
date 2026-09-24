// Penentuan kelas mutu beras menurut SNI 6128:2020 (PRD v1.2 F-07).
//
// Backend adalah SATU-SATUNYA yang memberi kelas mutu. Gateway IoT hanya
// mengirim angka terukur; kelasnya dihitung di sini supaya aturan bisa
// diperbarui dengan satu deploy, bukan dengan mem-flash ulang perangkat di pabrik.
//
// Versi ruleset ikut disimpan per batch, sehingga kelas lama tetap bisa
// dijelaskan setelah aturannya diperbarui.

export const RULESET_VERSION = 'sni-6128-2020';

// Urutan, kolom, dan jumlah desimal parameter mutu. Jumlah desimal di sini
// sama dengan skala NUMERIC kolomnya dan dengan format di hash v2 -- nilai
// yang dinilai, disimpan, dan di-hash selalu angka yang sama persis.
export const QUALITY_PARAMS = [
  { key: 'moistureContentPct', column: 'moisture_content_pct', decimals: 2, label: 'Kadar air', unit: '%' },
  { key: 'millingDegreePct', column: 'milling_degree_pct', decimals: 2, label: 'Derajat sosoh', unit: '%' },
  { key: 'headRicePct', column: 'head_rice_pct', decimals: 2, label: 'Butir kepala', unit: '%' },
  { key: 'brokenGrainPct', column: 'broken_grain_pct', decimals: 2, label: 'Butir patah', unit: '%' },
  { key: 'menirPct', column: 'menir_pct', decimals: 2, label: 'Butir menir', unit: '%' },
  { key: 'paddyGrainPer100g', column: 'paddy_grain_per_100g', decimals: 2, label: 'Butir gabah', unit: 'butir/100g' },
  { key: 'foreignMatterPct', column: 'foreign_matter_pct', decimals: 3, label: 'Benda asing', unit: '%' },
];

export const QUALITY_KEYS = QUALITY_PARAMS.map((p) => p.key);

export const QUALITY_CLASS_LABEL = {
  Premium: 'Premium',
  MediumI: 'Medium I',
  MediumII: 'Medium II',
  BelowStandard: 'Di bawah standar',
};

const CLASSES = [
  { name: 'Premium', headRiceMin: 85, brokenMax: 14.5, menirMax: 0.5, paddyMax: 1, foreignMax: 0.02 },
  { name: 'MediumI', headRiceMin: 80, brokenMax: 18, menirMax: 2, paddyMax: 2, foreignMax: 0.05 },
  { name: 'MediumII', headRiceMin: 75, brokenMax: 22, menirMax: 5, paddyMax: 3, foreignMax: 0.2 },
];

/**
 * Fungsi dari PRD v1.2 apa adanya. Mengharapkan ketujuh parameter terisi --
 * pemanggil wajib memastikan kelengkapannya lewat gradeBatch().
 */
export function computeQualityClass(p) {
  // Syarat umum yang berlaku di ketiga kelas (SNI 6128:2020)
  if (p.millingDegreePct < 100 || p.moistureContentPct > 14) return 'BelowStandard';

  for (const c of CLASSES) {
    if (
      p.headRicePct >= c.headRiceMin &&
      p.brokenGrainPct <= c.brokenMax &&
      p.menirPct <= c.menirMax &&
      p.paddyGrainPer100g <= c.paddyMax &&
      p.foreignMatterPct <= c.foreignMax
    )
      return c.name;
  }
  return 'BelowStandard';
}

/** Parameter mutu dari baris `batches` sebagai angka (NUMERIC datang sebagai string). */
export function readQualityParams(row) {
  const out = {};
  for (const p of QUALITY_PARAMS) {
    const v = row[p.column];
    out[p.key] = v === null || v === undefined ? null : Number(v);
  }
  return out;
}

export function missingParams(params) {
  return QUALITY_KEYS.filter((k) => params[k] === null || params[k] === undefined);
}

// Alasan yang dibaca manusia untuk batch BelowStandard: dibandingkan dengan
// syarat umum dan kelas paling longgar (Medium II). Petani dan operator perlu
// tahu APA yang membuat batch tidak lolos, bukan sekadar kata "ditolak".
function alasanTidakLolos(p) {
  const loose = CLASSES[CLASSES.length - 1];
  const cek = [
    ['millingDegreePct', p.millingDegreePct >= 100, 'minimal 100%'],
    ['moistureContentPct', p.moistureContentPct <= 14, 'maksimal 14%'],
    ['headRicePct', p.headRicePct >= loose.headRiceMin, `minimal ${loose.headRiceMin}%`],
    ['brokenGrainPct', p.brokenGrainPct <= loose.brokenMax, `maksimal ${loose.brokenMax}%`],
    ['menirPct', p.menirPct <= loose.menirMax, `maksimal ${loose.menirMax}%`],
    ['paddyGrainPer100g', p.paddyGrainPer100g <= loose.paddyMax, `maksimal ${loose.paddyMax} butir/100g`],
    ['foreignMatterPct', p.foreignMatterPct <= loose.foreignMax, `maksimal ${loose.foreignMax}%`],
  ];
  return cek
    .filter(([, lolos]) => !lolos)
    .map(([key, , syarat]) => {
      const def = QUALITY_PARAMS.find((q) => q.key === key);
      return { param: key, label: def.label, actual: p[key], requirement: syarat };
    });
}

/**
 * @returns {{ qualityClass: string|null, rulesetVersion: string, complete: boolean,
 *             missing: string[], reasons: Array }}
 *   qualityClass null = parameter tidak lengkap, kelas tidak bisa ditentukan.
 */
export function gradeBatch(params) {
  const missing = missingParams(params);
  if (missing.length > 0) {
    // Parameter yang tidak terukur tidak boleh dianggap lolos. Kamera mati
    // tidak boleh diam-diam menghasilkan Premium.
    return { qualityClass: null, rulesetVersion: RULESET_VERSION, complete: false, missing, reasons: [] };
  }

  const qualityClass = computeQualityClass(params);
  return {
    qualityClass,
    rulesetVersion: RULESET_VERSION,
    complete: true,
    missing: [],
    reasons: qualityClass === 'BelowStandard' ? alasanTidakLolos(params) : [],
  };
}
