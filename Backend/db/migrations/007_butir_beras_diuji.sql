-- Butir gabah diganti butir beras yang diuji (keputusan tim, 14 Des 2026).
--
-- Butir gabah (paddy_grain_per_100g) tidak lagi menjadi syarat kelas mutu
-- (ruleset 'sni-6128-2020-v2', services/quality.js). Kolomnya TIDAK dihapus:
-- batch lama sudah di-hash dan tercatat on-chain dengan nilai itu, dan hash v2
-- tetap membacanya (batch baru = 'N/A').
--
-- Kolom baru menyimpan jumlah butir beras dalam sampel yang diuji, dari
-- RiceGrader (total_grains -> grainCount) atau diisi manual oleh Admin
-- Pabrik. Ini keterangan ukuran sampel, tidak ikut hash v2.

ALTER TABLE batches
  ADD COLUMN IF NOT EXISTS tested_grain_count INTEGER
    CHECK (tested_grain_count IS NULL OR tested_grain_count > 0);
