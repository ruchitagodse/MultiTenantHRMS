import { describe, expect, it } from 'vitest';
import { employeeUtils } from '@/modules/employees';

describe('employeeUtils', () => {
  it('normalizes email and employee code values', () => {
    expect(employeeUtils.normalizeEmail(' Person@Example.com ')).toBe(
      'person@example.com'
    );
    expect(employeeUtils.normalizeEmployeeCode(' emp-01 ')).toBe('EMP-01');
    expect(employeeUtils.normalizeEmployeeCode('')).toBeNull();
  });
});
