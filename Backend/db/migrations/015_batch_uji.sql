-- Tanda batch uji (29 Des 2026).
--
-- Laptop dan situs asli memakai database yang sama. Batch uji tidak pernah
-- dicatat ke blockchain, tidak dihitung di ringkasan dan laporan, dan boleh
-- dihapus Admin JejakPangan. Batch yang sudah ada tetap batch biasa.

ALTER TABLE batches
  ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT false;
