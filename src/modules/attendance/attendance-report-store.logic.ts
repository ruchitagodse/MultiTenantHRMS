import { createEmptyAttendanceReportCell, summarizeAttendanceAccounting } from './attendance-accounting';

/**
 * Pure logic for the saved attendance report: turning calculated report cells into
 * stored day records, deciding which adjustments fit a day, detecting changes, and
 * rebuilding the report shape from stored rows. No database access here.
 */

export const ATTENDANCE_REPORT_CALC_VERSION = 1;

type PenaltyMode = 'lop' | 'lop_half_day' | null;

/** The subset of a calculated report cell that gets saved. */
export type ReportCellInput = {
  dateKey: string;
  code: string;
  isScheduledWorkingDay: boolean;
  isHoliday: boolean;
  paidLeaveFraction: number;
  lopLeaveFraction: number;
  workMode: 'wfo' | 'wfh' | null;
  firstLoginAt: string | null;
  lastLogoutAt: string | null;
  hasActiveSession: boolean;
  timezone: string | null;
  totalWorkedMinutes: number;
  breakMinutes: number;
  scheduledWorkMinutes: number;
  exceededWorkMinutes: number;
  scheduleStartTime: string | null;
  scheduleEndTime?: string | null;
  loginLateMinutes: number | null;
  lateMarkGraceMinutes: number | null;
  logoutLateMinutes?: number | null;
  logoutGraceMinutes?: number | null;
  allowedLateMarksPerMonth: number | null;
  lateMarkSequenceNumber: number | null;
  isLateLogin: boolean;
  isLateMarkPenalty: boolean;
  lateMarkPenaltyMode: PenaltyMode;
  isBeforeJoinDate: boolean;
};

export type ReportStoreDeps = {
  getAttendancePayable: (cell: {
    code: string;
    isLateMarkPenalty?: boolean;
    lateMarkPenaltyMode?: PenaltyMode;
  }) => number;
  formatTime: (value: Date | null, timezone: string) => string;
  formatMinutes: (minutes: number) => string;
  breakWarningMinutes: number;
};

/**
 * What the calculator is told to do for one employee and day:
 * treat a half day as a full day, and/or ignore the late mark.
 */
export type ReportDayOverride = { treatAsFullDay: boolean; waiveLateMark: boolean };

/** The adjustments a tenant admin can make, and how each one changes the calculation. */
export const ADJUSTMENT_TYPES = {
  full_day: {
    label: 'Count as full day',
    override: { treatAsFullDay: true, waiveLateMark: true }
  },
  full_day_late_mark: {
    label: 'Count as full day and as a late mark',
    override: { treatAsFullDay: true, waiveLateMark: false }
  },
  waive_late_mark: {
    label: 'Waive late mark',
    override: { treatAsFullDay: false, waiveLateMark: true }
  }
} as const;

export type AdjustmentType = keyof typeof ADJUSTMENT_TYPES;

export const isAdjustmentType = (value: string): value is AdjustmentType =>
  Object.prototype.hasOwnProperty.call(ADJUSTMENT_TYPES, value);

export const overrideForAdjustmentType = (type: AdjustmentType): ReportDayOverride => ({
  treatAsFullDay: ADJUSTMENT_TYPES[type].override.treatAsFullDay,
  waiveLateMark: ADJUSTMENT_TYPES[type].override.waiveLateMark
});

/** What is known about a day when deciding which adjustments fit it. */
export type AdjustableDayFacts = {
  isServiceDay: boolean;
  isScheduledWorkingDay: boolean;
  isHoliday: boolean;
  /** What the system calculated, before any adjustment. */
  calculatedCode: string;
  /** What the report shows now (after adjustments). */
  finalCode: string;
  /** The day currently counts as a late mark. */
  isLateMark: boolean;
  isLateMarkPenalty: boolean;
  loginLateMinutes: number | null;
  lateMarkGraceMinutes: number | null;
  hasActiveSession: boolean;
  paidLeaveFraction: number;
  lopLeaveFraction: number;
  /** The adjustment that is active on this day, if any. */
  activeAdjustmentType: string | null;
};

export type AvailableAdjustment = { type: AdjustmentType; label: string };

/**
 * The adjustments that make sense for a day:
 * - a half day can be counted as a full day (and, if the login was late, also as a late mark);
 * - a day that counts as a late mark can have that late mark waived.
 * Leave, absences, weekly offs, holidays, future days and on-time full days have none.
 */
export const getAvailableAdjustments = (day: AdjustableDayFacts): AvailableAdjustment[] => {
  const isWorkingDay = day.isServiceDay && day.isScheduledWorkingDay && !day.isHoliday;
  const hasLeave = day.paidLeaveFraction > 0 || day.lopLeaveFraction > 0;

  if (!isWorkingDay || hasLeave || day.hasActiveSession || day.calculatedCode === '') {
    return [];
  }

  const types: AdjustmentType[] = [];

  if (day.calculatedCode === 'HD' || day.calculatedCode === 'SD') {
    types.push('full_day');

    if (day.lateMarkGraceMinutes !== null && (day.loginLateMinutes ?? 0) > day.lateMarkGraceMinutes) {
      types.push('full_day_late_mark');
    }
  } else if (day.isLateMark) {
    // Any late mark can be waived. It is then left out of the count, so the penalty falls on whichever
    // late days come to be on the Nth place.
    types.push('waive_late_mark');
  }

  return types
    .filter((type) => type !== day.activeAdjustmentType)
    .map((type) => ({
      type,
      label:
        type === 'waive_late_mark' && day.isLateMarkPenalty
          ? 'Convert to P (waive late mark)'
          : ADJUSTMENT_TYPES[type].label
    }));
};

/**
 * True when a day only moved between Present and the late-mark penalty. That happens when late marks
 * are renumbered (another day was waived, corrected or came in late); only the number of penalties
 * matters, so such a move is not recorded as a change.
 */
export const isLateMarkShiftOnly = (before: { finalCode: string }, after: { finalCode: string }) =>
  before.finalCode !== after.finalCode &&
  (before.finalCode === 'P' || before.finalCode === 'P / LM') &&
  (after.finalCode === 'P' || after.finalCode === 'P / LM');

export const isHalfDayCode = (code: string) => code === 'HD' || code.startsWith('HD/');

const round2 = (value: number) => Number(value.toFixed(2));

/** Per-day payable and LOP, computed with the same accounting used for monthly totals. */
export const computeDayValues = (input: {
  dateKey: string;
  code: string;
  isServiceDay: boolean;
  isScheduledWorkingDay: boolean;
  isHoliday: boolean;
  attendancePayable: number;
  paidLeave: number;
  unpaidLeave: number;
  isLateMarkPenalty: boolean;
  lateMarkPenaltyMode: PenaltyMode;
}) => {
  const summary = summarizeAttendanceAccounting([
    {
      dateKey: input.dateKey,
      code: input.code,
      isServiceDay: input.isServiceDay,
      isScheduledWorkingDay: input.isScheduledWorkingDay,
      isHoliday: input.isHoliday,
      attendancePayable: input.attendancePayable,
      paidLeave: input.paidLeave,
      unpaidLeave: input.unpaidLeave,
      isHalfDay: isHalfDayCode(input.code),
      isLateMarkPenalty: input.isLateMarkPenalty,
      lateMarkPenaltyMode: input.lateMarkPenaltyMode
    }
  ]);

  return { payable: round2(summary.payableDays), lop: round2(summary.lopDays) };
};

export type ReportDayRecord = {
  tenantId: string;
  periodId: string;
  employeeId: string;
  businessDate: Date;
  businessDateKey: string;
  timezone: string | null;
  calculatedCode: string;
  calculatedPayable: number;
  calculatedLop: number;
  calculatedAttendancePayable: number;
  finalCode: string;
  finalPayable: number;
  finalLop: number;
  finalAttendancePayable: number;
  finalPaidLeave: number;
  finalUnpaidLeave: number;
  isAdjusted: boolean;
  appliedAdjustmentId: string | null;
  paidLeaveFraction: number;
  lopLeaveFraction: number;
  workMode: 'wfo' | 'wfh' | null;
  firstLoginAt: Date | null;
  lastLogoutAt: Date | null;
  hasActiveSession: boolean;
  workedMinutes: number;
  breakMinutes: number;
  scheduledMinutes: number;
  exceededMinutes: number;
  scheduleStartTime: string | null;
  scheduleEndTime: string | null;
  isServiceDay: boolean;
  isScheduledWorkingDay: boolean;
  isHoliday: boolean;
  isLateMark: boolean;
  loginLateMinutes: number | null;
  lateMarkGraceMinutes: number | null;
  logoutLateMinutes: number | null;
  logoutGraceMinutes: number | null;
  allowedLateMarks: number | null;
  lateMarkSequence: number | null;
  isLateMarkPenalty: boolean;
  lateMarkPenaltyMode: PenaltyMode;
  calcVersion: number;
};

/**
 * Builds the stored record for one day.
 * `cell` is the plain system calculation; `finalCell` is the same day recalculated with the
 * tenant admin's adjustments (omit it when there are none). The calculated values come from
 * `cell`; the final values and the late-mark fields come from `finalCell`.
 */
export const buildReportDayRecord = (
  input: {
    tenantId: string;
    periodId: string;
    employeeId: string;
    cell: ReportCellInput;
    finalCell?: ReportCellInput | null;
    adjustmentId?: string | null;
  },
  deps: ReportStoreDeps
): ReportDayRecord => {
  const { cell } = input;
  const finalCell = input.finalCell ?? cell;
  const isServiceDay = !cell.isBeforeJoinDate;
  const calculatedAttendancePayable = deps.getAttendancePayable(cell);
  const calculatedValues = computeDayValues({
    dateKey: cell.dateKey,
    code: cell.code,
    isServiceDay,
    isScheduledWorkingDay: cell.isScheduledWorkingDay,
    isHoliday: cell.isHoliday,
    attendancePayable: calculatedAttendancePayable,
    paidLeave: cell.paidLeaveFraction,
    unpaidLeave: cell.lopLeaveFraction,
    isLateMarkPenalty: cell.isLateMarkPenalty,
    lateMarkPenaltyMode: cell.lateMarkPenaltyMode
  });
  const finalAttendancePayable = deps.getAttendancePayable(finalCell);
  const finalValues = computeDayValues({
    dateKey: finalCell.dateKey,
    code: finalCell.code,
    isServiceDay,
    isScheduledWorkingDay: finalCell.isScheduledWorkingDay,
    isHoliday: finalCell.isHoliday,
    attendancePayable: finalAttendancePayable,
    paidLeave: finalCell.paidLeaveFraction,
    unpaidLeave: finalCell.lopLeaveFraction,
    isLateMarkPenalty: finalCell.isLateMarkPenalty,
    lateMarkPenaltyMode: finalCell.lateMarkPenaltyMode
  });
  return {
    tenantId: input.tenantId,
    periodId: input.periodId,
    employeeId: input.employeeId,
    businessDate: new Date(`${cell.dateKey}T00:00:00.000Z`),
    businessDateKey: cell.dateKey,
    timezone: cell.timezone,
    calculatedCode: cell.code,
    calculatedPayable: calculatedValues.payable,
    calculatedLop: calculatedValues.lop,
    calculatedAttendancePayable,
    finalCode: finalCell.code,
    finalPayable: finalValues.payable,
    finalLop: finalValues.lop,
    finalAttendancePayable,
    finalPaidLeave: finalCell.paidLeaveFraction,
    finalUnpaidLeave: finalCell.lopLeaveFraction,
    // Only the day HR adjusted is marked as adjusted; other days whose late-mark penalty moved because
    // of it are not.
    isAdjusted: Boolean(input.adjustmentId),
    appliedAdjustmentId: input.adjustmentId ?? null,
    paidLeaveFraction: cell.paidLeaveFraction,
    lopLeaveFraction: cell.lopLeaveFraction,
    workMode: cell.workMode,
    firstLoginAt: cell.firstLoginAt ? new Date(cell.firstLoginAt) : null,
    lastLogoutAt: cell.lastLogoutAt ? new Date(cell.lastLogoutAt) : null,
    hasActiveSession: cell.hasActiveSession,
    workedMinutes: cell.totalWorkedMinutes,
    breakMinutes: cell.breakMinutes,
    scheduledMinutes: cell.scheduledWorkMinutes,
    exceededMinutes: cell.exceededWorkMinutes,
    scheduleStartTime: cell.scheduleStartTime,
    scheduleEndTime: cell.scheduleEndTime ?? null,
    isServiceDay,
    isScheduledWorkingDay: cell.isScheduledWorkingDay,
    isHoliday: cell.isHoliday,
    isLateMark: finalCell.isLateLogin,
    loginLateMinutes: finalCell.loginLateMinutes,
    lateMarkGraceMinutes: finalCell.lateMarkGraceMinutes,
    logoutLateMinutes: finalCell.logoutLateMinutes ?? null,
    logoutGraceMinutes: finalCell.logoutGraceMinutes ?? null,
    allowedLateMarks: finalCell.allowedLateMarksPerMonth,
    lateMarkSequence: finalCell.lateMarkSequenceNumber,
    isLateMarkPenalty: finalCell.isLateMarkPenalty,
    lateMarkPenaltyMode: finalCell.lateMarkPenaltyMode,
    calcVersion: ATTENDANCE_REPORT_CALC_VERSION
  };
};

type Numeric = number | { toString(): string };

/** A stored row as read back from the database (Decimal columns as numbers or Decimals). */
export type StoredDayRow = Omit<
  ReportDayRecord,
  | 'calculatedPayable'
  | 'calculatedLop'
  | 'calculatedAttendancePayable'
  | 'finalPayable'
  | 'finalLop'
  | 'finalAttendancePayable'
  | 'finalPaidLeave'
  | 'finalUnpaidLeave'
  | 'paidLeaveFraction'
  | 'lopLeaveFraction'
> & {
  id: string;
  calculatedPayable: Numeric;
  calculatedLop: Numeric;
  calculatedAttendancePayable: Numeric;
  finalPayable: Numeric;
  finalLop: Numeric;
  finalAttendancePayable: Numeric;
  finalPaidLeave: Numeric;
  finalUnpaidLeave: Numeric;
  paidLeaveFraction: Numeric;
  lopLeaveFraction: Numeric;
};

const num = (value: Numeric) => round2(Number(value));

export const normalizePenaltyMode = (value: string | null): PenaltyMode =>
  value === 'lop' || value === 'lop_half_day' ? value : null;

/** The facts about a stored day that decide which adjustments are available. */
export const storedRowToAdjustableFacts = (
  row: StoredDayRow,
  activeAdjustmentType: string | null
): AdjustableDayFacts => ({
  isServiceDay: row.isServiceDay,
  isScheduledWorkingDay: row.isScheduledWorkingDay,
  isHoliday: row.isHoliday,
  calculatedCode: row.calculatedCode,
  finalCode: row.finalCode,
  isLateMark: row.isLateMark,
  isLateMarkPenalty: row.isLateMarkPenalty,
  loginLateMinutes: row.loginLateMinutes,
  lateMarkGraceMinutes: row.lateMarkGraceMinutes,
  hasActiveSession: row.hasActiveSession,
  paidLeaveFraction: num(row.paidLeaveFraction),
  lopLeaveFraction: num(row.lopLeaveFraction),
  activeAdjustmentType
});

/** Comparable projection of a record; used to decide whether a stored row changed. */
export const projectDayRecord = (row: ReportDayRecord | StoredDayRow) => ({
  timezone: row.timezone,
  calculatedCode: row.calculatedCode,
  calculatedPayable: num(row.calculatedPayable),
  calculatedLop: num(row.calculatedLop),
  calculatedAttendancePayable: num(row.calculatedAttendancePayable),
  finalCode: row.finalCode,
  finalPayable: num(row.finalPayable),
  finalLop: num(row.finalLop),
  finalAttendancePayable: num(row.finalAttendancePayable),
  finalPaidLeave: num(row.finalPaidLeave),
  finalUnpaidLeave: num(row.finalUnpaidLeave),
  isAdjusted: row.isAdjusted,
  appliedAdjustmentId: row.appliedAdjustmentId,
  paidLeaveFraction: num(row.paidLeaveFraction),
  lopLeaveFraction: num(row.lopLeaveFraction),
  workMode: row.workMode,
  firstLoginAt: row.firstLoginAt?.toISOString() ?? null,
  lastLogoutAt: row.lastLogoutAt?.toISOString() ?? null,
  hasActiveSession: row.hasActiveSession,
  workedMinutes: row.workedMinutes,
  breakMinutes: row.breakMinutes,
  scheduledMinutes: row.scheduledMinutes,
  exceededMinutes: row.exceededMinutes,
  scheduleStartTime: row.scheduleStartTime,
  scheduleEndTime: row.scheduleEndTime,
  isServiceDay: row.isServiceDay,
  isScheduledWorkingDay: row.isScheduledWorkingDay,
  isHoliday: row.isHoliday,
  isLateMark: row.isLateMark,
  loginLateMinutes: row.loginLateMinutes,
  lateMarkGraceMinutes: row.lateMarkGraceMinutes,
  logoutLateMinutes: row.logoutLateMinutes,
  logoutGraceMinutes: row.logoutGraceMinutes,
  allowedLateMarks: row.allowedLateMarks,
  lateMarkSequence: row.lateMarkSequence,
  isLateMarkPenalty: row.isLateMarkPenalty,
  lateMarkPenaltyMode: row.lateMarkPenaltyMode,
  calcVersion: row.calcVersion
});

export const diffDayRecord = (existing: StoredDayRow, next: ReportDayRecord) => {
  const before = projectDayRecord(existing);
  const after = projectDayRecord(next);
  const changed = JSON.stringify(before) !== JSON.stringify(after);
  const finalChanged =
    before.finalCode !== after.finalCode ||
    before.finalPayable !== after.finalPayable ||
    before.finalLop !== after.finalLop;

  return { changed, finalChanged };
};

export type SyncPlan = {
  toCreate: ReportDayRecord[];
  toUpdate: Array<{ id: string; record: ReportDayRecord; finalChanged: boolean; before: StoredDayRow }>;
  toDeleteIds: string[];
  unchanged: number;
};

/** Compares freshly built records with the stored rows of a period. */
export const planReportSync = (existing: StoredDayRow[], next: ReportDayRecord[]): SyncPlan => {
  const existingByKey = new Map(
    existing.map((row) => [`${row.employeeId}:${row.businessDateKey}`, row])
  );
  const plan: SyncPlan = { toCreate: [], toUpdate: [], toDeleteIds: [], unchanged: 0 };
  const seen = new Set<string>();

  for (const record of next) {
    const key = `${record.employeeId}:${record.businessDateKey}`;
    seen.add(key);
    const current = existingByKey.get(key);

    if (!current) {
      plan.toCreate.push(record);
      continue;
    }

    const { changed, finalChanged } = diffDayRecord(current, record);

    if (changed) {
      plan.toUpdate.push({ id: current.id, record, finalChanged, before: current });
    } else {
      plan.unchanged += 1;
    }
  }

  for (const row of existing) {
    if (!seen.has(`${row.employeeId}:${row.businessDateKey}`)) {
      plan.toDeleteIds.push(row.id);
    }
  }

  return plan;
};

/** Report cell rebuilt from a stored row, in the same shape the live report produces. */
export const buildCellFromStoredRow = (
  row: StoredDayRow,
  deps: ReportStoreDeps,
  flags: { hasHistory: boolean; fallbackTimezone: string; adjustmentType: string | null }
) => {
  const isServiceDay = row.isServiceDay;
  const timezone = row.timezone ?? flags.fallbackTimezone;
  const breakMinutes = row.breakMinutes;
  const exceededMinutes = row.exceededMinutes;

  return {
    dateKey: row.businessDateKey,
    code: row.finalCode,
    isScheduledWorkingDay: row.isScheduledWorkingDay,
    isHoliday: row.isHoliday,
    paidLeaveFraction: num(row.finalPaidLeave),
    lopLeaveFraction: num(row.finalUnpaidLeave),
    workMode: row.workMode,
    loginTimeLabel: isServiceDay ? deps.formatTime(row.firstLoginAt, timezone) : '--',
    logoutTimeLabel: isServiceDay
      ? row.hasActiveSession
        ? 'Active'
        : deps.formatTime(row.lastLogoutAt, timezone)
      : '--',
    totalWorkedLabel: isServiceDay ? deps.formatMinutes(row.workedMinutes) : '--',
    totalWorkedMinutes: row.workedMinutes,
    scheduledWorkMinutes: row.scheduledMinutes,
    exceededWorkMinutes: exceededMinutes,
    breakTimeLabel: isServiceDay ? deps.formatMinutes(breakMinutes) : '--',
    breakMinutes,
    scheduleStartTime: row.scheduleStartTime,
  scheduleEndTime: row.scheduleEndTime,
    loginLateMinutes: row.loginLateMinutes,
    lateMarkGraceMinutes: row.lateMarkGraceMinutes,
  logoutLateMinutes: row.logoutLateMinutes,
  logoutGraceMinutes: row.logoutGraceMinutes,
    allowedLateMarksPerMonth: row.allowedLateMarks,
    lateMarkSequenceNumber: row.lateMarkSequence,
    isLateLogin: row.isLateMark,
    isLateMarkPenalty: row.isLateMarkPenalty,
    lateMarkPenaltyMode: row.lateMarkPenaltyMode,
    isLongBreak: isServiceDay && breakMinutes > deps.breakWarningMinutes,
    isTotalWorkExceeded: isServiceDay && exceededMinutes > 0,
    isBeforeJoinDate: !isServiceDay,
    firstLoginAt: row.firstLoginAt?.toISOString() ?? null,
    lastLogoutAt: row.lastLogoutAt?.toISOString() ?? null,
    hasActiveSession: row.hasActiveSession,
    timezone: row.timezone,
    isAdjusted: row.isAdjusted,
    calculatedCode: row.isAdjusted ? row.calculatedCode : (null as string | null),
    hasHistory: flags.hasHistory,
    adjustmentType: flags.adjustmentType
  };
};

export type SavedEmployeeInfo = {
  employeeId: string;
  employeeCode: string | null;
  displayName: string;
  departmentName: string | null;
  joinDate: string | null;
  lastWorkingDay: string | null;
};

/** Employee row (cells, accounting and summary) rebuilt from stored day rows. */
export const buildReportRowFromStoredRows = (
  input: {
    employee: SavedEmployeeInfo;
    dayRowsByDateKey: Map<string, StoredDayRow>;
    dateKeys: string[];
    historyDateKeys: Set<string>;
    /** Active adjustment type by adjustment id, for the days that carry one. */
    adjustmentTypeById: Map<string, string>;
    fromDateKey: string;
    toDateKey: string;
    fallbackTimezone: string;
  },
  deps: ReportStoreDeps
) => {
  const { employee } = input;
  const cells = input.dateKeys.map((dateKey) => {
    const stored = input.dayRowsByDateKey.get(dateKey);

    if (!stored) {
      return createEmptyAttendanceReportCell(dateKey);
    }

    return buildCellFromStoredRow(stored, deps, {
      hasHistory: input.historyDateKeys.has(dateKey),
      fallbackTimezone: input.fallbackTimezone,
      adjustmentType: stored.appliedAdjustmentId
        ? (input.adjustmentTypeById.get(stored.appliedAdjustmentId) ?? null)
        : null
    });
  });

  const accounting = summarizeAttendanceAccounting(
    cells.map((cell) => {
      const stored = input.dayRowsByDateKey.get(cell.dateKey);

      return {
        dateKey: cell.dateKey,
        code: cell.code,
        isServiceDay: !cell.isBeforeJoinDate,
        isScheduledWorkingDay: cell.isScheduledWorkingDay,
        isHoliday: cell.isHoliday,
        attendancePayable: stored ? num(stored.finalAttendancePayable) : 0,
        paidLeave: cell.paidLeaveFraction,
        unpaidLeave: cell.lopLeaveFraction,
        isHalfDay: isHalfDayCode(cell.code),
        isLateMarkPenalty: cell.isLateMarkPenalty,
        lateMarkPenaltyMode: cell.lateMarkPenaltyMode
      };
    })
  );
  const exceededCells = cells.filter((cell) => !cell.isBeforeJoinDate && cell.isTotalWorkExceeded);
  const totalExceededMinutes = exceededCells.reduce((total, cell) => total + cell.exceededWorkMinutes, 0);
  const employmentWindowStart =
    employee.joinDate && employee.joinDate.slice(0, 10) > input.fromDateKey
      ? employee.joinDate.slice(0, 10)
      : input.fromDateKey;
  const employmentWindowEnd =
    employee.lastWorkingDay && employee.lastWorkingDay.slice(0, 10) < input.toDateKey
      ? employee.lastWorkingDay.slice(0, 10)
      : input.toDateKey;

  return {
    ...employee,
    cells,
    accounting,
    employmentWindowStart,
    employmentWindowEnd,
    fullPeriodScheduledWorkingDays: cells.filter((cell) => cell.isScheduledWorkingDay).length,
    summary: {
      workingDays: accounting.workingDays,
      wfhWorkdays: cells.filter((cell) => cell.code !== '' && cell.workMode === 'wfh').length,
      wfoWorkdays: cells.filter((cell) => cell.code !== '' && cell.workMode === 'wfo').length,
      presentAdjustedLeaves: accounting.payableDays,
      absent: accounting.absentDays,
      halfDay: accounting.halfDayCount,
      lop: accounting.lopDays,
      lateMarkCount: cells.reduce((max, cell) => Math.max(max, cell.lateMarkSequenceNumber ?? 0), 0),
      exceededWorkDayCount: exceededCells.length,
      totalExceededWorkMinutes: totalExceededMinutes,
      totalExceededWorkLabel: deps.formatMinutes(totalExceededMinutes)
    }
  };
};

/** Maps a day's change into a history entry. */
export const buildHistoryEntry = (input: {
  tenantId: string;
  periodId: string;
  periodStatus: 'open' | 'finalized';
  changeSource: string;
  changedByMembershipId: string | null;
  adjustmentId: string | null;
  note?: string | null;
  before: { finalCode: string; finalPayable: Numeric; finalLop: Numeric } | null;
  after: ReportDayRecord;
}) => ({
  tenantId: input.tenantId,
  periodId: input.periodId,
  employeeId: input.after.employeeId,
  businessDate: input.after.businessDate,
  businessDateKey: input.after.businessDateKey,
  changeSource: input.changeSource,
  changedByMembershipId: input.changedByMembershipId,
  periodStatusAtChange: input.periodStatus,
  adjustmentId: input.adjustmentId,
  oldCode: input.before?.finalCode ?? null,
  newCode: input.after.finalCode,
  oldPayable: input.before ? num(input.before.finalPayable) : null,
  newPayable: input.after.finalPayable,
  oldLop: input.before ? num(input.before.finalLop) : null,
  newLop: input.after.finalLop,
  note: input.note ?? null
});
