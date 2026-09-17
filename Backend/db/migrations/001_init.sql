-- ═══════════════════════════════════════════════════════════════════════
-- JejakPangan — skema awal (v1.2)
--
-- Berbeda dari tabel di PRD v1.1 §4.3 pada tiga hal yang sengaja diubah,
-- masing-masing menutup masalah yang dicatat di dokumen review:
--
--   no.11(a) data_hash dibuat NULLABLE. Batch lahir berstatus 'pending' dan
--            hash baru bisa dihitung setelah IPFS dan IoT selesai, jadi versi
--            NOT NULL di PRD membuat baris pertama mustahil di-insert.
--   no.11(b) status 'rejected' ditambahkan ke enum. F-10 memakainya, dashboard
--            menghitungnya, dan Riwayat.jsx sudah me-render badge-nya.
--   no.11(c) farmer_id FK ditambahkan. Tanpa ini tidak ada cara aman memastikan
--            sebuah batch benar milik user yang sedang login.
--
--   no.02    Metrik IoT TIDAK dijadikan kolom tetap. Lihat metric_definitions.
--   no.05    hash_version + hash_salt ikut disimpan per batch.
-- ═══════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone            VARCHAR(20)  UNIQUE,
  wallet_address   VARCHAR(42)  UNIQUE,
  name             VARCHAR(255) NOT NULL,
  role             VARCHAR(20)  NOT NULL CHECK (role IN ('farmer','distributor','admin')),
  pin_hash         TEXT,
  is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
  -- no.10: NFR melarang nama petani tampil di halaman publik tanpa consent,
  -- sementara AC-06 mewajibkannya. Consent disimpan per orang, bukan diasumsikan.
  display_consent  BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),

  -- Identitas boleh dari HP atau wallet (butir no.01), tapi minimal salah satu
  -- harus ada. Constraint ini berlaku untuk kedua pilihan, jadi tidak perlu
  -- migrasi ulang apa pun keputusan tim nanti.
  CONSTRAINT users_identity_present CHECK (phone IS NOT NULL OR wallet_address IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS batches (
  batch_id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id                UUID REFERENCES users(id) ON DELETE RESTRICT,
  farmer_name              VARCHAR(255) NOT NULL,
  rice_variety             VARCHAR(100) NOT NULL,
  harvest_date             DATE         NOT NULL,
  weight_kg                NUMERIC(10,2) NOT NULL CHECK (weight_kg >= 1 AND weight_kg <= 5000),
  location_lat             NUMERIC(10,7),
  location_lng             NUMERIC(10,7),
  ipfs_cid                 VARCHAR(128),

  data_hash                CHAR(64),
  hash_version             VARCHAR(8)   NOT NULL DEFAULT '1',
  -- no.10: salt acak per batch. Nama orang entropinya rendah dan bisa ditebak
  -- dari hash on-chain; salt membuat hash tetap membuktikan integritas tanpa
  -- ikut membocorkan isinya.
  hash_salt                CHAR(32)     NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  tx_hash                  VARCHAR(66),

  status                   VARCHAR(20)  NOT NULL DEFAULT 'pending'
                           CHECK (status IN ('pending','milling','hashed','on_chain','in_transit','delivered','rejected')),

  -- no.06: mutu ditentukan backend, bukan Raspberry Pi. Versi aturannya ikut
  -- disimpan supaya grade lama tetap bisa dijelaskan saat aturan berubah.
  grade                    VARCHAR(20)  NOT NULL DEFAULT 'UNGRADED'
                           CHECK (grade IN ('PREMIUM','MEDIUM','REJECT','UNGRADED')),
  grading_ruleset_version  VARCHAR(32),

  iot_data_flag            BOOLEAN      NOT NULL DEFAULT TRUE,
  notes                    TEXT,
  mill_name                VARCHAR(255),
  partner_batch_no         VARCHAR(100),

  milling_started_at       TIMESTAMPTZ,
  milling_finished_at      TIMESTAMPTZ,
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batches_farmer  ON batches(farmer_id);
CREATE INDEX IF NOT EXISTS idx_batches_status  ON batches(status);
CREATE INDEX IF NOT EXISTS idx_batches_created ON batches(created_at DESC);

-- PRD mengizinkan sampai 5 foto per batch tapi hanya menyediakan satu kolom
-- ipfs_cid. Foto dipisah ke tabel sendiri; batches.ipfs_cid tetap ada sebagai
-- foto utama yang ikut masuk hash.
CREATE TABLE IF NOT EXISTS batch_photos (
  id          BIGSERIAL PRIMARY KEY,
  batch_id    UUID NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  ipfs_cid    VARCHAR(128) NOT NULL,
  position    SMALLINT     NOT NULL DEFAULT 0,
  mime_type   VARCHAR(50),
  size_bytes  INTEGER,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (batch_id, ipfs_cid)
);

-- ═══════════════════════════════════════════════════════════════════════
-- INTI DARI JAWABAN BUTIR no.02
--
-- PRD memakai BME680 (suhu udara + RH); Design IoT memakai grain moisture
-- sensor + kamera. Selama itu belum diputuskan, mengunci nama sensor sebagai
-- KOLOM berarti setiap perubahan hardware menuntut migrasi database.
--
-- Jadi metrik disimpan sebagai DATA, bukan sebagai skema. Mengganti sensor
-- cukup INSERT/UPDATE satu baris di sini -- tanpa migrasi, tanpa deploy,
-- tanpa menyentuh kode validasi atau evaluator anomali.
-- ═══════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS metric_definitions (
  metric_key      VARCHAR(50) PRIMARY KEY,
  label           VARCHAR(100) NOT NULL,
  unit            VARCHAR(20)  NOT NULL,
  decimals        SMALLINT     NOT NULL DEFAULT 2,
  -- Di luar rentang ini payload ditolak sebagai tidak masuk akal (sensor rusak).
  min_valid       NUMERIC(12,4),
  max_valid       NUMERIC(12,4),
  -- Di luar rentang ini data diterima tapi ditandai anomali (F-08).
  anomaly_min     NUMERIC(12,4),
  anomaly_max     NUMERIC(12,4),
  source          VARCHAR(20)  NOT NULL CHECK (source IN ('sensor','camera','scale','manual')),
  -- Apakah metrik ini ikut dihitung ke dalam hash blockchain.
  include_in_hash BOOLEAN      NOT NULL DEFAULT TRUE,
  is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
  notes           TEXT
);

-- Pembacaan berkala dari gateway. metrics disimpan JSONB dengan kunci yang
-- harus terdaftar di metric_definitions -- divalidasi di lapisan ingestion.
CREATE TABLE IF NOT EXISTS iot_readings (
  id           BIGSERIAL PRIMARY KEY,
  batch_id     UUID REFERENCES batches(batch_id) ON DELETE CASCADE,
  device_id    VARCHAR(64)  NOT NULL,
  -- no.09 / AC-11: idempotency key dari gateway. Replay buffer offline setelah
  -- koneksi pulih tidak boleh menghasilkan baris ganda.
  ingest_id    VARCHAR(64)  NOT NULL UNIQUE,
  metrics      JSONB        NOT NULL,
  is_anomaly   BOOLEAN      NOT NULL DEFAULT FALSE,
  -- Waktu sensor membaca, bukan waktu payload sampai (AC-11).
  recorded_at  TIMESTAMPTZ  NOT NULL,
  received_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_readings_batch   ON iot_readings(batch_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_readings_anomaly ON iot_readings(is_anomaly) WHERE is_anomaly;
CREATE INDEX IF NOT EXISTS idx_readings_metrics ON iot_readings USING GIN (metrics);

-- no.17: hasil computer vision muncul per sampling 20-50 butir, bukan per
-- 30 detik seperti sensor kadar air. Cadence-nya beda, jadi tabelnya beda --
-- kalau digabung, rata-rata jadi ambigu: rata-rata dari baris yang mana?
CREATE TABLE IF NOT EXISTS grain_samples (
  id           BIGSERIAL PRIMARY KEY,
  batch_id     UUID NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  ingest_id    VARCHAR(64) NOT NULL UNIQUE,
  grain_count  INTEGER,
  metrics      JSONB       NOT NULL,
  image_cid    VARCHAR(128),
  is_anomaly   BOOLEAN     NOT NULL DEFAULT FALSE,
  sampled_at   TIMESTAMPTZ NOT NULL,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_samples_batch ON grain_samples(batch_id, sampled_at DESC);

-- no.09: reading yang datang saat tidak ada batch aktif. Jangan dibuang
-- diam-diam -- ini justru sinyal paling awal kalau ada yang salah di lapangan.
CREATE TABLE IF NOT EXISTS orphan_readings (
  id          BIGSERIAL PRIMARY KEY,
  device_id   VARCHAR(64),
  payload     JSONB        NOT NULL,
  reason      VARCHAR(100) NOT NULL,
  received_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Riwayat kejadian per batch, append-only. Handoff (F-06) dan penolakan (F-10)
-- masuk ke sini. Tidak pernah di-UPDATE atau di-DELETE.
CREATE TABLE IF NOT EXISTS batch_events (
  id          BIGSERIAL PRIMARY KEY,
  batch_id    UUID NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  event_type  VARCHAR(30) NOT NULL
              CHECK (event_type IN ('created','milling_started','milling_finished','hashed','committed','handoff','rejected','delivered')),
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  payload     JSONB,
  data_hash   CHAR(64),
  tx_hash     VARCHAR(66),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_batch ON batch_events(batch_id, created_at);

-- Catatan yang "ditulis ke rantai". Saat CHAIN_MODE=simulated, tabel ini yang
-- berperan sebagai blockchain, sehingga alur end-to-end bisa diuji sebelum
-- contract-nya ada. Kolom network membedakan mana yang sungguhan.
CREATE TABLE IF NOT EXISTS chain_records (
  id           BIGSERIAL PRIMARY KEY,
  batch_id     UUID        NOT NULL,
  event_type   VARCHAR(20) NOT NULL CHECK (event_type IN ('record','handoff','reject')),
  data_hash    CHAR(64)    NOT NULL,
  ipfs_cid     VARCHAR(128),
  tx_hash      VARCHAR(66) NOT NULL,
  network      VARCHAR(20) NOT NULL,
  actor_ref    VARCHAR(66),
  block_number BIGINT,
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, event_type, data_hash)
);

CREATE TABLE IF NOT EXISTS alerts (
  id              BIGSERIAL PRIMARY KEY,
  batch_id        UUID REFERENCES batches(batch_id) ON DELETE CASCADE,
  alert_type      VARCHAR(40) NOT NULL,
  metric_key      VARCHAR(50) REFERENCES metric_definitions(metric_key),
  actual_value    NUMERIC(12,4),
  threshold_value NUMERIC(12,4),
  message         TEXT NOT NULL,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_open ON alerts(created_at DESC) WHERE acknowledged_at IS NULL;

-- Log scan konsumen, untuk KPI "lebih dari 30 scan unik". Tidak menyimpan
-- data pribadi konsumen -- PRD melarangnya secara eksplisit.
CREATE TABLE IF NOT EXISTS scan_logs (
  id          BIGSERIAL PRIMARY KEY,
  batch_id    UUID REFERENCES batches(batch_id) ON DELETE CASCADE,
  verified    BOOLEAN     NOT NULL,
  user_agent  VARCHAR(255),
  scanned_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scans_batch ON scan_logs(batch_id, scanned_at DESC);
