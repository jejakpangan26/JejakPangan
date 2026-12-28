-- Lima tingkat mutu (keputusan tim, 28 Des 2026): Standar SNI (Premium,
-- Medium I, Medium II), Cukup baik, Sedang, Rendah, Sangat rendah.
--
-- Batch di bawah SNI tidak lagi ditolak, tapi dicatat ke blockchain dengan
-- tingkat mutunya (services/quality.js). 'BelowStandard' tetap sah untuk batch
-- yang sudah ditolak sebelum aturan ini.

ALTER TABLE batches DROP CONSTRAINT IF EXISTS batches_quality_class_check;
ALTER TABLE batches ADD CONSTRAINT batches_quality_class_check CHECK (
  quality_class IN ('Premium', 'MediumI', 'MediumII', 'CukupBaik', 'Sedang', 'Rendah', 'SangatRendah', 'BelowStandard')
);
