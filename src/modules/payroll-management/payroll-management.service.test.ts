import { describe, expect, it } from 'vitest';
import { payrollManagementUtils } from '@/modules/payroll-management';

describe('payrollManagementUtils.normalizeCode', () => {
  it('normalizes payroll codes into uppercase underscore format', () => {
    expect(payrollManagementUtils.normalizeCode('Basic pay')).toBe('BASIC_PAY');
    expect(payrollManagementUtils.normalizeCode('hra-1')).toBe('HRA_1');
  });
});

describe('payrollManagementUtils.getMonthDateRange', () => {
  it('builds the UTC month date range', () => {
    const range = payrollManagementUtils.getMonthDateRange(2026, 2);
    expect(range.startDate.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(range.endDate.toISOString()).toBe('2026-02-28T00:00:00.000Z');
  });
});

describe('payrollManagementUtils.getDayOverlapCount', () => {
  it('returns the inclusive overlap day count', () => {
    const overlap = payrollManagementUtils.getDayOverlapCount(
      new Date('2026-02-10T00:00:00.000Z'),
      new Date('2026-02-15T00:00:00.000Z'),
      new Date('2026-02-01T00:00:00.000Z'),
      new Date('2026-02-28T00:00:00.000Z')
    );

    expect(overlap).toBe(6);
  });
});

describe('payrollManagementUtils.calculateFrozenAttendanceSummary', () => {
  it('treats unpaid absences as LOP for payroll freeze', () => {
    const summary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-1',
      employeeName: 'Khizar Shaikh',
      employeeCode: 'EMP001',
      monthDays: 30,
      workingDays: 30,
      offDays: 4,
      presentDays: 16,
      paidLeaveDays: 0,
      holidayDays: 0,
      periodLabel: 'June 2026'
    });

    expect(summary.absentDays).toBe(14);
    expect(summary.lopDays).toBe(14);
    expect(summary.payableDays).toBe(16);
    expect(summary.notes).toContain('treated as LOP');
    expect(summary.monthDays).toBe(30);
    expect(summary.offDays).toBe(4);
  });
});

describe('payrollManagementUtils.getPayrollScheduleDaySnapshot', () => {
  it('respects the second and fourth saturday payroll off-day pattern', () => {
    const schedule = {
      days: [
        {
          dayOfWeek: 'saturday',
          label: 'saturday',
          enabled: true,
          dailyMinutes: 480,
          startTime: '09:00',
          endTime: '18:00'
        }
      ],
      occurrenceRules: [],
      saturdayPattern: 'second_fourth'
    } as const;

    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule: schedule as unknown as Parameters<typeof payrollManagementUtils.getPayrollScheduleDaySnapshot>[0]['workSchedule'] },
        '2026-08-01'
      ).enabled
    ).toBe(false);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule: schedule as unknown as Parameters<typeof payrollManagementUtils.getPayrollScheduleDaySnapshot>[0]['workSchedule'] },
        '2026-08-08'
      ).enabled
    ).toBe(true);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule: schedule as unknown as Parameters<typeof payrollManagementUtils.getPayrollScheduleDaySnapshot>[0]['workSchedule'] },
        '2026-08-22'
      ).enabled
    ).toBe(true);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule: schedule as unknown as Parameters<typeof payrollManagementUtils.getPayrollScheduleDaySnapshot>[0]['workSchedule'] },
        '2026-08-29'
      ).enabled
    ).toBe(false);
  });
});
