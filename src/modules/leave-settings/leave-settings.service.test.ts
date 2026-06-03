import { describe, expect, it } from 'vitest';
import { LeaveApprovalMode } from '@prisma/client';
import { leaveSettingsUtils } from './leave-settings.service';

describe('leaveSettingsUtils', () => {
  it('exposes the default monthly accrual policy', () => {
    expect(leaveSettingsUtils.leavePolicyDefaults.paidLeavesPerMonth).toBe(2);
    expect(leaveSettingsUtils.leavePolicyDefaults.sandwichAdvanceNoticeExemptionDays).toBe(15);
    expect(leaveSettingsUtils.leavePolicyDefaults.approvalMode).toBe(
      LeaveApprovalMode.manager_then_hr
    );
  });

  it('provides common seed leave types', () => {
    expect(leaveSettingsUtils.leaveTypeSeedDefaults.map((item) => item.code)).toEqual([
      'CL',
      'SL',
      'EL',
      'LOP'
    ]);
  });

  it('rejects invalid final approval combinations', () => {
    expect(() => {
      leaveSettingsUtils.assertApprovalCombination(
        LeaveApprovalMode.manager_only,
        'hr'
      );
    }).toThrow();

    expect(() => {
      leaveSettingsUtils.assertApprovalCombination(
        LeaveApprovalMode.hr_only,
        'manager'
      );
    }).toThrow();
  });
});
