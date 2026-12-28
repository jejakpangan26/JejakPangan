-- Kode acak untuk QR kemasan (28 Des 2026).
--
-- QR dulu berisi /verify/<token_id>. Nomornya berurutan, jadi siapa pun bisa
-- membuka data batch lain (nama petani, desa, berat) dengan mengganti angka.
-- QR sekarang berisi /v/<kode>: 16 karakter heksadesimal = 64 bit acak.
-- /verify/<token_id> tetap ada, tapi hanya menampilkan status.
--
-- 16 karakter dipilih supaya URL-nya muat di QR versi 4-M (services/qr.js).
-- Kode TIDAK masuk hash maupun metadata IPFS: keduanya publik.
--
-- DEFAULT volatile dihitung per baris, jadi batch lama langsung mendapat kode
-- yang berbeda-beda, dan versi aplikasi lama yang masih berjalan saat migrasi
-- ini dijalankan tetap bisa mendaftarkan batch.

ALTER TABLE batches
  ADD COLUMN IF NOT EXISTS kode_verifikasi VARCHAR(16) NOT NULL DEFAULT encode(gen_random_bytes(8), 'hex');

CREATE UNIQUE INDEX IF NOT EXISTS batches_kode_verifikasi_key ON batches (kode_verifikasi);
