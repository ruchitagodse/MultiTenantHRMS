import { describe, expect, it } from 'vitest';
import { departmentUtils } from '@/modules/departments/department.service';

describe('departmentUtils', () => {
  it('normalizes department codes to uppercase and nulls blanks', () => {
    expect(departmentUtils.normalizeCode(' hr ')).toBe('HR');
    expect(departmentUtils.normalizeCode('')).toBeNull();
    expect(departmentUtils.normalizeCode(undefined)).toBeNull();
  });

  it('trims department names', () => {
    expect(departmentUtils.normalizeName(' Sales ')).toBe('Sales');
  });

  it('accepts valid department timezones', () => {
    expect(() => {
      departmentUtils.assertValidTimezone('Asia/Calcutta');
    }).not.toThrow();
  });
});
