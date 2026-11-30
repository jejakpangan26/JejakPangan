-- Burn batch: membatalkan batch yang SUDAH tercatat on-chain, misalnya batch
-- uji gladi, supaya datanya tidak muncul lagi di sistem produksi.
--
-- Contract JejakPanganBatch tidak punya fungsi burn maupun fungsi menghapus
-- catatan, dan catatan blockchain memang tidak bisa dihapus. Burn memakai cara
-- yang lazim untuk ERC-1155: wallet recorder mengirim seluruh unit token batch
-- ke alamat mati 0x000000000000000000000000000000000000dEaD, yang tidak punya
-- kunci privat. Siapa pun bisa memeriksanya lewat balanceOf(0x...dEaD,
-- tokenId) atau di PolygonScan.
--
-- Di database, batch pindah ke status terminal 'burned'. Batch itu tidak
-- muncul lagi di daftar, ringkasan, dan laporan, dan halaman verifikasi hanya
-- menampilkan "DIBATALKAN" tanpa data produk.

ALTER TABLE batches
  ADD COLUMN IF NOT EXISTS burned_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS burn_tx_hash VARCHAR(66),
  ADD COLUMN IF NOT EXISTS burn_reason  TEXT,
  ADD COLUMN IF NOT EXISTS burned_by    UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE batches DROP CONSTRAINT IF EXISTS batches_status_check;
ALTER TABLE batches ADD CONSTRAINT batches_status_check
  CHECK (status IN ('draft','queued','milling','iot_complete','on_chain_minted','distributed','rejected','burned'));

ALTER TABLE batch_events DROP CONSTRAINT IF EXISTS batch_events_event_type_check;
ALTER TABLE batch_events ADD CONSTRAINT batch_events_event_type_check
  CHECK (event_type IN (
    'created','queued','milling_started','milling_finish_requested',
    'iot_result','quality_input','graded','milling_finished',
    'metadata_pinned','hashed','committed','commit_failed',
    'handoff','rejected','cancelled','delivered','burned'
  ));

-- Mode simulasi mencatat burn di "blockchain palsu" yang sama.
ALTER TABLE chain_records DROP CONSTRAINT IF EXISTS chain_records_event_type_check;
ALTER TABLE chain_records ADD CONSTRAINT chain_records_event_type_check
  CHECK (event_type IN ('record','handoff','receipt','reject','burn'));
