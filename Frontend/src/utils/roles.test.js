import { describe, expect, it } from 'vitest';
import { getLoginDestination, halamanMasukUntuk, LABEL_KE_DASHBOARD, ROLES } from './roles';

describe('getLoginDestination', () => {
  it('distributor mengikuti next yang berupa path internal', () => {
    expect(getLoginDestination('distributor', '/verify/12')).toBe('/verify/12');
    expect(getLoginDestination('distributor', '/distributor?x=1')).toBe('/distributor?x=1');
  });

  it('next yang menunjuk situs lain atau kosong diabaikan', () => {
    for (const next of ['//evil.com', '/\\evil.com', 'https://evil.com', '', null, undefined]) {
      expect(getLoginDestination('distributor', next)).toBe('/distributor');
    }
  });

  it('Admin Pabrik dan Admin Sistem selalu ke halaman utamanya', () => {
    expect(getLoginDestination('mill_operator', '/verify/12')).toBe('/pabrik');
    expect(getLoginDestination('admin', '//evil.com')).toBe('/admin');
  });
});

describe('halamanMasukUntuk', () => {
  it('halaman admin mengarah ke pintu masuk admin', () => {
    expect(halamanMasukUntuk('/admin')).toBe('/admin/masuk');
    expect(halamanMasukUntuk('/admin/batch/12')).toBe('/admin/masuk');
  });

  it('halaman lain mengarah ke /login', () => {
    for (const p of ['/pabrik', '/distributor', '/administrasi', '/', '', undefined]) {
      expect(halamanMasukUntuk(p)).toBe('/login');
    }
  });
});

describe('LABEL_KE_DASHBOARD', () => {
  it('ada label untuk setiap peran yang bisa masuk', () => {
    for (const role of Object.values(ROLES)) expect(LABEL_KE_DASHBOARD[role]).toMatch(/^Ke Dashboard /);
  });
});
