import { describe, expect, it } from 'vitest';
import { attendanceUtils } from '@/modules/attendance';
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
      halfDayDays: 0,
      paidLeaveDays: 0,
      holidayDays: 0,
      periodLabel: 'June 2026'
    });

    expect(summary.absentDays).toBe(14);
    expect(summary.lopDays).toBe(14);
    expect(summary.payableDays).toBe(16);
    expect(summary.halfDayDays).toBe(0);
    expect(summary.notes).toContain('treated as LOP');
    expect(summary.monthDays).toBe(30);
    expect(summary.offDays).toBe(4);
  });
});

describe('payrollManagementUtils.calculateFrozenAttendanceSummary half-day handling', () => {
  it('keeps half-day attendance separate from full-day presents', () => {
    const summary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-2',
      employeeName: 'Asha Khan',
      employeeCode: 'EMP002',
      monthDays: 30,
      workingDays: 30,
      offDays: 4,
      presentDays: 16,
      halfDayDays: 4.5,
      paidLeaveDays: 0,
      holidayDays: 0,
      periodLabel: 'June 2026'
    });

    expect(summary.presentDays).toBe(16);
    expect(summary.halfDayDays).toBe(4.5);
    expect(summary.absentDays).toBe(9.5);
    expect(summary.payableDays).toBe(20.5);
  });
});

describe('payrollManagementUtils.calculateFrozenAttendanceSummary holiday handling', () => {
  it('keeps holiday counts separate from LOP calculations', () => {
    const summary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-3',
      employeeName: 'Noor Ali',
      employeeCode: 'EMP003',
      monthDays: 30,
      workingDays: 20,
      offDays: 4,
      presentDays: 10,
      halfDayDays: 2,
      paidLeaveDays: 1,
      holidayDays: 5,
      periodLabel: 'June 2026'
    });

    expect(summary.holidayDays).toBe(5);
    expect(summary.absentDays).toBe(7);
    expect(summary.lopDays).toBe(7);
    expect(summary.payableDays).toBe(13);
  });
});

describe('payrollManagementUtils.getPayrollScheduleDaySnapshot', () => {
  it('inherits weekday half-day thresholds from the resolved work schedule', () => {
    const workSchedule = {
      fullDayMinimumMinutes: 420,
      fullDayMinimumLabel: '7h 00m',
      halfDayMinimumMinutes: 240,
      halfDayMinimumLabel: '4h 00m',
      days: [
        {
          dayOfWeek: 'monday',
          label: 'monday',
          enabled: true,
          dailyMinutes: 480,
          dailyHoursLabel: '8h 00m',
          startTime: '09:00',
          endTime: '18:00',
          fullDayMinimumMinutes: 420,
          fullDayMinimumLabel: '7h 00m',
          halfDayMinimumMinutes: 240,
          halfDayMinimumLabel: '4h 00m',
          inheritsScheduleThresholds: false,
          resolvedFullDayMinimumMinutes: 420,
          resolvedFullDayMinimumLabel: '7h 00m',
          resolvedHalfDayMinimumMinutes: 240,
          resolvedHalfDayMinimumLabel: '4h 00m'
        }
      ],
      occurrenceRules: [],
      saturdayPattern: 'all_off'
    } as any;

    const scheduleDay = payrollManagementUtils.getPayrollScheduleDaySnapshot(
      {
        workSchedule: workSchedule as unknown as Parameters<
          typeof payrollManagementUtils.getPayrollScheduleDaySnapshot
        >[0]['workSchedule']
      },
      '2026-04-20'
    );

    expect(scheduleDay.fullDayMinimumMinutes).toBe(420);
    expect(scheduleDay.halfDayMinimumMinutes).toBe(240);
    expect(scheduleDay.resolvedFullDayMinimumMinutes).toBe(420);
    expect(scheduleDay.resolvedHalfDayMinimumMinutes).toBe(240);
  });
});

describe('payrollManagementUtils.getPayrollAttendanceDayValue', () => {
  it('counts half-day and short-day attendance as 0.5 for payroll freeze', () => {
    const workSchedule = {
      fullDayMinimumMinutes: 420,
      fullDayMinimumLabel: '7h 00m',
      halfDayMinimumMinutes: 240,
      halfDayMinimumLabel: '4h 00m',
      days: [
        {
          dayOfWeek: 'monday',
          label: 'monday',
          enabled: true,
          dailyMinutes: 480,
          dailyHoursLabel: '8h 00m',
          startTime: '09:00',
          endTime: '18:00',
          fullDayMinimumMinutes: 420,
          fullDayMinimumLabel: '7h 00m',
          halfDayMinimumMinutes: 240,
          halfDayMinimumLabel: '4h 00m',
          inheritsScheduleThresholds: false,
          resolvedFullDayMinimumMinutes: 420,
          resolvedFullDayMinimumLabel: '7h 00m',
          resolvedHalfDayMinimumMinutes: 240,
          resolvedHalfDayMinimumLabel: '4h 00m'
        }
      ],
      occurrenceRules: [],
      saturdayPattern: 'all_off'
    } as any;

    const scheduleResolution = { workSchedule } as any;
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(scheduleResolution, '2026-04-20');
    const halfDayRecord = {
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Calcutta',
      isHoliday: false,
      sessions: [
        {
          id: 'session-half',
          loginAt: new Date('2026-04-20T03:30:00.000Z'),
          logoutAt: new Date('2026-04-20T07:30:00.000Z'),
          breaks: []
        }
      ]
    } as unknown as Parameters<typeof payrollManagementUtils.getPayrollAttendanceDayValue>[0];
    const shortDayRecord = {
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Calcutta',
      isHoliday: false,
      sessions: [
        {
          id: 'session-short',
          loginAt: new Date('2026-04-20T03:30:00.000Z'),
          logoutAt: new Date('2026-04-20T05:30:00.000Z'),
          breaks: []
        }
      ]
    } as unknown as Parameters<typeof payrollManagementUtils.getPayrollAttendanceDayValue>[0];

    expect(
      payrollManagementUtils.getPayrollAttendanceDayValue(
        halfDayRecord,
        { resolution: scheduleResolution, scheduleDay },
        new Date('2026-04-20T23:59:59.999Z')
      )
    ).toBe(0.5);
    expect(
      payrollManagementUtils.getPayrollAttendanceDayValue(
        shortDayRecord,
        { resolution: scheduleResolution, scheduleDay },
        new Date('2026-04-20T23:59:59.999Z')
      )
    ).toBe(0.5);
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
