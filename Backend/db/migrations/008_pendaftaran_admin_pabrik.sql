-- Pendaftaran mandiri Admin Pabrik (keputusan Hans, 22 Desember 2026).
--
-- Admin Pabrik mendaftar sendiri di jejakpangan.com (nomor HP + PIN atau
-- wallet). Akunnya baru bisa dipakai setelah disetujui Admin JejakPangan.
--
-- Hanya menambah kolom: versi aplikasi yang masih berjalan saat migrasi ini
-- dijalankan tidak membaca kolom baru, dan semua akun lama otomatis
-- 'approved' sehingga tetap bisa masuk.

ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(10) NOT NULL DEFAULT 'approved';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('pending', 'approved', 'rejected'));

-- Data pendaftar untuk diverifikasi Admin JejakPangan sebelum disetujui.
ALTER TABLE users ADD COLUMN IF NOT EXISTS mill_name   VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS regency     VARCHAR(100);

-- Jejak peninjauan: siapa, kapan, dan catatannya (alasan bila ditolak).
ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS review_note VARCHAR(500);

CREATE INDEX IF NOT EXISTS users_menunggu_persetujuan ON users (created_at) WHERE status = 'pending';
