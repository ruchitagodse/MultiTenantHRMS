import { describe, expect, it } from 'vitest';
import { attendanceUtils } from '@/modules/attendance';
import { formatWorkSchedule } from '@/modules/work-schedules';
import { payrollManagementUtils } from '@/modules/payroll-management';
import { createEmptyAttendanceReportCell, summarizeAttendanceAccounting, type AttendanceAccountingDay } from '@/modules/attendance/attendance-accounting';

type FormattedWorkScheduleInput = Parameters<typeof formatWorkSchedule>[0];
type FormattedWorkSchedule = ReturnType<typeof formatWorkSchedule>;
type FormattedWorkScheduleDay = FormattedWorkScheduleInput['days'][number];
type PayrollAttendanceDayRecord = Parameters<typeof payrollManagementUtils.getPayrollAttendanceDayValue>[0];

describe('payrollManagementUtils.getSalaryRevisionDates', () => {
  it('closes the previous assignment on month end and starts the revision the next day', () => {
    const result = payrollManagementUtils.getSalaryRevisionDates('2026-06');

    expect(result.previousEffectiveTo.toISOString()).toBe('2026-06-30T00:00:00.000Z');
    expect(result.newEffectiveFrom.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('handles December to January rollover', () => {
    const result = payrollManagementUtils.getSalaryRevisionDates('2026-12');

    expect(result.previousEffectiveTo.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(result.newEffectiveFrom.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('rejects malformed ending months', () => {
    expect(() => payrollManagementUtils.getSalaryRevisionDates('2026-13')).toThrow(
      'Effective ending month must use YYYY-MM format'
    );
  });
});

describe('payroll attendance checkout validation', () => {
  it('allows completed and unmarked attendance', () => {
    expect(() => { payrollManagementUtils.ensurePayrollAttendanceSessionsClosed([
      { displayName: 'Employee', cells: [
        { dateKey: '2026-09-01', logoutTimeLabel: '18:00:00' },
        { dateKey: '2026-09-02', logoutTimeLabel: '--' }
      ] }
    ]); }).not.toThrow();
  });

  it('identifies each employee and date requiring a checkout correction', () => {
    expect(() => { payrollManagementUtils.ensurePayrollAttendanceSessionsClosed([
      { displayName: 'Kavita Ubhe', cells: [{ dateKey: '2026-09-30', logoutTimeLabel: 'Active' }] },
      { displayName: 'Prasad Mhaismale', cells: [{ dateKey: '2026-09-25', logoutTimeLabel: 'Active' }] }
    ]); }).toThrow('Attendance checkout is missing for 2 sessions: Kavita Ubhe (2026-09-30), Prasad Mhaismale (2026-09-25). Correct these attendance records before freezing or refreshing attendance.');
  });

  it('limits the displayed list while retaining the total number of missing checkouts', () => {
    expect(() => { payrollManagementUtils.ensurePayrollAttendanceSessionsClosed([
      { displayName: 'Employee', cells: Array.from({ length: 7 }, (_, index) => ({
        dateKey: `2026-09-${String(index + 1).padStart(2, '0')}`, logoutTimeLabel: 'Active'
      })) }
    ]); }).toThrow('Attendance checkout is missing for 7 sessions: Employee (2026-09-01), Employee (2026-09-02), Employee (2026-09-03), Employee (2026-09-04), Employee (2026-09-05), and 2 more.');
  });
});

const buildWorkDay = (
  dayOfWeek: FormattedWorkScheduleDay['dayOfWeek'],
  occurrenceNumbers: number[] = []
): FormattedWorkScheduleDay => ({
  id: `${dayOfWeek}-day`,
  dayOfWeek,
  enabled: true,
  dailyMinutes: 480,
  startTime: '09:00',
  endTime: '18:00',
  fullDayMinimumMinutes: 420,
  halfDayMinimumMinutes: 240,
  occurrences: occurrenceNumbers.map((occurrenceNumber) => ({
    id: `${dayOfWeek}-${String(occurrenceNumber)}`,
    occurrenceNumber,
    enabled: true
  })),
  breaks: []
});

const buildTestWorkSchedule = (): FormattedWorkSchedule =>
  formatWorkSchedule({
    id: 'schedule-1',
    tenantId: 'tenant-1',
    name: 'Standard schedule',
    effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    timezone: 'Asia/Calcutta',
    standardHoursPerDayMinutes: 480,
    fullDayMinimumMinutes: 420,
    halfDayMinimumMinutes: 240,
    scheduleType: 'clock_based',
    logoutGraceMinutes: 15,
    lateMarkEnabled: true,
    lateMarkGraceMinutes: 15,
    allowedLateMarksPerMonth: 3,
    lateMarkPenaltyMode: 'lop',
    isDefault: true,
    status: 'active',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    days: [
      buildWorkDay('monday'),
      buildWorkDay('tuesday'),
      buildWorkDay('wednesday'),
      buildWorkDay('thursday'),
      buildWorkDay('friday'),
      buildWorkDay('saturday', [2, 4]),
      buildWorkDay('sunday')
    ]
  });

describe('payrollManagementUtils.normalizeCode', () => {
  it('normalizes payroll codes into uppercase underscore format', () => {
    expect(payrollManagementUtils.normalizeCode('Basic pay')).toBe('BASIC_PAY');
    expect(payrollManagementUtils.normalizeCode('hra-1')).toBe('HRA_1');
  });
});

describe('shared report payroll snapshots', () => {
  it('preserves sandwich LOP, raw absence and the daily checkpoint together', () => {
    const makeDay = (code: string, working = true): AttendanceAccountingDay => ({
      dateKey: '2026-09-01', code, isServiceDay: true, isScheduledWorkingDay: working,
      isHoliday: code === 'NH', attendancePayable: code === 'P' ? 1 : code === 'HD' ? 0.5 : 0,
      paidLeave: 0, unpaidLeave: code === 'LOP' ? 1 : 0, isHalfDay: code === 'HD',
      isLateMarkPenalty: code === 'P / LM', lateMarkPenaltyMode: 'lop'
    });
    const accounting = summarizeAttendanceAccounting([
      ...Array.from({ length: 10 }, () => makeDay('P')),
      ...Array.from({ length: 3 }, () => makeDay('HD')),
      ...Array.from({ length: 2 }, () => makeDay('P / LM')),
      ...Array.from({ length: 2 }, () => makeDay('A')),
      ...Array.from({ length: 4 }, () => makeDay('LOP')),
      ...Array.from({ length: 2 }, () => makeDay('LOP', false)),
      ...Array.from({ length: 6 }, () => makeDay('WO', false)), makeDay('NH')
    ]);
    const row = {
      employeeId: 'emp-dnyanesh', employeeCode: 'EMP013', displayName: 'Dnyanesh Chavan',
      departmentName: 'PMC', joinDate: '2026-04-20', lastWorkingDay: null,
      cells: [createEmptyAttendanceReportCell('2026-09-01')], accounting,
      employmentWindowStart: '2026-09-01', employmentWindowEnd: '2026-09-30',
      fullPeriodScheduledWorkingDays: 22,
      summary: { workingDays: 21, wfhWorkdays: 0, wfoWorkdays: 15, presentAdjustedLeaves: 11.5,
        absent: 2, halfDay: 3, lop: 11.5, lateMarkCount: 8,
        exceededWorkDayCount: 0, totalExceededWorkMinutes: 0, totalExceededWorkLabel: '0h 00m' }
    };
    const frozen = payrollManagementUtils.buildFrozenAttendanceSummaryFromReport(row, {
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-30'), periodLabel: 'September 2026'
    });
    expect(frozen).toMatchObject({ workingDays: 21, payableDays: 11.5, lopDays: 11.5,
      workingDayLopDays: 9.5, nonWorkingDayLopDays: 2, calendarDayLopDays: 11.5,
      calendarDayPayableDays: 18.5, absentDays: 2, halfDayCount: 3, lateMarkCount: 8 });
    expect(frozen.reportSnapshot).toBeUndefined();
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
      lateMarkCount: 2,
      periodLabel: 'June 2026'
    });

    expect(summary.absentDays).toBe(14);
    expect(summary.lopDays).toBe(14);
    expect(summary.payableDays).toBe(16);
    expect(summary.halfDayDays).toBe(0);
    expect(summary.lateMarkCount).toBe(2);
    expect(summary.notes).toContain('Attendance LOP is limited to the employment window');
    expect(summary.monthDays).toBe(30);
    expect(summary.offDays).toBe(4);
  });

  it('freezes calendar and working day proration fields', () => {
    const summary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-1',
      employeeName: 'Khizar Shaikh',
      employeeCode: 'EMP001',
      monthDays: 31,
      workingDays: 26,
      offDays: 5,
      joiningAdjustmentDays: 2,
      exitAdjustmentDays: 1,
      presentDays: 20,
      halfDayDays: 1,
      paidLeaveDays: 2,
      holidayDays: 3,
      lateMarkCount: 0,
      periodLabel: 'July 2026'
    });

    expect(summary.calendarDays).toBe(31);
    expect(summary.scheduledWorkingDays).toBe(29);
    expect(summary.workingDayPayableDays).toBe(23);
    expect(summary.workingDayLopDays).toBe(3);
    expect(summary.calendarDayPayableDays).toBe(25);
    expect(summary.calendarDayLopDays).toBe(4);
    expect(summary.preJoiningNonServiceDays).toBe(2);
    expect(summary.employmentWindowCalendarDays).toBe(28);
    expect(summary.joiningAdjustmentDays).toBe(2);
    expect(summary.exitAdjustmentDays).toBe(1);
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
      lateMarkCount: 1,
      periodLabel: 'June 2026'
    });

    expect(summary.presentDays).toBe(16);
    expect(summary.halfDayDays).toBe(4.5);
    expect(summary.halfDayCount).toBe(9);
    expect(summary.lateMarkHalfDayLopDays).toBe(0);
    expect(summary.absentDays).toBe(9.5);
    expect(summary.payableDays).toBe(20.5);
  });

  it('tracks half-day late-mark LOP separately from regular half-day attendance', () => {
    const summary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-late-mark',
      employeeName: 'Late Mark Employee',
      employeeCode: 'EMP-LM',
      monthDays: 30,
      workingDays: 20,
      offDays: 4,
      presentDays: 10,
      halfDayDays: 1,
      lateMarkHalfDayLopDays: 0.5,
      paidLeaveDays: 0,
      holidayDays: 0,
      lateMarkCount: 3,
      periodLabel: 'June 2026'
    });

    expect(summary.halfDayDays).toBe(1);
    expect(summary.halfDayCount).toBe(2);
    expect(summary.lateMarkHalfDayLopDays).toBe(0.5);
    expect(summary.payableDays).toBe(11.5);
    expect(summary.lopDays).toBe(8.5);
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
      lateMarkCount: 3,
      periodLabel: 'June 2026'
    });

    expect(summary.holidayDays).toBe(5);
    expect(summary.absentDays).toBe(7);
    expect(summary.lopDays).toBe(7);
    expect(summary.payableDays).toBe(13);
  });
});

describe('payrollManagementUtils.calculateLossOfPayDeductionBase', () => {
  it('uses only flagged fixed or formula earning components for LOP deduction base', () => {
    const deductionBase = payrollManagementUtils.calculateLossOfPayDeductionBase([
      {
        componentType: 'earning',
        calculationMode: 'fixed',
        creditedAmount: 10000,
        prorateForLossOfPay: true
      },
      {
        componentType: 'earning',
        calculationMode: 'formula',
        creditedAmount: 2500,
        prorateForLossOfPay: true
      },
      {
        componentType: 'earning',
        calculationMode: 'fixed',
        creditedAmount: 4000,
        prorateForLossOfPay: false
      },
      {
        componentType: 'earning',
        calculationMode: 'input_based',
        creditedAmount: 3000,
        prorateForLossOfPay: true
      },
      {
        componentType: 'deduction',
        calculationMode: 'fixed',
        creditedAmount: 1200,
        prorateForLossOfPay: true
      }
    ]);

    expect(deductionBase).toBe(12500);
  });
});

describe('payrollManagementUtils.getPayrollScheduleDaySnapshot', () => {
  it('inherits weekday half-day thresholds from the resolved work schedule', () => {
    const workSchedule = buildTestWorkSchedule();

    const scheduleDay = payrollManagementUtils.getPayrollScheduleDaySnapshot(
      {
        workSchedule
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
    const workSchedule = buildTestWorkSchedule();

    const scheduleResolution = {
      source: 'tenant' as const,
      sourceLabel: 'Tenant default schedule',
      assignmentId: null,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      effectiveTo: null,
      workSchedule
    };
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(scheduleResolution, '2026-04-20');
    const halfDayRecord: PayrollAttendanceDayRecord = {
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Calcutta',
      isHoliday: false,
      sessions: [
        {
          loginAt: new Date('2026-04-20T03:30:00.000Z'),
          logoutAt: new Date('2026-04-20T07:30:00.000Z'),
          breaks: []
        }
      ]
    };
    const shortDayRecord: PayrollAttendanceDayRecord = {
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Calcutta',
      isHoliday: false,
      sessions: [
        {
          loginAt: new Date('2026-04-20T03:30:00.000Z'),
          logoutAt: new Date('2026-04-20T05:30:00.000Z'),
          breaks: []
        }
      ]
    };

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

  it('treats break-credit-qualified attendance as a full payroll day', () => {
    const workSchedule = buildTestWorkSchedule();
    workSchedule.days[0].breaks = [
      {
        id: 'break-lunch',
        name: 'Lunch',
        startTime: '13:00',
        endTime: '13:30',
        durationMinutes: 30,
        durationLabel: '0h 30m',
        sortOrder: 0,
        autoApplyOnLogout: true
      }
    ];

    const scheduleResolution = {
      source: 'tenant' as const,
      sourceLabel: 'Tenant default schedule',
      assignmentId: null,
      effectiveFrom: '2026-01-01T00:00:00.000Z',
      effectiveTo: null,
      workSchedule
    };
    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(scheduleResolution, '2026-04-20');
    const record: PayrollAttendanceDayRecord = {
      businessDateKey: '2026-04-20',
      timezone: 'Asia/Calcutta',
      isHoliday: false,
      sessions: [
        {
          loginAt: new Date('2026-04-20T03:30:00.000Z'),
          logoutAt: new Date('2026-04-20T10:45:00.000Z'),
          breaks: [
            {
              breakStartAt: new Date('2026-04-20T07:30:00.000Z'),
              breakEndAt: new Date('2026-04-20T08:15:00.000Z')
            }
          ]
        }
      ]
    };

    expect(
      payrollManagementUtils.getPayrollAttendanceDayValue(
        record,
        { resolution: scheduleResolution, scheduleDay },
        new Date('2026-04-20T23:59:59.999Z')
      )
    ).toBe(1);
  });
});

describe('payrollManagementUtils.calculatePayrollComponentProration', () => {
  const attendanceSummary = {
    employeeId: 'emp-4',
    employeeName: 'Ayaan Khan',
    employeeCode: 'EMP004',
    monthDays: 31,
    calendarDays: 31,
    scheduledWorkingDays: 25,
    fullPeriodScheduledWorkingDays: 25,
    workingDays: 24,
    offDays: 6,
    weeklyOffDays: 6,
    holidayDays: 1,
    payableDays: 20,
    lopDays: 4,
    workingDayPayableDays: 20,
    workingDayLopDays: 4,
    calendarDayPayableDays: 26,
    calendarDayLopDays: 5,
    employmentWindowStart: '2026-07-01T00:00:00.000Z',
    employmentWindowEnd: '2026-07-31T00:00:00.000Z',
    employmentWindowCalendarDays: 31,
    preJoiningNonServiceDays: 0,
    salaryEligibleCalendarDays: 26,
    salaryEligibleWorkingDays: 21,
    joiningAdjustmentDays: 0,
    exitAdjustmentDays: 0,
    halfDayDays: 1,
    halfDayCount: 2,
    paidLeaveDays: 3,
    presentDays: 18,
    absentDays: 4,
    lateMarkCount: 0,
    lateMarkHalfDayLopDays: 0,
    notes: 'Frozen'
  };

  it('uses calendar days for calendar proration', () => {
    const result = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 31000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'calendar_days',
      attendanceSummary
    });

    expect(result.divisor).toBe(31);
    expect(result.lopDays).toBe(5);
    expect(result.lopDeduction).toBe(5000);
    expect(result.creditedAmount).toBe(26000);
  });

  it('uses scheduled working days for working-day proration', () => {
    const result = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 25000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'working_days',
      attendanceSummary
    });

    expect(result.divisor).toBe(25);
    expect(result.lopDays).toBe(4);
    expect(result.lopDeduction).toBe(4000);
    expect(result.creditedAmount).toBe(21000);
  });

  it('uses a fixed divisor of 30 with calendar-style LOP counting for fixed-30 proration', () => {
    const result = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 30000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'fixed_30_days',
      attendanceSummary
    });

    expect(result.divisor).toBe(30);
    expect(result.lopDays).toBe(5);
    expect(result.lopDeduction).toBe(5000);
    expect(result.creditedAmount).toBe(25000);
  });

  it('uses salary-eligible days instead of pre-joining days as LOP for a mid-month joiner', () => {
    const joiningSummary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-joiner',
      employeeName: 'New Joiner',
      employeeCode: 'EMP-JOIN',
      monthDays: 31,
      workingDays: 5,
      fullPeriodScheduledWorkingDays: 23,
      offDays: 0,
      employmentWindowStart: '2026-07-27T00:00:00.000Z',
      employmentWindowEnd: '2026-07-31T00:00:00.000Z',
      employmentWindowCalendarDays: 5,
      joiningAdjustmentDays: 26,
      presentDays: 5,
      halfDayDays: 0,
      paidLeaveDays: 0,
      holidayDays: 0,
      lateMarkCount: 0,
      periodLabel: 'July 2026'
    });
    const result = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 30000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'fixed_30_days',
      attendanceSummary: joiningSummary
    });
    const calendarResult = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 31000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'calendar_days',
      attendanceSummary: joiningSummary
    });
    const workingDayResult = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 23000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'working_days',
      attendanceSummary: joiningSummary
    });

    expect(joiningSummary.workingDays).toBe(5);
    expect(joiningSummary.workingDayLopDays).toBe(0);
    expect(joiningSummary.calendarDayLopDays).toBe(0);
    expect(joiningSummary.preJoiningNonServiceDays).toBe(26);
    expect(joiningSummary.salaryEligibleCalendarDays).toBe(5);
    expect(result.joiningProrationApplied).toBe(true);
    expect(result.salaryEligibleDays).toBe(5);
    expect(result.divisor).toBe(30);
    expect(result.creditedAmount).toBe(5000);
    expect(calendarResult.divisor).toBe(31);
    expect(calendarResult.creditedAmount).toBe(5000);
    expect(workingDayResult.divisor).toBe(23);
    expect(workingDayResult.salaryEligibleDays).toBe(5);
    expect(workingDayResult.creditedAmount).toBe(5000);
  });

  it('preserves the existing fixed-30 LOP deduction for a full-month February employee', () => {
    const februarySummary = payrollManagementUtils.calculateFrozenAttendanceSummary({
      employeeId: 'emp-feb',
      employeeName: 'February Employee',
      employeeCode: 'EMP-FEB',
      monthDays: 28,
      workingDays: 28,
      offDays: 0,
      presentDays: 26,
      halfDayDays: 0,
      paidLeaveDays: 0,
      holidayDays: 0,
      lateMarkCount: 0,
      periodLabel: 'February 2026'
    });
    const result = payrollManagementUtils.calculatePayrollComponentProration({
      monthlyAmount: 30000,
      componentType: 'earning',
      isProratable: true,
      prorationMethod: 'fixed_30_days',
      attendanceSummary: februarySummary
    });

    expect(februarySummary.workingDayLopDays).toBe(2);
    expect(result.joiningProrationApplied).toBe(false);
    expect(result.lopDeduction).toBe(2000);
    expect(result.creditedAmount).toBe(28000);
  });
});

describe('payrollManagementUtils.getPayrollScheduleDaySnapshot', () => {
  it('respects the second and fourth saturday payroll off-day pattern', () => {
    const workSchedule = buildTestWorkSchedule();

    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule },
        '2026-08-01'
      ).enabled
    ).toBe(false);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule },
        '2026-08-08'
      ).enabled
    ).toBe(true);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule },
        '2026-08-22'
      ).enabled
    ).toBe(true);
    expect(
      payrollManagementUtils.getPayrollScheduleDaySnapshot(
        { workSchedule },
        '2026-08-29'
      ).enabled
    ).toBe(false);
  });
});
