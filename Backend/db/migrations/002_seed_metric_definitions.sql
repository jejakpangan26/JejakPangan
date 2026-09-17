-- ═══════════════════════════════════════════════════════════════════════
-- Seed metrik IoT berdasarkan Design IoT + catatan variabel dari tim IoT,
-- BUKAN berdasarkan PRD v1.1 (yang masih menyebut BME680 / suhu udara).
--
-- PENTING — semua nilai anomaly_min / anomaly_max di bawah ini masih
-- PLACEHOLDER. Angkanya harus dikonfirmasi ke Bapanas No. 2/2023 oleh
-- Fariduddin dan Rifqi sebelum pilot. Saya sengaja tidak mengarang angka
-- regulasi: yang salah di sini akan ikut terkunci di hash blockchain.
--
-- Mengubahnya nanti cukup UPDATE baris di tabel ini. Tidak ada migrasi,
-- tidak ada deploy, tidak ada kode yang disentuh.
-- ═══════════════════════════════════════════════════════════════════════

INSERT INTO metric_definitions
  (metric_key, label, unit, decimals, min_valid, max_valid, anomaly_min, anomaly_max, source, include_in_hash, is_active, notes)
VALUES
  -- ── Dari seeds grain moisture sensor via ESP32-C3 ──────────────────
  ('kadar_air_pct', 'Kadar air beras', '%', 2, 0, 100, NULL, 14.00, 'sensor', TRUE, TRUE,
   'PLACEHOLDER: batas 14% mengacu praktik umum beras giling. Konfirmasi ke Bapanas No.2/2023. Catatan: ini kadar air BERAS, bukan kelembaban udara (RH) seperti di PRD F-07.'),

  -- ── Dari kamera industrial + pengolahan di Raspberry Pi ────────────
  ('bulir_utuh_pct', 'Bulir utuh', '%', 2, 0, 100, NULL, NULL, 'camera', TRUE, TRUE,
   'Beras yang bentuknya masih utuh secara fisik. Threshold mutu belum ditetapkan.'),

  ('bulir_patah_pct', 'Bulir patah', '%', 2, 0, 100, NULL, NULL, 'camera', TRUE, TRUE,
   'Bulir yang terbagi dua atau tinggal separuh. Threshold mutu belum ditetapkan.'),

  ('bulir_menir_pct', 'Bulir menir', '%', 2, 0, 100, NULL, NULL, 'camera', TRUE, TRUE,
   'Potongan beras yang sangat kecil. Threshold mutu belum ditetapkan.'),

  ('bulir_rusak_pct', 'Bulir merah / rusak', '%', 2, 0, 100, NULL, NULL, 'camera', TRUE, TRUE,
   'Bulir yang mengalami perubahan warna. Threshold mutu belum ditetapkan.'),

  ('benda_asing_count', 'Benda asing terdeteksi', 'butir', 0, 0, NULL, NULL, 0, 'camera', TRUE, TRUE,
   'Batu, gabah, plastik, dsb. anomaly_max=0 berarti temuan apa pun ditandai anomali.'),

  -- ── Dari timbangan / load cell ─────────────────────────────────────
  -- no.16: PRD F-08 membandingkan berat IoT dengan berat manual petani (±10%),
  -- tapi Design IoT menempatkan timbangan di bawah spill way yang menimbang
  -- sampel, bukan total batch. Dibiarkan NONAKTIF sampai Fariduddin memastikan
  -- yang mana -- kalau diaktifkan sekarang, alert akan menyala di setiap batch
  -- dan tim akan belajar mengabaikan alert.
  ('berat_kg', 'Berat terbaca timbangan', 'kg', 2, 0, 5000, NULL, NULL, 'scale', FALSE, FALSE,
   'NONAKTIF menunggu butir no.16: timbangan mengukur total kumulatif atau sampel?')

ON CONFLICT (metric_key) DO NOTHING;
