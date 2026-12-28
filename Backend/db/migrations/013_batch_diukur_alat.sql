-- Hasil RiceGrader mengikuti batch yang berjalan (permintaan operator, 28 Des 2026).
--
-- Satu batch berjalan: hasil otomatis masuk ke batch itu. Dua mesin berjalan
-- bersamaan: operator memilih batch yang sedang diukur, dan pilihannya
-- disimpan per BATCH (bukan per mesin) supaya tidak terbawa ke batch
-- berikutnya. mesin_id tetap diisi sebagai catatan.

ALTER TABLE posisi_alat
  ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES batches(batch_id) ON DELETE SET NULL;
