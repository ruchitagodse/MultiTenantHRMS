import { ExitCaseStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { isOpenExitCaseStatus } from '@/modules/exit-dashboard/exit-dashboard-rules';

describe('exit dashboard rules', () => {
  it('does not treat cancelled or completed cases as open work', () => {
    expect(isOpenExitCaseStatus(ExitCaseStatus.cancelled)).toBe(false);
    expect(isOpenExitCaseStatus(ExitCaseStatus.completed)).toBe(false);
    expect(isOpenExitCaseStatus(ExitCaseStatus.pending_clearance)).toBe(true);
  });
});
