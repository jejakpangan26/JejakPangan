import { describe, expect, it } from 'vitest';
import { getLoginDestination } from './roles';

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
    expect(getLoginDestination('admin', '//evil.com')).toBe('/dashboard');
  });
});
