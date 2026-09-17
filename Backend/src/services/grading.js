// Penentuan mutu beras: PREMIUM / MEDIUM / REJECT.
//
// Backend adalah SATU-SATUNYA yang memberi nilai mutu. Raspberry Pi boleh
// menghitung grade untuk ditampilkan di layar operator, tapi nilai itu tidak
// masuk database dan tidak masuk hash. Alasannya bukan gengsi: aturan mutu
// bisa berubah, dan mengubahnya di sini cukup satu deploy — sementara
// mengubahnya di RPi berarti datang ke pabrik dan mem-flash ulang perangkat.
//
// ═══════════════════════════════════════════════════════════════════════
// PERINGATAN — SELURUH ANGKA DI BAWAH INI MASIH PLACEHOLDER.
//
// Angka sungguhannya harus diambil dari Perbadan Bapanas No. 2 Tahun 2023
// dan dikonfirmasi Fariduddin + Rifqi sebelum pilot. Saya sengaja tidak
// mengarang angka regulasi: grade yang salah ikut terkunci di hash
// blockchain dan tidak bisa diperbaiki setelahnya.
//
// Versi ruleset ikut disimpan per batch dan ikut masuk hash, sehingga grade
// lama tetap bisa dijelaskan setelah aturannya diperbarui.
// ═══════════════════════════════════════════════════════════════════════

const RULESETS = {
  'placeholder-0.1': {
    version: 'placeholder-0.1',
    label: 'Placeholder — BELUM mengacu Bapanas No.2/2023',
    confirmed: false,
    // Dievaluasi berurutan. Batch masuk band pertama yang semua syaratnya
    // terpenuhi. Kalau tidak ada yang cocok, hasilnya REJECT.
    bands: [
      {
        grade: 'PREMIUM',
        conditions: [
          { metric: 'bulir_utuh_pct', op: 'gte', value: 95 },
          { metric: 'bulir_patah_pct', op: 'lte', value: 5 },
          { metric: 'bulir_menir_pct', op: 'lte', value: 1 },
          { metric: 'bulir_rusak_pct', op: 'lte', value: 1 },
          { metric: 'kadar_air_pct', op: 'lte', value: 14 },
          { metric: 'benda_asing_count', op: 'lte', value: 0 },
        ],
      },
      {
        grade: 'MEDIUM',
        conditions: [
          { metric: 'bulir_utuh_pct', op: 'gte', value: 85 },
          { metric: 'bulir_patah_pct', op: 'lte', value: 15 },
          { metric: 'bulir_menir_pct', op: 'lte', value: 3 },
          { metric: 'bulir_rusak_pct', op: 'lte', value: 3 },
          { metric: 'kadar_air_pct', op: 'lte', value: 14 },
        ],
      },
    ],
  },
};

export const CURRENT_RULESET = 'placeholder-0.1';

const OPS = {
  gte: (a, b) => a >= b,
  lte: (a, b) => a <= b,
  gt: (a, b) => a > b,
  lt: (a, b) => a < b,
};

export function getRuleset(version = CURRENT_RULESET) {
  const rs = RULESETS[version];
  if (!rs) {
    throw new Error(`Ruleset mutu '${version}' tidak dikenal. Tersedia: ${Object.keys(RULESETS).join(', ')}`);
  }
  return rs;
}

/**
 * @param {Record<string, number>} averages  rata-rata metrik per batch
 * @returns {{grade: string, rulesetVersion: string, reasons: Array, evaluated: boolean}}
 */
export function gradeBatch(averages, version = CURRENT_RULESET) {
  const ruleset = getRuleset(version);

  // Tanpa data IoT sama sekali, sistem tidak menebak-nebak. UNGRADED itu
  // jawaban yang jujur -- dan halaman verifikasi menyatakannya apa adanya,
  // sama seperti fallback iot_data_flag=false di AC-13.
  if (!averages || Object.keys(averages).length === 0) {
    return {
      grade: 'UNGRADED',
      rulesetVersion: ruleset.version,
      reasons: [{ message: 'Tidak ada data IoT untuk batch ini, mutu tidak dinilai' }],
      evaluated: false,
    };
  }

  const allReasons = [];

  for (const band of ruleset.bands) {
    const gagal = [];

    for (const c of band.conditions) {
      const actual = averages[c.metric];

      // Metrik yang tidak terukur tidak bisa dianggap lolos. Kamera mati
      // tidak boleh diam-diam menghasilkan PREMIUM.
      if (actual === undefined || actual === null) {
        gagal.push({ metric: c.metric, message: `Data ${c.metric} tidak tersedia`, actual: null, expected: `${c.op} ${c.value}` });
        continue;
      }

      if (!OPS[c.op](actual, c.value)) {
        gagal.push({ metric: c.metric, message: `${c.metric} = ${actual}, syarat ${c.op} ${c.value}`, actual, expected: `${c.op} ${c.value}` });
      }
    }

    if (gagal.length === 0) {
      return { grade: band.grade, rulesetVersion: ruleset.version, reasons: [], evaluated: true };
    }

    allReasons.push({ grade: band.grade, failed: gagal });
  }

  return {
    grade: 'REJECT',
    rulesetVersion: ruleset.version,
    // Alasan lengkap disimpan supaya petani bisa diberi tahu APA yang membuat
    // batch-nya tidak lolos, bukan sekadar kata "REJECT".
    reasons: allReasons,
    evaluated: true,
  };
}
