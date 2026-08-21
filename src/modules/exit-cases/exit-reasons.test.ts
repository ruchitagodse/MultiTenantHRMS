import { describe, expect, it } from 'vitest';
import { normalizeExitReason } from '@/modules/exit-cases/exit-reasons';

describe('exit reasons', () => {
  it('normalizes historical casing to the approved exit reason', () => {
    expect(normalizeExitReason(' Resignation ')).toBe('resignation');
  });

  it('rejects values outside the approved exit reasons', () => {
    expect(normalizeExitReason('voluntary exit')).toBeNull();
  });
});
