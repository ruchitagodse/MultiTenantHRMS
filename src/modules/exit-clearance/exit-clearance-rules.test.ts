import { describe, expect, it } from 'vitest';
import { hasIncompleteMandatoryClearanceItem } from '@/modules/exit-clearance/exit-clearance-rules';

describe('exit clearance rules', () => {
  it('requires reopening when a mandatory item is no longer complete', () => {
    expect(hasIncompleteMandatoryClearanceItem([
      { isMandatory: true, status: 'completed' },
      { isMandatory: true, status: 'in_progress' },
      { isMandatory: false, status: 'blocked' }
    ])).toBe(true);
  });

  it('ignores incomplete optional items when deciding whether clearance remains complete', () => {
    expect(hasIncompleteMandatoryClearanceItem([
      { isMandatory: true, status: 'completed' },
      { isMandatory: false, status: 'not_started' }
    ])).toBe(false);
  });
});
