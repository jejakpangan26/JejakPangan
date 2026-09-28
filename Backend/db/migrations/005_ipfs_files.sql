-- Daftar file yang diunggah backend ke IPFS.
--
-- Gateway khusus Pinata menolak request tanpa gateway key (ERR_ID:00024),
-- bahkan untuk file milik akun sendiri. Key itu tidak boleh sampai ke browser,
-- jadi foto dan metadata dilayani lewat GET /api/v1/files/:cid: backend yang
-- mengambilnya dari gateway dengan key.
--
-- Endpoint itu hanya melayani CID yang tercatat di sini. Tanpa daftar ini,
-- siapa pun bisa memakai server kita untuk mengambil konten IPFS apa saja
-- (termasuk HTML) lewat kuota gateway dan domain API kita.
CREATE TABLE IF NOT EXISTS ipfs_files (
  cid          VARCHAR(128) PRIMARY KEY,
  mime_type    VARCHAR(100) NOT NULL,
  size_bytes   INTEGER,
  kind         VARCHAR(20)  NOT NULL CHECK (kind IN ('photo', 'metadata')),
  uploaded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- File yang sudah ada sebelum tabel ini dibuat. CID simulasi (bafysim...)
-- dilewati karena dilayani dari disk, bukan dari gateway.
INSERT INTO ipfs_files (cid, mime_type, size_bytes, kind)
SELECT DISTINCT ON (ipfs_cid) ipfs_cid, COALESCE(mime_type, 'application/octet-stream'), size_bytes, 'photo'
  FROM batch_photos
 WHERE ipfs_cid NOT LIKE 'bafysim%'
ON CONFLICT (cid) DO NOTHING;

INSERT INTO ipfs_files (cid, mime_type, kind)
SELECT DISTINCT metadata_cid, 'application/json', 'metadata'
  FROM batches
 WHERE metadata_cid IS NOT NULL AND metadata_cid NOT LIKE 'bafysim%'
ON CONFLICT (cid) DO NOTHING;
