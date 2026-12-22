-- Nomor batch per Admin Pabrik (keputusan Hans, 22 Desember 2026).
--
-- Setiap Admin Pabrik hanya melihat batch miliknya, dan nomor yang tampil di
-- layarnya dimulai dari 1 (Batch #1, #2, ...). token_id TETAP nomor global:
-- dipakai sebagai ID token ERC-1155, isi QR, halaman verifikasi, dan ikut
-- di-hash (services/hash/v2.js, batchId = tokenId), sehingga hash tetap unik
-- di semua operator. nomor_operator hanya untuk tampilan dan tidak di-hash.
--
-- Hanya menambah kolom dan indeks: versi aplikasi yang masih berjalan saat
-- migrasi ini dijalankan tidak terpengaruh.

ALTER TABLE batches ADD COLUMN IF NOT EXISTS nomor_operator INTEGER;

-- Batch lama: nomor urut per operator menurut waktu dibuat.
UPDATE batches b
   SET nomor_operator = u.n
  FROM (SELECT batch_id, row_number() OVER (PARTITION BY registered_by ORDER BY created_at, token_id) AS n
          FROM batches WHERE registered_by IS NOT NULL) u
 WHERE b.batch_id = u.batch_id AND b.nomor_operator IS NULL;

-- Pengaman bila dua batch didaftarkan bersamaan oleh operator yang sama.
CREATE UNIQUE INDEX IF NOT EXISTS batches_nomor_per_operator
    ON batches (registered_by, nomor_operator)
 WHERE registered_by IS NOT NULL AND nomor_operator IS NOT NULL;
