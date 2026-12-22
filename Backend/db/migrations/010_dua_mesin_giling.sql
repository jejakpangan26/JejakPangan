-- Dua mesin giling: pemutihan dan tanpa pemutihan (keputusan tim, 23 Desember 2026).
--
-- Admin Pabrik memilih mesin saat mendaftarkan batch; jenis beras mengikuti
-- mesin itu. batches.device_id kini berisi id mesin (antrean per mesin), dan
-- satu RiceGrader dipindah antar mesin -- posisinya disimpan di posisi_alat.
--
-- Hanya menambah kolom/tabel, dan batch lama otomatis 'sosoh_putih'. Versi
-- aplikasi yang masih berjalan saat migrasi ini dijalankan tidak membaca
-- kolom baru.

ALTER TABLE batches ADD COLUMN IF NOT EXISTS milling_type VARCHAR(20) NOT NULL DEFAULT 'sosoh_putih';
ALTER TABLE batches DROP CONSTRAINT IF EXISTS batches_milling_type_check;
ALTER TABLE batches ADD CONSTRAINT batches_milling_type_check CHECK (milling_type IN ('sosoh_putih', 'tanpa_sosoh'));

-- Batch yang masih menunggu atau sedang digiling pindah ke antrean mesin
-- pemutihan (sebelumnya hanya ada satu mesin, antreannya memakai id alat).
-- Batch yang sudah selesai tidak diubah: device_id-nya catatan sejarah.
UPDATE batches
   SET device_id = 'mesin-pemutihan'
 WHERE status IN ('queued', 'milling')
   AND (device_id IS NULL OR device_id NOT IN ('mesin-pemutihan', 'mesin-tanpa-pemutihan'));

-- Posisi alat ukur mutu (RiceGrader) yang dipindah antar mesin.
CREATE TABLE IF NOT EXISTS posisi_alat (
  device_id    VARCHAR(64) PRIMARY KEY,
  mesin_id     VARCHAR(64) NOT NULL CHECK (mesin_id IN ('mesin-pemutihan', 'mesin-tanpa-pemutihan')),
  diubah_oleh  UUID REFERENCES users(id) ON DELETE SET NULL,
  diubah_pada  TIMESTAMPTZ NOT NULL DEFAULT now()
);
