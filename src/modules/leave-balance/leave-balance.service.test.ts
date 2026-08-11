import { describe, expect, it } from 'vitest';
import { buildLeaveAccountingPlan } from './leave-balance.service';

const defaultPolicyYear = {
  accrualYearStartMonth: 1,
  accrualYearStartDay: 1
} as const;

const day = (dateKey: string, weight = 1) => ({
  dateKey,
  leaveYear: Number(dateKey.slice(0, 4)),
  counted: true,
  weight
});

describe('leave-balance accounting plan', () => {
  it('splits paid leave and loss of pay when balance is insufficient', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-06-01'), day('2026-06-02'), day('2026-06-03'), day('2026-06-04'), day('2026-06-05')],
      2,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(5);
    expect(plan.totalPaidDays).toBe(2);
    expect(plan.totalLopDays).toBe(3);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 5,
        paidDays: 2,
        lopDays: 3
      })
    ]);
  });

  it('allocates paid leave across yearly segments in chronological order', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-12-31'), day('2027-01-01')],
      1,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(2);
    expect(plan.totalPaidDays).toBe(1);
    expect(plan.totalLopDays).toBe(1);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 1,
        paidDays: 1,
        lopDays: 0
      }),
      expect.objectContaining({
        leaveYear: 2027,
        totalDays: 1,
        paidDays: 0,
        lopDays: 1
      })
    ]);
  });

  it('rejects leave when loss of pay is disabled and balance is insufficient', () => {
    expect(() => {
      buildLeaveAccountingPlan([day('2026-06-01'), day('2026-06-02')], 1, false, defaultPolicyYear);
    }).toThrow(/Loss of Pay fallback is disabled/);
  });

  it('supports half-day leave weights in accounting plans', () => {
    const plan = buildLeaveAccountingPlan(
      [day('2026-06-01', 0.5), day('2026-06-02'), day('2026-06-03')],
      1,
      true,
      defaultPolicyYear
    );

    expect(plan.totalDays).toBe(2.5);
    expect(plan.totalPaidDays).toBe(1);
    expect(plan.totalLopDays).toBe(1.5);
    expect(plan.segments).toEqual([
      expect.objectContaining({
        leaveYear: 2026,
        totalDays: 2.5,
        paidDays: 1,
        lopDays: 1.5
      })
    ]);
  });
});

