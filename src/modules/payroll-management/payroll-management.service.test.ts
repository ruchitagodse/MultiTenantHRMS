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
      workingDays: 30,
      presentDays: 16,
      paidLeaveDays: 0,
      holidayDays: 0,
      periodLabel: 'June 2026'
    });

    expect(summary.absentDays).toBe(14);
    expect(summary.lopDays).toBe(14);
    expect(summary.payableDays).toBe(16);
    expect(summary.notes).toContain('treated as LOP');
  });
});
