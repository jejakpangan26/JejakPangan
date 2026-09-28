-- ═══════════════════════════════════════════════════════════════════════
-- Metrik IoT sesuai PRD v1.2 F-07.
--
-- Kunci metrik = nama field PRD apa adanya (moistureContentPct, headRicePct,
-- ...). Payload IoT, kolom batch, dan payload hash v2 memakai nama yang sama,
-- jadi tidak ada lapisan penerjemah yang bisa salah petik.
--
-- Ambang anomali untuk parameter mutu diambil dari kolom Medium II (kelas
-- paling longgar) di tabel "Range normal sensor" PRD v1.2: nilai di luar
-- rentang ini pasti membuat batch BelowStandard, jadi layak diberi alert.
-- Ambang suhu/RH dari PRD F-08.
--
-- Metrik lama dari Design IoT (kadar_air_pct, bulir_*, ...) dinonaktifkan,
-- tidak dihapus: alert dan batch hash v1 masih merujuknya.
-- ═══════════════════════════════════════════════════════════════════════

INSERT INTO metric_definitions
  (metric_key, label, unit, decimals, min_valid, max_valid, anomaly_min, anomaly_max, source, include_in_hash, is_active, notes)
VALUES
  ('moistureContentPct', 'Kadar air', '%', 2, 0, 100, NULL, 14, 'sensor', TRUE, TRUE,
   'Grain moisture sensor kapasitif, dikalibrasi ke kurva SNI 6128:2020. Time-series tiap 30 detik + nilai akhir di hasil IoT. Maks 14% di semua kelas.'),

  ('weightKg', 'Berat (load cell)', 'kg', 2, 0, 5000, NULL, NULL, 'scale', TRUE, TRUE,
   'Load cell 200 kg + HX711. Nilai akhir di hasil IoT menjadi berat batch yang di-hash. Selisih >10% dari berat input memicu alert (PRD F-08).'),

  ('millingDegreePct', 'Derajat sosoh', '%', 2, 0, 100, 100, NULL, 'camera', TRUE, TRUE,
   'Modul visual grading. PRD v1.2: minimal 100% di ketiga kelas.'),

  ('headRicePct', 'Butir kepala', '%', 2, 0, 100, 75, NULL, 'camera', TRUE, TRUE,
   'Min 85 (Premium) / 80 (Medium I) / 75 (Medium II).'),

  ('brokenGrainPct', 'Butir patah', '%', 2, 0, 100, NULL, 22, 'camera', TRUE, TRUE,
   'Maks 14,5 (Premium) / 18 (Medium I) / 22 (Medium II).'),

  ('menirPct', 'Butir menir', '%', 2, 0, 100, NULL, 5, 'camera', TRUE, TRUE,
   'Maks 0,5 (Premium) / 2 (Medium I) / 5 (Medium II).'),

  ('paddyGrainPer100g', 'Butir gabah', 'butir/100g', 2, 0, 1000, NULL, 3, 'camera', TRUE, TRUE,
   'Maks 1 / 2 / 3 butir per 100 g. Boleh diisi manual oleh QA saat pilot (PRD v1.2).'),

  ('foreignMatterPct', 'Benda asing', '%', 3, 0, 100, NULL, 0.2, 'camera', TRUE, TRUE,
   'Maks 0,02 (Premium) / 0,05 (Medium I) / 0,2 (Medium II). Tiga desimal supaya pembulatan tidak menaikkan kelas.'),

  ('temperatureC', 'Suhu gudang', '°C', 2, -20, 80, 15, 35, 'sensor', FALSE, TRUE,
   'BME680 opsional di gudang penyimpanan. Tidak masuk hash: PRD v1.2 menyatakan datanya bukan bukti mutu produk.'),

  ('humidityPct', 'Kelembaban udara gudang', '% RH', 2, 0, 100, 40, 80, 'sensor', FALSE, TRUE,
   'BME680 opsional. >80% RH risiko jamur, <40% RH beras rawan retak (PRD F-08). Tidak masuk hash.')
ON CONFLICT (metric_key) DO NOTHING;

UPDATE metric_definitions
   SET is_active = FALSE,
       notes = 'Digantikan metrik PRD v1.2. ' || coalesce(notes, '')
 WHERE metric_key IN ('kadar_air_pct','bulir_utuh_pct','bulir_patah_pct','bulir_menir_pct',
                      'bulir_rusak_pct','benda_asing_count','berat_kg')
   AND is_active;
