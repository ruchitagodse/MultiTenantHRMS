export type AttendanceAccountingDay = {
  dateKey: string;
  code: string;
  isServiceDay: boolean;
  isScheduledWorkingDay: boolean;
  isHoliday: boolean;
  attendancePayable: number;
  paidLeave: number;
  unpaidLeave: number;
  isHalfDay: boolean;
  isLateMarkPenalty: boolean;
  lateMarkPenaltyMode: 'lop' | 'lop_half_day' | null;
};

const round = (value: number) => Number(value.toFixed(2));

export const createEmptyAttendanceReportCell = (dateKey: string) => ({
  dateKey, code: '', isScheduledWorkingDay: false, isHoliday: false,
  paidLeaveFraction: 0, lopLeaveFraction: 0,
  workMode: null as 'wfo' | 'wfh' | null,
  loginTimeLabel: '--', logoutTimeLabel: '--', totalWorkedLabel: '--', totalWorkedMinutes: 0,
  scheduledWorkMinutes: 0, exceededWorkMinutes: 0, breakTimeLabel: '--', breakMinutes: 0,
  scheduleStartTime: null as string | null, loginLateMinutes: null as number | null,
  scheduleEndTime: null as string | null,
  lateMarkGraceMinutes: null as number | null, allowedLateMarksPerMonth: null as number | null,
  logoutLateMinutes: null as number | null, logoutGraceMinutes: null as number | null,
  lateMarkSequenceNumber: null as number | null, isLateLogin: false, isLateMarkPenalty: false,
  lateMarkPenaltyMode: null as 'lop' | 'lop_half_day' | null,
  isLongBreak: false, isTotalWorkExceeded: false, isBeforeJoinDate: true,
  firstLoginAt: null as string | null, lastLogoutAt: null as string | null,
  hasActiveSession: false, timezone: null as string | null,
  isAdjusted: false, calculatedCode: null as string | null, hasHistory: false,
  adjustmentType: null as string | null
});

/** Keep scheduled working days separate from policy-counted non-working leave. */
export const summarizeAttendanceAccounting = (days: AttendanceAccountingDay[]) => {
  let workingDays = 0;
  let offDays = 0;
  let holidayDays = 0;
  let presentDays = 0;
  let halfDayDays = 0;
  let halfDayCount = 0;
  let lateMarkHalfDayLopDays = 0;
  let paidLeaveDays = 0;
  let absentDays = 0;
  let workingDayLopDays = 0;
  let nonWorkingDayLopDays = 0;
  for (const day of days) {
    if (!day.isServiceDay) continue;
    const working = day.isScheduledWorkingDay && !day.isHoliday;
    if (!day.isScheduledWorkingDay) offDays += 1;
    else if (day.isHoliday) holidayDays += 1;
    else workingDays += 1;
    if (!working) {
      nonWorkingDayLopDays += Math.min(1, day.unpaidLeave);
      continue;
    }
    const attendance = Math.min(1, Math.max(0, day.attendancePayable));
    const paidLeave = Math.min(1 - attendance, Math.max(0, day.paidLeave));
    if (day.isHalfDay) {
      halfDayCount += 1;
      halfDayDays += attendance;
    } else if (day.isLateMarkPenalty && day.lateMarkPenaltyMode === 'lop_half_day') {
      lateMarkHalfDayLopDays += attendance;
    } else {
      presentDays += attendance;
    }
    paidLeaveDays += paidLeave;
    // Empty future cells are pending, not unpaid absence.
    if (day.code === '') continue;
    const lop = Math.max(0, 1 - attendance - paidLeave);
    workingDayLopDays += lop;
    if (day.code === 'A' || day.code.endsWith('/A')) absentDays += Math.max(0, lop - day.unpaidLeave);
  }
  const payableDays = round(presentDays + halfDayDays + lateMarkHalfDayLopDays + paidLeaveDays);
  return {
    workingDays, offDays, holidayDays,
    presentDays: round(presentDays), halfDayDays: round(halfDayDays), halfDayCount,
    lateMarkHalfDayLopDays: round(lateMarkHalfDayLopDays), paidLeaveDays: round(paidLeaveDays),
    absentDays: round(absentDays), payableDays,
    workingDayLopDays: round(workingDayLopDays),
    nonWorkingDayLopDays: round(nonWorkingDayLopDays),
    lopDays: round(workingDayLopDays + nonWorkingDayLopDays)
  };
};

export type LeaveAccountingDate = { dateKey: string; weight: number; isWorkingDay: boolean };
export type LeaveAccountingAllocation = {
  startDate: Date;
  endDate: Date;
  totalDays: number;
  paidDays: number;
  lopDays: number;
};

/** Saved allocation totals decide whether excluded dates were counted as sandwich leave. */
export const distributeApprovedLeave = (
  dates: LeaveAccountingDate[],
  allocations: LeaveAccountingAllocation[]
) => {
  const result = new Map<string, { paidFraction: number; lopFraction: number }>();
  for (const allocation of allocations) {
    const start = allocation.startDate.toISOString().slice(0, 10);
    const end = allocation.endDate.toISOString().slice(0, 10);
    const segment = dates.filter(day => day.dateKey >= start && day.dateKey <= end);
    const workingWeight = segment.reduce((sum, day) => sum + (day.isWorkingDay ? day.weight : 0), 0);
    let nonWorkingWeight = Math.max(0, allocation.totalDays - workingWeight);
    let paid = allocation.paidDays;
    let unpaid = allocation.lopDays;
    let remaining = allocation.totalDays;
    for (const day of segment) {
      const weight = day.isWorkingDay ? day.weight : Math.min(day.weight, nonWorkingWeight);
      if (!day.isWorkingDay) nonWorkingWeight = round(Math.max(0, nonWorkingWeight - weight));
      const counted = Math.min(weight, remaining);
      const paidFraction = Math.min(paid, counted);
      const lopFraction = Math.min(unpaid, counted - paidFraction);
      paid = round(paid - paidFraction);
      unpaid = round(unpaid - lopFraction);
      remaining = round(remaining - counted);
      if (paidFraction + lopFraction > 0) {
        const existing = result.get(day.dateKey);
        result.set(day.dateKey, {
          paidFraction: round((existing?.paidFraction ?? 0) + paidFraction),
          lopFraction: round((existing?.lopFraction ?? 0) + lopFraction)
        });
      }
    }
  }
  return result;
};
