import { describe, it, expect } from 'vitest';
import { judulHalaman, JUDUL_UTAMA } from './judulHalaman';

describe('judulHalaman', () => {
  it('landing memakai judul utama', () => {
    expect(judulHalaman('/')).toBe(JUDUL_UTAMA);
  });

  it('rute dikenal diberi nama halaman dan merek', () => {
    expect(judulHalaman('/login')).toBe('Masuk · JejakPangan');
    expect(judulHalaman('/verify/42')).toBe('Verifikasi Beras · JejakPangan');
    expect(judulHalaman('/v/0123456789abcdef')).toBe('Verifikasi Beras · JejakPangan');
    expect(judulHalaman('/admin')).toBe('Ringkasan · JejakPangan');
  });

  it('rute spesifik menang atas induknya', () => {
    expect(judulHalaman('/pabrik/batch/baru')).toBe('Batch Baru · JejakPangan');
    expect(judulHalaman('/pabrik/batch/abc')).toBe('Detail Batch · JejakPangan');
    expect(judulHalaman('/pabrik/batch')).toBe('Daftar Batch · JejakPangan');
    expect(judulHalaman('/pabrik/petani/baru')).toBe('Tambah Petani · JejakPangan');
    expect(judulHalaman('/pabrik')).toBe('Antrean Pabrik · JejakPangan');
  });

  it('rute tidak dikenal memakai judul 404', () => {
    expect(judulHalaman('/tidak-ada')).toBe('Halaman tidak ditemukan · JejakPangan');
  });
});
