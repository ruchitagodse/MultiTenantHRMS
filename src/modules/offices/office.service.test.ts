import { describe, expect, it } from 'vitest';
import { officeUtils } from '@/modules/offices';

describe('officeUtils', () => {
  it('normalizes optional strings to null when empty', () => {
    expect(officeUtils.normalizeOptionalString('   ')).toBeNull();
    expect(officeUtils.normalizeOptionalString(' hello ')).toBe('hello');
  });

  it('accepts valid timezones', () => {
    expect(() => {
      officeUtils.assertValidTimezone('Asia/Calcutta');
    }).not.toThrow();
  });
});
