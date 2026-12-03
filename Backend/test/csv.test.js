import { describe, expect, it } from 'vitest';
import { selCsv, tulisCsv } from '../src/lib/csv.js';

describe('selCsv', () => {
  it('mengosongkan null dan undefined', () => {
    expect(selCsv(null)).toBe('');
    expect(selCsv(undefined)).toBe('');
  });

  it('membiarkan teks dan angka biasa, termasuk angka negatif', () => {
    expect(selCsv('IR64')).toBe('IR64');
    expect(selCsv(12.5)).toBe('12.5');
    expect(selCsv(-3)).toBe('-3');
    expect(selCsv('-3.20')).toBe('-3.20');
  });

  it('mengutip teks yang berisi koma, petik, atau baris baru', () => {
    expect(selCsv('Desa A, Lamongan')).toBe('"Desa A, Lamongan"');
    expect(selCsv('kata "rusak"')).toBe('"kata ""rusak"""');
    expect(selCsv('baris\nkedua')).toBe('"baris\nkedua"');
  });

  it('menetralkan isian yang akan dibaca spreadsheet sebagai rumus', () => {
    expect(selCsv('=HYPERLINK("http://contoh.invalid","klik")')).toBe('"\'=HYPERLINK(""http://contoh.invalid"",""klik"")"');
    expect(selCsv('+1+1')).toBe("'+1+1");
    expect(selCsv('-2+3')).toBe("'-2+3");
    expect(selCsv('@SUM(A1)')).toBe("'@SUM(A1)");
  });
});

describe('tulisCsv', () => {
  it('menulis BOM, header, lalu baris', () => {
    expect(tulisCsv(['a', 'b'], [[1, 'x'], [null, '=1']])).toBe("﻿a,b\n1,x\n,'=1");
  });
});
