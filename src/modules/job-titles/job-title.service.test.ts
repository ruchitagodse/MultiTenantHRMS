import { describe, expect, it } from 'vitest';
import { jobTitleUtils } from '@/modules/job-titles';

describe('jobTitleUtils', () => {
  it('normalizes title casing and spacing', () => {
    expect(jobTitleUtils.normalizeTitle('  senior   ui designer  ')).toBe('Senior Ui Designer');
  });

  it('normalizes optional description to null when empty', () => {
    expect(jobTitleUtils.normalizeOptionalString('   ')).toBeNull();
    expect(jobTitleUtils.normalizeOptionalString(' Catalog ')).toBe('Catalog');
  });
});
