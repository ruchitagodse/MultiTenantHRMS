import { describe, expect, it } from 'vitest';
import { distributeApprovedLeave, summarizeAttendanceAccounting, type AttendanceAccountingDay } from './attendance-accounting';

const day = (code: string, overrides: Partial<AttendanceAccountingDay> = {}): AttendanceAccountingDay => ({
  dateKey: '2026-09-01', code, isServiceDay: true, isScheduledWorkingDay: true, isHoliday: false,
  attendancePayable: code === 'P' ? 1 : code === 'HD' ? 0.5 : 0,
  paidLeave: 0, unpaidLeave: code === 'LOP' ? 1 : 0,
  isHalfDay: code === 'HD', isLateMarkPenalty: code === 'P / LM', lateMarkPenaltyMode: 'lop',
  ...overrides
});

describe('shared monthly attendance accounting', () => {
  it('retains Dnyanesh’s sandwich LOP without inflating scheduled working days', () => {
    const days = [
      ...Array.from({ length: 10 }, () => day('P')),
      ...Array.from({ length: 3 }, () => day('HD')),
      ...Array.from({ length: 2 }, () => day('P / LM')),
      ...Array.from({ length: 2 }, () => day('A')),
      ...Array.from({ length: 4 }, () => day('LOP')),
      ...Array.from({ length: 2 }, () => day('LOP', { isScheduledWorkingDay: false })),
      ...Array.from({ length: 6 }, () => day('WO', { isScheduledWorkingDay: false })),
      day('NH', { isHoliday: true })
    ];
    expect(summarizeAttendanceAccounting(days)).toMatchObject({
      workingDays: 21, offDays: 8, holidayDays: 1, presentDays: 10, halfDayCount: 3,
      halfDayDays: 1.5, payableDays: 11.5, workingDayLopDays: 9.5,
      nonWorkingDayLopDays: 2, lopDays: 11.5, absentDays: 2
    });
  });

  it('does not use off-day attendance to offset working-day absence', () => {
    const summary = summarizeAttendanceAccounting([
      ...Array.from({ length: 5 }, () => day('A')),
      day('P', { isScheduledWorkingDay: false })
    ]);
    expect(summary).toMatchObject({ payableDays: 0, workingDayLopDays: 5, absentDays: 5 });
  });

  it('accounts for the unattended half of a half-day leave', () => {
    expect(summarizeAttendanceAccounting([day('PL/A', { paidLeave: 0.5 })]))
      .toMatchObject({ payableDays: 0.5, lopDays: 0.5, absentDays: 0.5 });
    expect(summarizeAttendanceAccounting([day('HLOP/A', { unpaidLeave: 0.5 })]))
      .toMatchObject({ payableDays: 0, lopDays: 1, absentDays: 0.5 });
  });

  it('caps attendance plus paid leave at one day and skips dates outside service', () => {
    expect(summarizeAttendanceAccounting([
      day('HD/PL', { attendancePayable: 0.5, isHalfDay: true, paidLeave: 0.5 }),
      day('P', { paidLeave: 1 }), day('A', { isServiceDay: false }), day('')
    ])).toMatchObject({ payableDays: 2, paidLeaveDays: 0.5, halfDayCount: 1, lopDays: 0, absentDays: 0 });
  });

  it('keeps half-day late penalties separate from regular half-days', () => {
    expect(summarizeAttendanceAccounting([
      day('P / LM', { attendancePayable: 0.5, lateMarkPenaltyMode: 'lop_half_day' }), day('HD')
    ])).toMatchObject({ payableDays: 1, halfDayCount: 1, halfDayDays: 0.5, lateMarkHalfDayLopDays: 0.5, lopDays: 1 });
  });
});

describe('approved leave date distribution', () => {
  const dates = ['17', '18', '19', '20', '21', '22'].map(date => ({
    dateKey: `2026-09-${date}`, weight: 1, isWorkingDay: date !== '19' && date !== '20'
  }));
  const allocation = (totalDays: number, paidDays: number, lopDays: number) => ({
    startDate: new Date('2026-09-17'), endDate: new Date('2026-09-22'), totalDays, paidDays, lopDays
  });

  it('distributes four paid days without inventing two paid weekend days', () => {
    const result = distributeApprovedLeave(dates, [allocation(4, 4, 0)]);
    expect([...result.keys()]).toEqual(['2026-09-17', '2026-09-18', '2026-09-21', '2026-09-22']);
    expect([...result.values()].reduce((sum, value) => sum + value.paidFraction, 0)).toBe(4);
  });

  it('retains six approved sandwich unpaid days', () => {
    const result = distributeApprovedLeave(dates, [allocation(6, 0, 6)]);
    expect(result.size).toBe(6);
    expect(result.get('2026-09-19')).toEqual({ paidFraction: 0, lopFraction: 1 });
  });

  it('distributes mixed paid/unpaid allocations over the full range before month filtering', () => {
    const result = distributeApprovedLeave([
      { dateKey: '2026-08-31', weight: 1, isWorkingDay: true },
      { dateKey: '2026-09-01', weight: 0.5, isWorkingDay: true }
    ], [{ startDate: new Date('2026-08-31'), endDate: new Date('2026-09-01'), totalDays: 1.5, paidDays: 1, lopDays: 0.5 }]);
    expect(result.get('2026-09-01')).toEqual({ paidFraction: 0, lopFraction: 0.5 });
  });
});
