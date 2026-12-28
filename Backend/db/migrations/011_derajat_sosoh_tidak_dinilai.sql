-- Derajat sosoh tidak dipakai lagi (keputusan tim, 28 Des 2026).
--
-- Bersama butir gabah, parameter ini menjadi batasan masalah penelitian. Alat
-- boleh tetap mengirimnya; Backend mengabaikannya (PARAM_TIDAK_DIPAKAI di
-- services/quality.js). Definisinya tidak dihapus karena batch lama masih
-- dihitung ulang hash-nya.

UPDATE metric_definitions
   SET anomaly_min = NULL,
       notes = 'Tidak dipakai sejak 28 Des 2026 (ruleset v3): nilai dari alat diabaikan. Batas SNI 6128:2020: minimal 100%.'
 WHERE metric_key = 'millingDegreePct';

-- Alert lama untuk parameter ini tidak perlu ditindaklanjuti siapa pun.
UPDATE alerts SET acknowledged_at = now()
 WHERE metric_key IN ('millingDegreePct', 'paddyGrainPer100g') AND acknowledged_at IS NULL;
