// Penulisan sel CSV untuk laporan yang dibuka di Excel/Sheets.
//
// Sebagian isi laporan diketik pengguna (mis. alasan penolakan dari
// distributor). Sel yang diawali = + - @ tab atau CR dibaca spreadsheet
// sebagai rumus (CSV/formula injection), jadi diberi awalan petik tunggal
// supaya tampil sebagai teks biasa. Angka negatif tetap angka.
const AWALAN_RUMUS = new Set(['=', '+', '-', '@', '\t', '\r']);

export function selCsv(nilai) {
  if (nilai === null || nilai === undefined) return '';
  if (typeof nilai === 'number' || typeof nilai === 'bigint') return String(nilai);
  let s = String(nilai);
  // pg mengembalikan kolom numeric sebagai string, mis. "-3.20": tetap angka.
  const angka = /^-?\d+(\.\d+)?$/.test(s);
  if (!angka && AWALAN_RUMUS.has(s[0])) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

// BOM di depan supaya Excel membaca UTF-8 dengan benar (nama desa beraksen, dll.).
export function tulisCsv(header, baris) {
  return '\uFEFF' + [header.map(selCsv).join(','), ...baris.map((r) => r.map(selCsv).join(','))].join('\n');
}
