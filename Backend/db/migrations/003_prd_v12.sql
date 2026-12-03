-- ═══════════════════════════════════════════════════════════════════════
-- JejakPangan — penyesuaian skema ke PRD v1.2 + diagram Admin Pabrik
--
-- Keputusan yang dikunci per 2026-09-24:
--   - Database tetap PostgreSQL (Supabase), bukan MongoDB. "Koleksi" di PRD
--     diterjemahkan menjadi tabel.
--   - Pendaftar batch adalah Admin Pabrik (role mill_operator), login wallet.
--     Petani tidak punya akun; datanya di tabel farmers dengan farmer_id anonim.
--   - Batch masuk antrean kalau mesin sedang dipakai, lalu jalan otomatis.
--   - tokenId ERC-1155 = nomor urut. UUID tetap kunci internal. URL QR jadi
--     pendek dan muat di QR versi 4-M (UUID membuatnya 66 karakter > 62 byte).
--
-- Migrasi ini ADITIF. Kolom lama yang dipakai hash v1 (farmer_name, grade,
-- hash_salt, ...) tidak dihapus, supaya batch uji lama tetap bisa diverifikasi.
-- ═══════════════════════════════════════════════════════════════════════

-- ─── 1. Role Admin Pabrik ──────────────────────────────────────────────
-- 'farmer' dibiarkan sah hanya untuk baris lama; akunnya dinonaktifkan di bawah.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('farmer','distributor','admin','mill_operator'));

-- Alamat wallet disimpan huruf kecil supaya UNIQUE tidak bisa diakali dengan
-- variasi checksum EIP-55 dari alamat yang sama.
UPDATE users SET wallet_address = lower(wallet_address) WHERE wallet_address IS NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_wallet_lowercase
  CHECK (wallet_address IS NULL OR wallet_address ~ '^0x[0-9a-f]{40}$');

-- ─── 2. Petani sebagai data, bukan akun (PRD v1.2 "koleksi farmers") ───
CREATE TABLE IF NOT EXISTS farmers (
  -- Anonim dan acak: tidak diturunkan dari nama/HP, karena ikut di-hash dan
  -- dipublikasikan di metadata IPFS.
  farmer_id          VARCHAR(20)  PRIMARY KEY,
  farmer_name        VARCHAR(255) NOT NULL,
  contact            VARCHAR(20),
  -- Persetujuan nama ditampilkan di halaman publik (NFR PRD §7.2).
  consent_recorded   BOOLEAN      NOT NULL DEFAULT FALSE,
  consent_timestamp  TIMESTAMPTZ,
  field_lat          NUMERIC(10,7),
  field_lng          NUMERIC(10,7),
  region_code        VARCHAR(20),
  village_name       VARCHAR(100),
  is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
  created_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT farmers_consent_has_time CHECK (NOT consent_recorded OR consent_timestamp IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_farmers_name ON farmers (lower(farmer_name));

-- Petani yang dulu punya akun dipindah ke farmers, akunnya dinonaktifkan.
INSERT INTO farmers (farmer_id, farmer_name, contact, consent_recorded, consent_timestamp, created_at)
SELECT 'PTN-' || upper(encode(gen_random_bytes(4), 'hex')),
       u.name, u.phone, u.display_consent,
       CASE WHEN u.display_consent THEN u.created_at END,
       u.created_at
  FROM users u
 WHERE u.role = 'farmer'
   AND NOT EXISTS (SELECT 1 FROM farmers f WHERE f.contact = u.phone);

UPDATE users SET is_active = FALSE WHERE role = 'farmer';

-- ─── 3. Batch ──────────────────────────────────────────────────────────
-- farmer_id lama menunjuk ke users; namanya dipakai ulang untuk farmers.
ALTER TABLE batches RENAME COLUMN farmer_id TO legacy_farmer_user_id;
ALTER TABLE batches ALTER COLUMN farmer_name DROP NOT NULL;

CREATE SEQUENCE IF NOT EXISTS batch_token_seq START 1;

ALTER TABLE batches
  ADD COLUMN token_id              BIGINT,
  ADD COLUMN farmer_id             VARCHAR(20) REFERENCES farmers(farmer_id) ON DELETE RESTRICT,
  ADD COLUMN registered_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN package_size_kg       NUMERIC(6,2) CHECK (package_size_kg > 0),
  ADD COLUMN unit_count            INTEGER      CHECK (unit_count > 0),
  ADD COLUMN iot_weight_kg         NUMERIC(10,2),
  ADD COLUMN final_weight_kg       NUMERIC(10,2),

  -- Parameter mutu SNI 6128:2020 (PRD v1.2 F-07). Hasil klasifikasi akhir per
  -- batch, bukan time-series. Skala NUMERIC sama persis dengan jumlah desimal
  -- di hash v2 -- nilai yang dinilai dan nilai yang di-hash selalu identik.
  ADD COLUMN moisture_content_pct  NUMERIC(5,2),
  ADD COLUMN milling_degree_pct    NUMERIC(5,2),
  ADD COLUMN head_rice_pct         NUMERIC(5,2),
  ADD COLUMN broken_grain_pct      NUMERIC(5,2),
  ADD COLUMN menir_pct             NUMERIC(5,2),
  ADD COLUMN paddy_grain_per_100g  NUMERIC(6,2),
  -- Tiga desimal: ambang Premium 0,02% dan Medium I 0,05%. Dibulatkan ke dua
  -- desimal, 0,024% ikut jadi 0,02% dan batch naik kelas tanpa hak.
  ADD COLUMN foreign_matter_pct    NUMERIC(6,3),
  -- Asal tiap parameter: {"headRicePct":"iot","paddyGrainPer100g":"manual"}
  ADD COLUMN quality_sources       JSONB        NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN quality_class         VARCHAR(20)
             CHECK (quality_class IN ('Premium','MediumI','MediumII','BelowStandard')),

  -- CID metadata ERC-1155 di IPFS. Inilah "ipfsCID" di hash v2 dan di contract;
  -- CID foto ada di dalam metadata itu.
  ADD COLUMN metadata_cid          VARCHAR(128),

  ADD COLUMN rejection_source      VARCHAR(20)
             CHECK (rejection_source IN ('quality','distributor','cancelled')),
  ADD COLUMN rejection_reason      TEXT,

  ADD COLUMN device_id             VARCHAR(64),
  ADD COLUMN queued_at             TIMESTAMPTZ,
  ADD COLUMN finish_requested_at   TIMESTAMPTZ,
  ADD COLUMN iot_result_at         TIMESTAMPTZ,
  ADD COLUMN minted_at             TIMESTAMPTZ,
  ADD COLUMN distributed_at        TIMESTAMPTZ,

  ADD COLUMN commit_attempts       INTEGER      NOT NULL DEFAULT 0,
  ADD COLUMN last_commit_error     TEXT,
  ADD COLUMN last_commit_attempt_at TIMESTAMPTZ;

-- tokenId untuk batch lama, urut sesuai waktu dibuat.
UPDATE batches b
   SET token_id = s.t
  FROM (SELECT batch_id, nextval('batch_token_seq') AS t
          FROM (SELECT batch_id FROM batches ORDER BY created_at, batch_id) urut) s
 WHERE b.batch_id = s.batch_id;

ALTER TABLE batches ALTER COLUMN token_id SET DEFAULT nextval('batch_token_seq');
ALTER TABLE batches ALTER COLUMN token_id SET NOT NULL;
ALTER TABLE batches ADD CONSTRAINT batches_token_id_key UNIQUE (token_id);
ALTER SEQUENCE batch_token_seq OWNED BY batches.token_id;

UPDATE batches b
   SET farmer_id = f.farmer_id
  FROM users u
  JOIN farmers f ON f.contact = u.phone
 WHERE b.legacy_farmer_user_id = u.id
   AND b.farmer_id IS NULL;

-- ─── 4. Status PRD v1.2 ────────────────────────────────────────────────
--   draft           -> hanya untuk batch lama ('pending' di skema sebelumnya)
--   queued          -> terdaftar, menunggu mesin giling kosong
--   milling         -> sedang digiling, IoT merekam
--   iot_complete    -> lolos uji mutu, menunggu dicatat ke blockchain
--   on_chain_minted -> token ERC-1155 tercetak, QR siap
--   distributed     -> diterima distributor
--   rejected        -> ditolak (mutu, distributor, atau dibatalkan)
ALTER TABLE batches DROP CONSTRAINT IF EXISTS batches_status_check;

-- Semua baris yang ada saat migrasi ini jalan adalah hash v1. Batch v1 yang
-- sedang 'milling' tidak bisa diselesaikan lewat alur v1.2 (antrean per mesin,
-- hasil IoT, hash v2), jadi ikut menjadi draft alih-alih tertahan selamanya.
UPDATE batches SET status = CASE status
  WHEN 'pending'    THEN 'draft'
  WHEN 'milling'    THEN 'draft'
  WHEN 'hashed'     THEN 'iot_complete'
  WHEN 'on_chain'   THEN 'on_chain_minted'
  WHEN 'in_transit' THEN 'distributed'
  WHEN 'delivered'  THEN 'distributed'
  ELSE status
END
-- Hanya status lama yang dipetakan; baris lain memang tidak berubah (ELSE).
-- WHERE eksplisit supaya niat "tidak menyentuh semua baris" terbaca jelas.
WHERE status IN ('pending', 'milling', 'hashed', 'on_chain', 'in_transit', 'delivered');

UPDATE batches SET rejection_source = 'distributor'
 WHERE status = 'rejected' AND rejection_source IS NULL;

ALTER TABLE batches ALTER COLUMN status SET DEFAULT 'queued';
ALTER TABLE batches ALTER COLUMN hash_version SET DEFAULT '2';
ALTER TABLE batches ADD CONSTRAINT batches_status_check
  CHECK (status IN ('draft','queued','milling','iot_complete','on_chain_minted','distributed','rejected'));

CREATE INDEX IF NOT EXISTS idx_batches_farmer_ref ON batches(farmer_id);
CREATE INDEX IF NOT EXISTS idx_batches_queue ON batches(queued_at) WHERE status = 'queued';

-- Satu mesin hanya bisa menggiling satu batch. Dijaga di level database, bukan
-- hanya di kode, supaya dua request yang datang bersamaan tidak bisa sama-sama
-- lolos. Per device_id, sehingga menambah mesin kedua nanti tidak perlu migrasi.
CREATE UNIQUE INDEX IF NOT EXISTS uq_batches_milling_device
  ON batches(device_id) WHERE status = 'milling';

-- ─── 5. Riwayat kejadian ───────────────────────────────────────────────
ALTER TABLE batch_events DROP CONSTRAINT IF EXISTS batch_events_event_type_check;
ALTER TABLE batch_events ADD CONSTRAINT batch_events_event_type_check
  CHECK (event_type IN (
    'created','queued','milling_started','milling_finish_requested',
    'iot_result','quality_input','graded','milling_finished',
    'metadata_pinned','hashed','committed','commit_failed',
    'handoff','rejected','cancelled','delivered'
  ));

-- ─── 6. Catatan rantai (mode simulasi) ─────────────────────────────────
ALTER TABLE chain_records DROP CONSTRAINT IF EXISTS chain_records_event_type_check;
ALTER TABLE chain_records ADD CONSTRAINT chain_records_event_type_check
  CHECK (event_type IN ('record','handoff','receipt','reject'));

ALTER TABLE chain_records
  ADD COLUMN token_id     BIGINT,
  ADD COLUMN unit_count   INTEGER,
  ADD COLUMN to_address   VARCHAR(42),
  ADD COLUMN condition    VARCHAR(10),
  ADD COLUMN report_hash  CHAR(64);

UPDATE chain_records c SET token_id = b.token_id
  FROM batches b WHERE b.batch_id = c.batch_id AND c.token_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_chain_records_token ON chain_records(token_id, event_type);

-- ─── 7. Login wallet (EIP-4361 / Sign-In with Ethereum) ────────────────
-- Satu nonce = satu kali login. Pesan yang ditandatangani disusun server dan
-- disimpan utuh, jadi server tidak perlu mem-parse pesan kiriman klien.
CREATE TABLE IF NOT EXISTS auth_challenges (
  nonce       VARCHAR(64)  PRIMARY KEY,
  address     VARCHAR(42)  NOT NULL,
  message     TEXT         NOT NULL,
  expires_at  TIMESTAMPTZ  NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_challenges_expiry ON auth_challenges(expires_at);

-- F-09: log aktivitas login per pengguna (audit trail).
CREATE TABLE IF NOT EXISTS login_events (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  method      VARCHAR(20)  NOT NULL,
  success     BOOLEAN      NOT NULL,
  identifier  VARCHAR(64),
  ip          VARCHAR(64),
  user_agent  VARCHAR(255),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_events_user ON login_events(user_id, created_at DESC);

-- ─── 8. IoT: perangkat dan hasil akhir per batch ───────────────────────
CREATE TABLE IF NOT EXISTS iot_devices (
  device_id     VARCHAR(64) PRIMARY KEY,
  label         VARCHAR(100),
  online        BOOLEAN     NOT NULL DEFAULT FALSE,
  last_seen_at  TIMESTAMPTZ,
  last_status   JSONB,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hasil "Selesai Checking" dari IoT: satu pesan berisi seluruh parameter mutu.
-- Disimpan apa adanya, termasuk yang ditolak, supaya ada jejak kenapa sebuah
-- hasil tidak dipakai.
CREATE TABLE IF NOT EXISTS iot_results (
  id           BIGSERIAL PRIMARY KEY,
  batch_id     UUID REFERENCES batches(batch_id) ON DELETE CASCADE,
  device_id    VARCHAR(64)  NOT NULL,
  ingest_id    VARCHAR(64)  NOT NULL UNIQUE,
  metrics      JSONB        NOT NULL,
  grain_count  INTEGER,
  image_cid    VARCHAR(128),
  accepted     BOOLEAN      NOT NULL,
  note         TEXT,
  recorded_at  TIMESTAMPTZ  NOT NULL,
  received_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_iot_results_batch ON iot_results(batch_id, received_at DESC);

-- Alert yang sama untuk batch yang sama tidak boleh menumpuk (mis. setiap scan
-- QR yang hash-nya tidak cocok). Indeks ini mempercepat pengecekan duplikat.
CREATE INDEX IF NOT EXISTS idx_alerts_open_type ON alerts(batch_id, alert_type) WHERE acknowledged_at IS NULL;
