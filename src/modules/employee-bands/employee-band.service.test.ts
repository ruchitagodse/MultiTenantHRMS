import { describe, expect, it } from 'vitest';
import { employeeBandUtils } from '@/modules/employee-bands';

describe('employeeBandUtils', () => {
  it('normalizes band codes and names', () => {
    expect(employeeBandUtils.normalizeCode('  b-1  ')).toBe('B-1');
    expect(employeeBandUtils.normalizeName('  senior   leadership  ')).toBe('Senior Leadership');
  });

  it('normalizes optional strings and extracts policy notes', () => {
    expect(employeeBandUtils.normalizeOptionalString('   ')).toBeNull();
    expect(employeeBandUtils.normalizeOptionalString('  Notes  ')).toBe('Notes');
    expect(employeeBandUtils.normalizeOptionalString('  G5  ')?.toUpperCase()).toBe('G5');
    expect(employeeBandUtils.extractPolicyNotes({ policyNotes: 'Band note' })).toBe('Band note');
    expect(employeeBandUtils.extractPolicyNotes({})).toBeNull();
  });

  it('accepts valid salary and experience ranges', () => {
    expect(() => employeeBandUtils.validateSalaryRange(10000, 25000)).not.toThrow();
    expect(() => employeeBandUtils.validateSalaryRange(null, 25000)).not.toThrow();
    expect(() => employeeBandUtils.validateExperienceRange(2, 6)).not.toThrow();
    expect(() => employeeBandUtils.validateExperienceRange(null, 6)).not.toThrow();
  });

  it('rejects inverted salary and experience ranges', () => {
    expect(() => employeeBandUtils.validateSalaryRange(30000, 25000)).toThrow(
      'Minimum salary cannot exceed maximum salary'
    );
    expect(() => employeeBandUtils.validateExperienceRange(8, 5)).toThrow(
      'Minimum experience cannot exceed maximum experience'
    );
  });
});
