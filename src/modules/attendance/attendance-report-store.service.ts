import { Prisma } from '@prisma/client';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { buildBusinessDateKeysInRange } from '@/modules/work-schedule-resolution/business-date';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { markAttendanceReportChanged } from './attendance-report-flag';
import { attendanceUtils, getTenantMonthlyAttendanceReportData } from './attendance.service';
import {
  buildAbsenceSummary,
  clampPage,
  emptyReportPaging,
  getPageCount,
  normalizeReportQuery,
  paginateCalculatedRows,
  sliceForPage,
  type AttendanceReportPaging,
  type AttendanceReportQuery,
  type AttendanceReportQueryInput
} from './attendance-report-paging';
import {
  ADJUSTMENT_TYPES,
  buildHistoryEntry,
  buildReportDayRecord,
  buildReportRowFromStoredRows,
  getAvailableAdjustments,
  isAdjustmentType,
  isLateMarkShiftOnly,
  normalizePenaltyMode,
  overrideForAdjustmentType,
  planReportSync,
  storedRowToAdjustableFacts,
  type AdjustmentType,
  type ReportCellInput,
  type ReportDayOverride,
  type ReportDayRecord,
  type ReportStoreDeps,
  type StoredDayRow
} from './attendance-report-store.logic';

type LiveReportData = Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>;

export type AttendanceReportPageMeta = {
  source: 'saved' | 'live' | 'snapshot';
  month: string;
  hasSavedReport: boolean;
  periodStatus: 'open' | 'finalized' | null;
  lastSyncedAt: string | null;
  lastSyncedBy: string | null;
  canAdjust: boolean;
  fallbackReason: string | null;
  /** Data the report is built from changed after the last sync. */
  outOfDate: boolean;
  changedAt: string | null;
  paging: AttendanceReportPaging;
};

const TRANSACTION_OPTIONS = { maxWait: 15_000, timeout: 120_000 } as const;
const CREATE_CHUNK_SIZE = 300;
const DAY_ROW_LOAD_CHUNK = 500;

const getDeps = (): ReportStoreDeps => ({
  getAttendancePayable: attendanceUtils.getAttendanceReportAttendancePayableValue,
  formatTime: attendanceUtils.formatTimestampTimeOnlyInTimezone,
  formatMinutes: attendanceUtils.formatMinutesAsHours,
  breakWarningMinutes: attendanceUtils.ATTENDANCE_REPORT_BREAK_WARNING_MINUTES
});

const assertTenantAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const parseReportMonth = (value: string) => {
  const month = value.trim();

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ValidationError('Month must use YYYY-MM format');
  }

  return month;
};

const parseDateKey = (value: string) => {
  const key = value.trim();
  const parsed = new Date(`${key}T00:00:00.000Z`);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== key) {
    throw new ValidationError('Date must be a valid YYYY-MM-DD date');
  }

  return key;
};

const splitMonth = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return { periodYear: year, periodMonth: monthNumber };
};

const chunk = <T>(items: T[], size: number) => {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
};

type PrismaDayRow = Prisma.AttendanceReportDayGetPayload<Record<string, never>>;

const toStoredRow = (row: PrismaDayRow): StoredDayRow => ({
  ...row,
  lateMarkPenaltyMode: normalizePenaltyMode(row.lateMarkPenaltyMode)
});

const toUpdateData = (record: ReportDayRecord) => {
  const { tenantId, periodId, employeeId, businessDate, businessDateKey, ...data } = record;
  void tenantId;
  void periodId;
  void employeeId;
  void businessDate;
  void businessDateKey;
  return data;
};

/** Every saved field of a day that an update may change: [field name, database column, database type]. */
const DAY_UPDATE_COLUMNS = [
  ['timezone', 'timezone', 'text'],
  ['calculatedCode', 'calculated_code', 'text'],
  ['calculatedPayable', 'calculated_payable', 'numeric'],
  ['calculatedLop', 'calculated_lop', 'numeric'],
  ['calculatedAttendancePayable', 'calculated_attendance_payable', 'numeric'],
  ['finalCode', 'final_code', 'text'],
  ['finalPayable', 'final_payable', 'numeric'],
  ['finalLop', 'final_lop', 'numeric'],
  ['finalAttendancePayable', 'final_attendance_payable', 'numeric'],
  ['finalPaidLeave', 'final_paid_leave', 'numeric'],
  ['finalUnpaidLeave', 'final_unpaid_leave', 'numeric'],
  ['isAdjusted', 'is_adjusted', 'boolean'],
  ['appliedAdjustmentId', 'applied_adjustment_id', 'text'],
  ['paidLeaveFraction', 'paid_leave_fraction', 'numeric'],
  ['lopLeaveFraction', 'lop_leave_fraction', 'numeric'],
  ['workMode', 'work_mode', '"AttendanceWorkMode"'],
  ['firstLoginAt', 'first_login_at', 'timestamp'],
  ['lastLogoutAt', 'last_logout_at', 'timestamp'],
  ['hasActiveSession', 'has_active_session', 'boolean'],
  ['workedMinutes', 'worked_minutes', 'integer'],
  ['breakMinutes', 'break_minutes', 'integer'],
  ['scheduledMinutes', 'scheduled_minutes', 'integer'],
  ['exceededMinutes', 'exceeded_minutes', 'integer'],
  ['scheduleStartTime', 'schedule_start_time', 'text'],
  ['scheduleEndTime', 'schedule_end_time', 'text'],
  ['isServiceDay', 'is_service_day', 'boolean'],
  ['isScheduledWorkingDay', 'is_scheduled_working_day', 'boolean'],
  ['isHoliday', 'is_holiday', 'boolean'],
  ['isLateMark', 'is_late_mark', 'boolean'],
  ['loginLateMinutes', 'login_late_minutes', 'integer'],
  ['lateMarkGraceMinutes', 'late_mark_grace_minutes', 'integer'],
  ['logoutLateMinutes', 'logout_late_minutes', 'integer'],
  ['logoutGraceMinutes', 'logout_grace_minutes', 'integer'],
  ['allowedLateMarks', 'allowed_late_marks', 'integer'],
  ['lateMarkSequence', 'late_mark_sequence', 'integer'],
  ['isLateMarkPenalty', 'is_late_mark_penalty', 'boolean'],
  ['lateMarkPenaltyMode', 'late_mark_penalty_mode', 'text'],
  ['calcVersion', 'calc_version', 'integer']
] as const;

/**
 * Plain words for a day whose only change is that the late-mark penalty moved onto it or off it, which
 * happens when another day's late mark appears, disappears or is waived and the late marks are renumbered.
 */
const penaltyMoveNote = (before: { finalCode: string }, after: { finalCode: string }) =>
  isLateMarkShiftOnly(before, after)
    ? 'This employee\'s late marks were renumbered, so the penalty moved.'
    : null;

const UPDATE_BATCH_SIZE = 300;
const HISTORY_CREATE_CHUNK_SIZE = 500;
const DELETE_CHUNK_SIZE = 1000;

/**
 * Saves many changed days with one statement per batch instead of one statement per day. Each batch
 * sends the new values as one list and the database matches them to the saved rows by id. The names
 * and types in the statement come only from the fixed list above, never from the data.
 */
const batchUpdateDays = async (
  tx: Prisma.TransactionClient,
  items: Array<{ id: string; record: ReportDayRecord }>
) => {
  const updatedAt = new Date().toISOString();

  for (const group of chunk(items, UPDATE_BATCH_SIZE)) {
    const payload = group.map((item) => {
      const data = toUpdateData(item.record) as Record<string, unknown>;
      const values: Record<string, unknown> = { id: item.id, updatedAt };

      for (const [field] of DAY_UPDATE_COLUMNS) {
        const value = data[field];
        values[field] = value instanceof Date ? value.toISOString() : (value ?? null);
      }

      return values;
    });
    const assignments = Prisma.join(
      DAY_UPDATE_COLUMNS.map(
        ([field, column, type]) =>
          Prisma.sql`${Prisma.raw(`"${column}"`)} = (v->>${Prisma.raw(`'${field}'`)})::${Prisma.raw(type)}`
      )
    );

    await tx.$executeRaw(
      Prisma.sql`UPDATE "attendance_report_days" AS d SET ${assignments}, "updated_at" = (v->>'updatedAt')::timestamp FROM jsonb_array_elements(${JSON.stringify(payload)}::jsonb) AS v WHERE d."id" = v->>'id'`
    );
  }
};

const actorOf = (session: TenantScopedSession) => ({
  userId: session.userId,
  membershipId: session.membershipId,
  role: session.role
});

const assertPayrollOpen = async (tenantId: string, periodYear: number, periodMonth: number) => {
  const payrollPeriod = await prisma.payrollPeriod.findUnique({
    where: { tenantId_periodYear_periodMonth: { tenantId, periodYear, periodMonth } },
    select: { status: true }
  });

  if (payrollPeriod && payrollPeriod.status !== 'open') {
    throw new ConflictError(
      'Attendance for this month is already approved for payroll. Revert it in payroll before changing the report.'
    );
  }
};

const lockKeyFor = (tenantId: string, month: string) => `attendance-report:${tenantId}:${month}`;

type ReportRowWithCells = { employeeId: string; cells: ReportCellInput[] };
type ActiveAdjustmentRow = {
  id: string;
  employeeId: string;
  businessDateKey: string;
  adjustmentType: string;
};

const activeAdjustmentSelect = {
  id: true,
  employeeId: true,
  businessDateKey: true,
  adjustmentType: true
} as const;

/** Instructions for the calculator, built from the active (not revoked) adjustments. */
const buildOverrides = (adjustments: ActiveAdjustmentRow[]) => {
  const overrides = new Map<string, ReportDayOverride>();
  const adjustmentIdByDay = new Map<string, string>();

  for (const adjustment of adjustments) {
    if (!isAdjustmentType(adjustment.adjustmentType)) {
      continue;
    }

    const key = `${adjustment.employeeId}:${adjustment.businessDateKey}`;
    overrides.set(key, overrideForAdjustmentType(adjustment.adjustmentType));
    adjustmentIdByDay.set(key, adjustment.id);
  }

  return { overrides, adjustmentIdByDay };
};

/** Stored records for the calculated rows, with each adjusted employee's final cells alongside. */
const buildRecords = (
  input: {
    tenantId: string;
    periodId: string;
    rows: ReportRowWithCells[];
    adjustedRows: ReportRowWithCells[];
    adjustmentIdByDay: Map<string, string>;
  },
  deps: ReportStoreDeps
) => {
  const adjustedCellsByEmployee = new Map<string, Map<string, ReportCellInput>>(
    input.adjustedRows.map((row) => [
      row.employeeId,
      new Map<string, ReportCellInput>(row.cells.map((cell) => [cell.dateKey, cell]))
    ])
  );

  return input.rows.flatMap((row) =>
    row.cells.map((cell) =>
      buildReportDayRecord(
        {
          tenantId: input.tenantId,
          periodId: input.periodId,
          employeeId: row.employeeId,
          cell,
          finalCell: adjustedCellsByEmployee.get(row.employeeId)?.get(cell.dateKey) ?? null,
          adjustmentId: input.adjustmentIdByDay.get(`${row.employeeId}:${cell.dateKey}`) ?? null
        },
        deps
      )
    )
  );
};

/** Attendance-based results (unlike weekly off, holiday or leave) are not final while the day is in progress. */
const isInProgressAttendanceCode = (code: string) =>
  code === 'P' || code === 'P / LM' || code === 'HD' || code.startsWith('HD/');

/** A day saved without its attendance result: no login, logout, hours or late mark. */
const blankInProgressCell = (cell: ReportCellInput): ReportCellInput => ({
  ...cell,
  code: '',
  workMode: null,
  firstLoginAt: null,
  lastLogoutAt: null,
  hasActiveSession: false,
  totalWorkedMinutes: 0,
  breakMinutes: 0,
  exceededWorkMinutes: 0,
  loginLateMinutes: null,
  lateMarkSequenceNumber: null,
  isLateLogin: false,
  isLateMarkPenalty: false,
  paidLeaveFraction: 0,
  lopLeaveFraction: 0
});

/**
 * By default today's attendance result is not saved, because people are still working. A day that
 * is already saved keeps its stored result (its key is added to `keptKeys` so the caller leaves it
 * out of the update); a day that is not saved yet is saved blank.
 */
const holdBackToday = <Row extends ReportRowWithCells>(
  rows: Row[],
  todayKey: string,
  savedKeys: Set<string>,
  keptKeys: Set<string>,
  /** A day HR is adjusting or revoking right now: it is always recalculated, never held back. */
  exemptKey: string | null = null
): Row[] =>
  rows.map((row) => ({
    ...row,
    cells: row.cells.map((cell) => {
      if (cell.dateKey !== todayKey || !isInProgressAttendanceCode(cell.code)) {
        return cell;
      }

      const key = `${row.employeeId}:${cell.dateKey}`;

      if (key === exemptKey) {
        return cell;
      }

      if (savedKeys.has(key)) {
        keptKeys.add(key);
        return cell;
      }

      return blankInProgressCell(cell);
    })
  }));

const getTenantTodayKey = async (tenantId: string) => {
  const settings = await prisma.tenantSettings.findUnique({
    where: { tenantId },
    select: { defaultTimezone: true }
  });

  return attendanceUtils.getBusinessDateKey(new Date(), settings?.defaultTimezone ?? 'Asia/Calcutta');
};

/**
 * The saved attendance results payroll builds its totals from. The month must be over, so no day is
 * still in progress. When `refresh` is set the saved report is brought up to date first; otherwise
 * it is read as it is (the month is already approved and the report is not changed any more).
 */
export const getSavedAttendanceReportRowsForPayroll = async (
  session: TenantScopedSession,
  input: {
    month: string;
    refresh: boolean;
    /** Lock the report (after bringing it up to date) so no change can reach it any more. */
    lock?: boolean;
  }
) => {
  assertTenantAdmin(session);
  const month = parseReportMonth(input.month);
  const lastDateKey = attendanceUtils.getLastDateKeyOfAttendanceReportMonth(month);
  const todayKey = await getTenantTodayKey(session.tenantId);

  if (todayKey <= lastDateKey) {
    throw new ConflictError(
      `Attendance for ${attendanceUtils.formatAttendanceReportMonthLabel(month)} is not complete yet. Approve it for payroll after the month has ended.`
    );
  }

  const { periodYear, periodMonth } = splitMonth(month);
  const reportPeriod = await prisma.attendanceReportPeriod.findUnique({
    where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } },
    select: { status: true, changedSinceSyncAt: true }
  });

  if (reportPeriod?.status === 'finalized') {
    // A locked report is read as it stands. Changes made after it was locked never reach it, so
    // payroll must not carry on with stale attendance: the checkpoint has to be restored first.
    if (reportPeriod.changedSinceSyncAt) {
      throw new ConflictError(
        'Attendance changed after it was frozen for payroll. Restore the payroll checkpoint to include the changes.'
      );
    }
  } else if (input.refresh) {
    // An open report is always brought up to date first, so pending changes are never missed.
    const attempts = input.lock ? 3 : 1;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      // Payroll always works from a full recalculation, so nobody (for example a new joiner) is missed.
      await syncAttendanceReportForMonth(session, { month, full: true });

      if (!input.lock) {
        break;
      }

      // Locked straight after the sync and before it is read, so what payroll reads is final.
      await lockAttendanceReportForPayroll({
        tenantId: session.tenantId,
        periodYear,
        periodMonth,
        membershipId: session.membershipId
      });

      // A change that arrived while syncing marked the month as changed. If so, unlock and sync again.
      const checked = await prisma.attendanceReportPeriod.findUnique({
        where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } },
        select: { changedSinceSyncAt: true }
      });

      if (!checked?.changedSinceSyncAt) {
        break;
      }

      await reopenAttendanceReportPeriod(prisma, {
        tenantId: session.tenantId,
        periodYear,
        periodMonth,
        membershipId: session.membershipId
      });

      if (attempt === attempts) {
        throw new ConflictError('Attendance kept changing while it was being frozen. Try again in a moment.');
      }
    }
  }

  const saved = await getSavedAttendanceReportData(session, { month, all: true });

  if (!saved.meta.hasSavedReport) {
    throw new ConflictError('The attendance report for this month has not been saved yet.');
  }

  return saved.data.rows;
};

type ReportPeriodClient = Pick<Prisma.TransactionClient, 'attendanceReportPeriod' | '$executeRaw'>;

/**
 * True when the database is missing the saved-report tables or columns, for example because the
 * migration has not run yet. Any other failure is a real problem and must not be hidden.
 */
const isSavedReportMissingError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'P2021' || error.code === 'P2022');

/**
 * Locks the month's saved report when payroll freezes its attendance. It takes the same month lock
 * as adjustments, sync and refresh, so it waits for a write that is already running and anything
 * that starts afterwards sees the report as locked.
 */
export const lockAttendanceReportForPayroll = async (input: {
  tenantId: string;
  periodYear: number;
  periodMonth: number;
  membershipId: string | null;
}) => {
  const month = `${String(input.periodYear).padStart(4, '0')}-${String(input.periodMonth).padStart(2, '0')}`;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(input.tenantId, month)}))`;
    await tx.attendanceReportPeriod.updateMany({
      where: {
        tenantId: input.tenantId,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        status: 'open'
      },
      data: { status: 'finalized', finalizedAt: new Date(), finalizedByMembershipId: input.membershipId }
    });
  }, TRANSACTION_OPTIONS);
};

/**
 * Unlocks the month's saved report. The month is marked as changed, so the next visit brings it up
 * to date with anything that happened while it was locked (nothing is updated during a lock).
 */
export const reopenAttendanceReportPeriod = async (
  client: ReportPeriodClient,
  input: { tenantId: string; periodYear: number; periodMonth: number; membershipId: string | null }
) => {
  const now = new Date();
  const month = `${String(input.periodYear).padStart(4, '0')}-${String(input.periodMonth).padStart(2, '0')}`;
  const reopen = async (db: ReportPeriodClient) => {
    // The same month lock as every other report write, so a write that is running finishes first.
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(input.tenantId, month)}))`;
    await db.attendanceReportPeriod.updateMany({
      where: {
        tenantId: input.tenantId,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        status: 'finalized'
      },
      data: {
        status: 'open',
        reopenedAt: now,
        reopenedByMembershipId: input.membershipId,
        changedSinceSyncAt: now,
        // Not sure who changed while it was locked, so the next sync recalculates everyone.
        changedAllEmployees: true
      }
    });
  };

  // The lock only lasts for a transaction: inside one it is held until the caller finishes; given the
  // plain database client, the reopen runs in a short transaction of its own.
  if ('$transaction' in client && typeof client.$transaction === 'function') {
    await (client as typeof prisma).$transaction((tx) => reopen(tx), TRANSACTION_OPTIONS);
    return;
  }

  await reopen(client);
};

/**
 * Calculates the month with the live report code and saves one row per employee per day.
 * Active adjustments are passed to the calculator, so late-mark numbering and penalties are
 * recalculated around them; any change to a saved day is recorded in history.
 */
type ReportSyncInput = {
  month: string;
  /** Also save today, which is still in progress. By default the sync stops at yesterday. */
  includeToday?: boolean;
  /**
   * Recalculate every employee. By default, when the month was synced before and only some
   * employees changed since, only those employees are recalculated.
   */
  full?: boolean;
};

/** Who is running a sync: a signed-in tenant admin, or the scheduled job (no person, no membership). */
type ReportSyncActor = {
  tenantId: string;
  membershipId: string | null;
  audit: { userId: string; membershipId: string | null; role: string };
  /**
   * A successful manual sync records its result on the month, so the sync status screen never keeps showing an
   * older failure. The scheduled job records its own result (including skipped and failed) after the sync.
   */
  source: 'manual' | 'scheduled';
};

export const syncAttendanceReportForMonth = (session: TenantScopedSession, input: ReportSyncInput) => {
  assertTenantAdmin(session);

  return runAttendanceReportSync(
    { tenantId: session.tenantId, membershipId: session.membershipId, audit: actorOf(session), source: 'manual' },
    input
  );
};

/** The scheduled sync. It is recorded as "system": saved days and history have no person behind them. */
export const syncAttendanceReportForMonthAsSystem = (tenantId: string, input: ReportSyncInput) =>
  runAttendanceReportSync(
    { tenantId, membershipId: null, audit: { userId: 'system', membershipId: null, role: 'system' }, source: 'scheduled' },
    input
  );

const runAttendanceReportSync = async (session: ReportSyncActor, input: ReportSyncInput) => {
  const month = parseReportMonth(input.month);
  const { periodYear, periodMonth } = splitMonth(month);

  await assertPayrollOpen(session.tenantId, periodYear, periodMonth);

  const period = await prisma.attendanceReportPeriod.upsert({
    where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } },
    create: { tenantId: session.tenantId, periodYear, periodMonth },
    update: {}
  });

  if (period.status === 'finalized') {
    throw new ConflictError('This attendance report is finalized. Reopen it before syncing.');
  }

  const fromDateKey = `${month}-01`;
  const toDateKey = attendanceUtils.getLastDateKeyOfAttendanceReportMonth(month);
  const deps = getDeps();
  const includeToday = input.includeToday === true;

  /**
   * The slow part, done WITHOUT the month lock so other writers are never kept waiting for it. It
   * remembers the report's version; the write below only goes ahead if that version is unchanged.
   */
  const prepareSync = async () => {
    // Taken before anything is read: a change recorded before this moment is in the list read below,
    // and anything recorded after it is not part of this sync, so it keeps the report flagged.
    const syncStartedAt = new Date();
    const currentPeriod = await prisma.attendanceReportPeriod.findUniqueOrThrow({ where: { id: period.id } });

    if (currentPeriod.status === 'finalized') {
      throw new ConflictError('This attendance report is finalized. Reopen it before syncing.');
    }

    // Only the employees who changed are recalculated, when that is known and safe: the month was synced
    // before, today is not being added, and nothing that affects everyone (a holiday, a work schedule)
    // changed. Otherwise everyone is recalculated.
    const changedEmployeeIds = Array.from(new Set(currentPeriod.changedEmployeeIds));
    const onlyEmployeeIds =
      input.full !== true &&
      !includeToday &&
      currentPeriod.lastSyncedAt !== null &&
      currentPeriod.changedSinceSyncAt !== null &&
      !currentPeriod.changedAllEmployees &&
      changedEmployeeIds.length > 0
        ? changedEmployeeIds
        : null;
    const adjustmentRows = await prisma.attendanceReportAdjustment.findMany({
      where: {
        tenantId: session.tenantId,
        revokedAt: null,
        businessDateKey: { gte: fromDateKey, lte: toDateKey }
      },
      select: activeAdjustmentSelect
    });
    const { overrides, adjustmentIdByDay } = buildOverrides(adjustmentRows);
    const report = await getTenantMonthlyAttendanceReportData(session, {
      month,
      live: true,
      dayOverrides: overrides,
      ...(onlyEmployeeIds ? { employeeIds: onlyEmployeeIds } : {})
    });

    const rows = report.rows as unknown as ReportRowWithCells[];
    const adjustedRows = report.adjustedRows as unknown as ReportRowWithCells[];
    // The saved days are read and compared here, outside the lock. If anyone saves a change to the
    // report meanwhile, its version moves and the write below is skipped, so nothing stale is saved.
    // Employees left out of a partial sync keep their saved days untouched (none are deleted or changed).
    const existingRows = (
      await prisma.attendanceReportDay.findMany({
        where: {
          periodId: period.id,
          ...(onlyEmployeeIds ? { employeeId: { in: onlyEmployeeIds } } : {})
        }
      })
    ).map(toStoredRow);
    // Today is left out by default: a day already saved keeps its result, a new one is saved blank.
    const todayKey = await getTenantTodayKey(session.tenantId);
    const keptKeys = new Set<string>();
    const savedKeys = new Set(existingRows.map((row) => `${row.employeeId}:${row.businessDateKey}`));
    const records = buildRecords(
      {
        tenantId: session.tenantId,
        periodId: period.id,
        rows: includeToday ? rows : holdBackToday(rows, todayKey, savedKeys, keptKeys),
        adjustedRows: includeToday ? adjustedRows : holdBackToday(adjustedRows, todayKey, savedKeys, keptKeys),
        adjustmentIdByDay
      },
      deps
    ).filter((record) => !keptKeys.has(`${record.employeeId}:${record.businessDateKey}`));
    const plan = planReportSync(
      existingRows.filter((row) => !keptKeys.has(`${row.employeeId}:${row.businessDateKey}`)),
      records
    );
    // A day that had no result yet (blank) is getting its first real result, which is not a change.
    // A penalty that moved to or from another late day is recorded, with a note saying so.
    const historyEntries = plan.toUpdate
      .filter((item) => item.finalChanged && item.before.finalCode !== '')
      .map((item) =>
        buildHistoryEntry({
          tenantId: session.tenantId,
          periodId: period.id,
          periodStatus: currentPeriod.status,
          changeSource: 'sync',
          changedByMembershipId: session.membershipId,
          adjustmentId: item.record.appliedAdjustmentId,
          note: penaltyMoveNote(item.before, item.record),
          before: item.before,
          after: item.record
        })
      );

    return {
      version: currentPeriod.version,
      syncStartedAt,
      onlyEmployeeIds,
      employeeCount: rows.length,
      dayCount: records.length,
      keptCount: keptKeys.size,
      plan,
      historyEntries
    };
  };

  type PreparedSync = Awaited<ReturnType<typeof prepareSync>>;

  /** The quick part, under the month lock. Returns null when the report changed since it was prepared. */
  const writeSync = (prepared: PreparedSync) => prisma.$transaction(async (tx) => {
    const { syncStartedAt, onlyEmployeeIds, plan, historyEntries } = prepared;
    const lockWaitStartedAt = Date.now();

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(session.tenantId, month)}))`;

    const lockAcquiredAt = Date.now();
    const currentPeriod = await tx.attendanceReportPeriod.findUniqueOrThrow({ where: { id: period.id } });

    if (currentPeriod.status === 'finalized') {
      throw new ConflictError('This attendance report is finalized. Reopen it before syncing.');
    }

    // An adjustment, revoke or employee refresh saved while the calculation ran makes it out of date.
    if (currentPeriod.version !== prepared.version) {
      return null;
    }

    for (const batch of chunk(plan.toCreate, CREATE_CHUNK_SIZE)) {
      await tx.attendanceReportDay.createMany({ data: batch });
    }

    await batchUpdateDays(tx, plan.toUpdate);

    // In chunks, because one statement can only carry a limited number of values.
    for (const ids of chunk(plan.toDeleteIds, DELETE_CHUNK_SIZE)) {
      await tx.attendanceReportDay.deleteMany({ where: { id: { in: ids } } });
    }

    // In chunks: one statement can only carry about 32,000 values, which a large sync would exceed.
    for (const batch of chunk(historyEntries, HISTORY_CREATE_CHUNK_SIZE)) {
      await tx.attendanceReportDayHistory.createMany({ data: batch });
    }

    const syncedAt = new Date();
    await tx.attendanceReportPeriod.update({
      where: { id: period.id },
      data: {
        lastSyncedAt: syncedAt,
        lastSyncedByMembershipId: session.membershipId,
        version: { increment: 1 },
        ...(session.source === 'manual'
          ? {
            syncResultAt: syncedAt,
            syncResultStatus: 'synced',
            syncResultMessage: 'Synced manually by an admin',
            syncResultSource: 'manual'
          }
          : {})
      }
    });

    // Clear the "changed" flag only if nothing changed after this sync began.
    try {
      await tx.attendanceReportPeriod.updateMany({
        where: {
          id: period.id,
          OR: [{ changedSinceSyncAt: null }, { changedSinceSyncAt: { lte: syncStartedAt } }]
        },
        data: { changedSinceSyncAt: null, changedAllEmployees: false, changedEmployeeIds: [] }
      });
    } catch (error) {
      logger.warn({
        service: 'attendance-report',
        event: 'flag-clear-failed',
        tenantId: session.tenantId,
        message: error instanceof Error ? error.message : String(error)
      });
    }

    const counts = {
      employees: prepared.employeeCount,
      partial: onlyEmployeeIds !== null,
      includeToday,
      days: prepared.dayCount,
      created: plan.toCreate.length,
      updated: plan.toUpdate.length,
      unchanged: plan.unchanged + prepared.keptCount,
      removed: plan.toDeleteIds.length,
      historyEntries: historyEntries.length
    };

    await writeAuditEvent(tx, {
      tenantId: session.tenantId,
      module: 'attendance',
      action: 'report_sync',
      entityType: 'attendance_report_period',
      entityId: period.id,
      summary: `Attendance report synced for ${month}`,
      actor: session.audit,
      metadata: { month, ...counts }
    });

    logger.info({
      service: 'attendance-report',
      event: 'sync-lock-held',
      tenantId: session.tenantId,
      month,
      waitedMs: lockAcquiredAt - lockWaitStartedAt,
      heldMs: Date.now() - lockAcquiredAt
    });

    return { ...counts, lastSyncedAt: syncedAt.toISOString() };
  }, TRANSACTION_OPTIONS);

  // If something was saved while the calculation ran, calculate again once; if that also loses the race,
  // ask the admin to retry rather than saving an out-of-date result.
  let outcome: NonNullable<Awaited<ReturnType<typeof writeSync>>> | null = null;

  for (let attempt = 1; attempt <= 2 && !outcome; attempt += 1) {
    outcome = await writeSync(await prepareSync());
  }

  if (!outcome) {
    throw new ConflictError('The attendance report was changed while it was being synced. Try again in a moment.');
  }

  logger.info({ service: 'attendance-report', event: 'sync', tenantId: session.tenantId, month, ...outcome });

  return { month, periodId: period.id, ...outcome };
};

const displayNameOf = (membership: { user: { displayName: string | null; email: string } } | null | undefined) =>
  membership ? (membership.user.displayName ?? membership.user.email) : null;

const resolveRequestedMonth = async (tenantId: string, month: string | undefined) => {
  if (month?.trim()) {
    return parseReportMonth(month);
  }

  const settings = await prisma.tenantSettings.findUnique({
    where: { tenantId },
    select: { defaultTimezone: true }
  });

  return attendanceUtils.getBusinessDateKey(new Date(), settings?.defaultTimezone ?? 'Asia/Calcutta').slice(0, 7);
};

const round2 = (value: number) => Number(value.toFixed(2));

type PayrollFreeze = Awaited<ReturnType<typeof attendanceUtils.getPayrollFrozenAttendanceForMonth>>;

const buildEmployeeFilter = (
  tenantId: string,
  periodId: string,
  query: Pick<AttendanceReportQuery, 'q' | 'department'>
): Prisma.EmployeeWhereInput => ({
  tenantId,
  attendanceReportDays: { some: { periodId } },
  ...(query.q
    ? {
        OR: [
          { displayName: { contains: query.q, mode: 'insensitive' } },
          { employeeCode: { contains: query.q, mode: 'insensitive' } },
          { department: { name: { contains: query.q, mode: 'insensitive' } } }
        ]
      }
    : {}),
  ...(query.department ? { department: { name: query.department } } : {})
});

const loadDayRows = async (periodId: string, employeeIds: string[]) => {
  const rows: StoredDayRow[] = [];

  for (const ids of chunk(employeeIds, DAY_ROW_LOAD_CHUNK)) {
    const batch = await prisma.attendanceReportDay.findMany({
      where: { periodId, employeeId: { in: ids } }
    });
    rows.push(...batch.map(toStoredRow));
  }

  return rows;
};

/**
 * Report data rebuilt from saved rows, in the same shape the live report returns. The database
 * does the filtering, counting and totals, and only the requested page of employees (with their
 * days) is loaded. `all` returns every matching employee, for exports.
 */
export const getSavedAttendanceReportData = async (
  session: Pick<TenantScopedSession, 'tenantId'>,
  input: { month: string; query?: AttendanceReportQuery; all?: boolean }
): Promise<{ data: LiveReportData; meta: AttendanceReportPageMeta }> => {
  const month = parseReportMonth(input.month);
  const query = input.query ?? normalizeReportQuery({});
  const all = input.all ?? false;
  const { periodYear, periodMonth } = splitMonth(month);
  const fromDateKey = `${month}-01`;
  const toDateKey = attendanceUtils.getLastDateKeyOfAttendanceReportMonth(month);
  const dateKeys = buildBusinessDateKeysInRange(
    new Date(`${fromDateKey}T00:00:00.000Z`),
    new Date(`${toDateKey}T00:00:00.000Z`)
  );
  const monthLabel = attendanceUtils.formatAttendanceReportMonthLabel(month);

  const [period, tenantSettings] = await Promise.all([
    prisma.attendanceReportPeriod.findUnique({
      where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } },
      include: { syncedBy: { select: { user: { select: { displayName: true, email: true } } } } }
    }),
    prisma.tenantSettings.findUnique({
      where: { tenantId: session.tenantId },
      select: { defaultTimezone: true }
    })
  ]);
  const fallbackTimezone = tenantSettings?.defaultTimezone ?? 'Asia/Calcutta';
  // Payroll's attendance summaries are loaded only for the employees shown, not the whole month.
  let frozen: { payrollFreeze: PayrollFreeze; total: number } = { payrollFreeze: null, total: 0 };
  const loadFrozen = async (employeeIds?: string[], orderedIds?: string[]) => {
    const payrollFreeze = await attendanceUtils.getPayrollFrozenAttendanceForMonth({
      tenantId: session.tenantId,
      monthKey: month,
      monthLabel,
      employeeIds
    });

    if (!payrollFreeze) {
      return { payrollFreeze, total: 0 };
    }

    const position = new Map((orderedIds ?? []).map((id, index) => [id, index]));
    const rows = orderedIds
      ? [...payrollFreeze.rows].sort(
          (left, right) => (position.get(left.employeeId) ?? 0) - (position.get(right.employeeId) ?? 0)
        )
      : payrollFreeze.rows;

    return { payrollFreeze: { ...payrollFreeze, rows }, total: rows.length };
  };
  const envelope = (
    rows: unknown[],
    paging: AttendanceReportPaging,
    hasSavedReport: boolean
  ): { data: LiveReportData; meta: AttendanceReportPageMeta } => ({
    data: {
      filters: { month, monthLabel, fromDateKey, toDateKey },
      days: dateKeys.map((dateKey) => ({
        dateKey,
        dayNumber: Number(dateKey.slice(8, 10)),
        weekday: attendanceUtils.formatAttendanceReportWeekday(dateKey)
      })),
      rows,
      dailyDetailsAvailable: true,
      legend: attendanceUtils.attendanceReportLegend,
      warningRules: attendanceUtils.attendanceReportWarningRules,
      payrollFreeze: frozen.payrollFreeze
    } as unknown as LiveReportData,
    meta: {
      source: 'saved',
      month,
      hasSavedReport,
      periodStatus: period?.status ?? null,
      lastSyncedAt: period?.lastSyncedAt?.toISOString() ?? null,
      lastSyncedBy: displayNameOf(period?.syncedBy),
      canAdjust: Boolean(period && period.status === 'open' && hasSavedReport),
      fallbackReason: null,
      outOfDate: Boolean(period?.changedSinceSyncAt) && hasSavedReport,
      changedAt: period?.changedSinceSyncAt?.toISOString() ?? null,
      paging: { ...paging, frozenTotal: frozen.total }
    }
  });

  if (!period) {
    frozen = await loadFrozen();

    return envelope([], emptyReportPaging(query), false);
  }

  const isFiltered = Boolean(query.q || query.department);
  const filteredEmployees = (
    await prisma.employee.findMany({
      where: buildEmployeeFilter(session.tenantId, period.id, query),
      select: { id: true, displayName: true }
    })
  ).sort((left, right) => left.displayName.localeCompare(right.displayName));
  const totalEmployees = filteredEmployees.length;
  const page = all ? 1 : clampPage(query.page, totalEmployees, query.pageSize);
  const pageEmployees = all ? filteredEmployees : sliceForPage(filteredEmployees, page, query.pageSize);
  const pageIds = pageEmployees.map((employee) => employee.id);
  const pageFrozen = await loadFrozen(pageIds, pageIds);

  frozen = { ...pageFrozen, total: pageFrozen.payrollFreeze ? totalEmployees : 0 };
  const dayWhere: Prisma.AttendanceReportDayWhereInput = {
    periodId: period.id,
    ...(isFiltered ? { employeeId: { in: filteredEmployees.map((employee) => employee.id) } } : {})
  };

  const [details, dayRows, historyKeys, sums, workingDays, absentRows, adjustedDayCount, departmentRows, activeAdjustments] =
    await Promise.all([
      pageIds.length
        ? prisma.employee.findMany({
            where: { tenantId: session.tenantId, id: { in: pageIds } },
            select: {
              id: true,
              employeeCode: true,
              displayName: true,
              joinDate: true,
              department: { select: { name: true } },
              exitDetails: { select: { lastWorkingDay: true } }
            }
          })
        : Promise.resolve([]),
      loadDayRows(period.id, pageIds),
      pageIds.length
        ? prisma.attendanceReportDayHistory.findMany({
            where: { periodId: period.id, employeeId: { in: pageIds } },
            select: { employeeId: true, businessDateKey: true },
            distinct: ['employeeId', 'businessDateKey']
          })
        : Promise.resolve([]),
      prisma.attendanceReportDay.aggregate({ where: dayWhere, _sum: { finalPayable: true, finalLop: true } }),
      prisma.attendanceReportDay.count({
        where: { ...dayWhere, isServiceDay: true, isScheduledWorkingDay: true, isHoliday: false }
      }),
      // Totals per employee worked out by the database, so only one row per absent employee comes back.
      // Only days where loss of pay exceeds unpaid leave count, so nothing is subtracted below zero.
      prisma.attendanceReportDay.groupBy({
        by: ['employeeId'],
        where: {
          periodId: period.id,
          isServiceDay: true,
          isScheduledWorkingDay: true,
          isHoliday: false,
          OR: [{ finalCode: 'A' }, { finalCode: { endsWith: '/A' } }],
          finalLop: { gt: prisma.attendanceReportDay.fields.finalUnpaidLeave }
        },
        _sum: { finalLop: true, finalUnpaidLeave: true }
      }),
      prisma.attendanceReportDay.count({ where: { periodId: period.id, isAdjusted: true } }),
      prisma.employee.findMany({
        where: {
          tenantId: session.tenantId,
          attendanceReportDays: { some: { periodId: period.id } },
          departmentId: { not: null }
        },
        select: { department: { select: { name: true } } },
        distinct: ['departmentId']
      }),
      pageIds.length
        ? prisma.attendanceReportAdjustment.findMany({
            where: {
              tenantId: session.tenantId,
              employeeId: { in: pageIds },
              revokedAt: null,
              businessDateKey: { gte: fromDateKey, lte: toDateKey }
            },
            select: { id: true, adjustmentType: true }
          })
        : Promise.resolve([])
    ]);

  // Absent days per employee, ignoring filters (the approve-for-payroll warning covers everyone).
  const absentByEmployee = new Map<string, number>();

  for (const row of absentRows) {
    absentByEmployee.set(
      row.employeeId,
      Math.max(0, Number(row._sum.finalLop ?? 0) - Number(row._sum.finalUnpaidLeave ?? 0))
    );
  }

  const absentIds = Array.from(absentByEmployee.entries())
    .filter(([, days]) => days > 0)
    .map(([employeeId]) => employeeId);
  const absentNames = absentIds.length
    ? await prisma.employee.findMany({
        where: { tenantId: session.tenantId, id: { in: absentIds } },
        select: { id: true, displayName: true }
      })
    : [];
  const paging: AttendanceReportPaging = {
    page,
    pageSize: query.pageSize,
    totalPages: getPageCount(totalEmployees, query.pageSize),
    totalEmployees,
    frozenTotal: 0,
    q: query.q,
    department: query.department,
    departments: Array.from(
      new Set(
        departmentRows
          .map((entry) => entry.department?.name?.trim())
          .filter((name): name is string => Boolean(name))
      )
    ).sort((left, right) => left.localeCompare(right)),
    totals: {
      employees: totalEmployees,
      workingDays,
      presentAdjustedLeaves: round2(Number(sums._sum.finalPayable ?? 0)),
      lop: round2(Number(sums._sum.finalLop ?? 0))
    },
    absence: buildAbsenceSummary(
      absentNames.map((employee) => ({
        employeeId: employee.id,
        displayName: employee.displayName,
        days: absentByEmployee.get(employee.id) ?? 0
      }))
    ),
    adjustedDayCount
  };

  const dayRowsByEmployee = new Map<string, Map<string, StoredDayRow>>();

  for (const row of dayRows) {
    const byDate = dayRowsByEmployee.get(row.employeeId) ?? new Map<string, StoredDayRow>();
    byDate.set(row.businessDateKey, row);
    dayRowsByEmployee.set(row.employeeId, byDate);
  }

  const historyByEmployee = new Map<string, Set<string>>();

  for (const entry of historyKeys) {
    const keys = historyByEmployee.get(entry.employeeId) ?? new Set<string>();
    keys.add(entry.businessDateKey);
    historyByEmployee.set(entry.employeeId, keys);
  }

  const adjustmentTypeById = new Map(
    activeAdjustments.map((adjustment) => [adjustment.id, adjustment.adjustmentType])
  );
  const detailsById = new Map(details.map((employee) => [employee.id, employee]));
  const deps = getDeps();
  const rows = pageEmployees.flatMap((pageEmployee) => {
    const employee = detailsById.get(pageEmployee.id);

    if (!employee) {
      return [];
    }

    return [
      buildReportRowFromStoredRows(
        {
          employee: {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            displayName: employee.displayName,
            departmentName: employee.department?.name ?? null,
            joinDate: employee.joinDate?.toISOString() ?? null,
            lastWorkingDay: employee.exitDetails?.lastWorkingDay?.toISOString() ?? null
          },
          dayRowsByDateKey: dayRowsByEmployee.get(employee.id) ?? new Map(),
          dateKeys,
          historyDateKeys: historyByEmployee.get(employee.id) ?? new Set(),
          adjustmentTypeById,
          fromDateKey,
          toDateKey,
          fallbackTimezone
        },
        deps
      )
    ];
  });

  return envelope(rows, paging, totalEmployees > 0 || (await hasAnySavedRows(period.id)));
};

const hasAnySavedRows = async (periodId: string) =>
  (await prisma.attendanceReportDay.count({ where: { periodId }, take: 1 })) > 0;

type LoadReportInput = {
  month?: string;
  live?: boolean;
  query: AttendanceReportQuery;
  /** Return every matching employee instead of one page (exports). */
  all?: boolean;
};

type CalculatedRow = Parameters<typeof paginateCalculatedRows>[0]['rows'][number];

/**
 * Months approved for payroll before the saved report existed keep a copy of the daily grid inside
 * payroll. Newer months do not: their daily results live only in the saved report.
 */
const getPayrollMonthState = async (tenantId: string, periodYear: number, periodMonth: number) => {
  const payrollPeriod = await prisma.payrollPeriod.findUnique({
    where: { tenantId_periodYear_periodMonth: { tenantId, periodYear, periodMonth } },
    select: { id: true, status: true, hasStoredAttendanceGrid: true }
  });

  if (!payrollPeriod || payrollPeriod.status === 'open') {
    return { isFrozen: false, hasStoredGrid: false };
  }

  if (payrollPeriod.hasStoredAttendanceGrid) {
    return { isFrozen: true, hasStoredGrid: true };
  }

  // Databases built without migration files (schema push) never ran the data step that fills the flag
  // for older months. Look once for a stored grid; if there is one, record it so it is not searched again.
  const legacyGrid = await prisma.payrollInput.findFirst({
    where: {
      payrollPeriodId: payrollPeriod.id,
      inputType: 'attendance_summary',
      notes: { contains: '"reportSnapshot"' }
    },
    select: { id: true }
  });

  if (legacyGrid) {
    await prisma.payrollPeriod
      .update({ where: { id: payrollPeriod.id }, data: { hasStoredAttendanceGrid: true } })
      .catch(() => {
        // Recording the flag is only an optimisation; the answer below is correct either way.
      });
  }

  return { isFrozen: true, hasStoredGrid: Boolean(legacyGrid) };
};

/**
 * The saved daily rows (with HR adjustments applied) for the loss-of-pay report, so it matches what the
 * attendance report shows and what payroll pays, with the time the report was last synced (null when it
 * never was). Returns null when the month has no saved report, or
 * when payroll froze it with its own stored copy (older months), so callers keep their existing source.
 */
export const getSavedRowsForLopReport = async (tenantId: string, month: string) => {
  const { periodYear, periodMonth } = splitMonth(parseReportMonth(month));
  const state = await getPayrollMonthState(tenantId, periodYear, periodMonth);

  if (state.isFrozen && state.hasStoredGrid) {
    return null;
  }

  const saved = await getSavedAttendanceReportData({ tenantId }, { month, all: true });

  return saved.meta.hasSavedReport
    ? { rows: saved.data.rows, isFrozen: state.isFrozen, lastSyncedAt: saved.meta.lastSyncedAt }
    : null;
};

export type SavedReportFreshness = {
  state: 'current' | 'out_of_date' | 'never_synced' | 'not_applicable';
  /** A short reason for the admin when the state is not current. */
  reason: string | null;
};

/**
 * Whether the saved report for a past month can be trusted for the scheduled loss-of-pay email. It is current when
 * it was synced after the month ended (so every day was finished) and nothing changed since. A month frozen with
 * payroll's own stored copy is final and does not use the saved report, so the check does not apply to it.
 */
export const getSavedReportFreshnessForMonth = async (tenantId: string, month: string): Promise<SavedReportFreshness> => {
  const { periodYear, periodMonth } = splitMonth(parseReportMonth(month));
  const state = await getPayrollMonthState(tenantId, periodYear, periodMonth);

  if (state.isFrozen && state.hasStoredGrid) {
    return { state: 'not_applicable', reason: null };
  }

  const period = await prisma.attendanceReportPeriod.findUnique({
    where: { tenantId_periodYear_periodMonth: { tenantId, periodYear, periodMonth } },
    select: { status: true, lastSyncedAt: true, changedSinceSyncAt: true }
  });

  if (!period?.lastSyncedAt) {
    return { state: 'never_synced', reason: 'The attendance report for this month has never been synced.' };
  }

  // A finalized report cannot change any more, so it is current once it has been synced.
  if (period.status === 'finalized') {
    return { state: 'current', reason: null };
  }

  if (period.changedSinceSyncAt) {
    return { state: 'out_of_date', reason: 'The attendance report has changes that are not synced yet.' };
  }

  const settings = await prisma.tenantSettings.findUnique({ where: { tenantId }, select: { defaultTimezone: true } });
  const timezone = settings?.defaultTimezone ?? 'Asia/Calcutta';
  const syncedKey = attendanceUtils.getBusinessDateKey(period.lastSyncedAt, timezone);
  const nextMonth = new Date(Date.UTC(periodYear, periodMonth, 1));
  const nextMonthFirstKey = `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}-01`;

  if (syncedKey < nextMonthFirstKey) {
    return { state: 'out_of_date', reason: 'The attendance report was last synced before the month ended.' };
  }

  return { state: 'current', reason: null };
};

/**
 * Loads the report for a month. Open months read saved rows; months already approved for
 * payroll use the saved payroll checkpoint; `live` forces the live calculation. If the saved
 * report tables are missing (the migration has not run yet) the live calculation is used.
 * Calculated reports are filtered and sliced here so the browser still only gets one page.
 */
const loadReportData = async (
  session: TenantScopedSession,
  input: LoadReportInput
): Promise<{ data: LiveReportData; meta: AttendanceReportPageMeta }> => {
  assertTenantAdmin(session);
  const month = await resolveRequestedMonth(session.tenantId, input.month);
  const { query } = input;
  const all = input.all ?? false;

  const fromCalculation = async (
    source: 'live' | 'snapshot',
    fallbackReason: string | null
  ): Promise<{ data: LiveReportData; meta: AttendanceReportPageMeta }> => {
    const data = await getTenantMonthlyAttendanceReportData(session, { month });
    const result = paginateCalculatedRows({
      rows: data.rows as unknown as CalculatedRow[],
      frozenRows: data.payrollFreeze?.rows ?? null,
      getFrozenName: (row) => row.employeeName,
      query
    });

    return {
      data: {
        ...data,
        rows: (all ? result.filteredRows : result.pageRows) as unknown as LiveReportData['rows'],
        payrollFreeze: data.payrollFreeze
          ? {
              ...data.payrollFreeze,
              rows: all ? result.filteredFrozenRows : (result.pageFrozenRows ?? [])
            }
          : data.payrollFreeze
      } as LiveReportData,
      meta: {
        source,
        month,
        hasSavedReport: false,
        periodStatus: null,
        lastSyncedAt: null,
        lastSyncedBy: null,
        canAdjust: false,
        fallbackReason,
        outOfDate: false,
        changedAt: null,
        paging: result.paging
      }
    };
  };

  if (input.live) {
    return fromCalculation('live', null);
  }

  const { periodYear, periodMonth } = splitMonth(month);

  try {
    const payrollMonth = await getPayrollMonthState(session.tenantId, periodYear, periodMonth);

    // A frozen month shows payroll's own copy of the grid when it kept one (older months); newer
    // months have no copy, so the saved report, locked at approval, is shown.
    if (payrollMonth.isFrozen && payrollMonth.hasStoredGrid) {
      return await fromCalculation('snapshot', null);
    }

    return await getSavedAttendanceReportData(session, { month, query, all });
  } catch (error) {
    // Only a missing saved report (migration not run) falls back; any other failure is shown, not hidden.
    if (!isSavedReportMissingError(error)) {
      throw error;
    }

    logger.warn({
      service: 'attendance-report',
      event: 'saved-report-unavailable',
      tenantId: session.tenantId,
      month,
      message: error instanceof Error ? error.message : String(error)
    });

    return fromCalculation('live', 'Saved report is unavailable, so the live calculation is shown.');
  }
};

/** One page of the attendance report for the page, with filters and totals worked out on the server. */
export const getTenantAttendanceReportPageData = (
  session: TenantScopedSession,
  input: { month?: string; live?: boolean } & AttendanceReportQueryInput
) =>
  loadReportData(session, {
    month: input.month,
    live: input.live,
    query: normalizeReportQuery(input)
  });

/** Every employee matching the filters (no paging), for exports. */
export const getAttendanceReportExportData = (
  session: TenantScopedSession,
  input: { month?: string; live?: boolean; q?: string | null; department?: string | null }
) =>
  loadReportData(session, {
    month: input.month,
    live: input.live,
    query: normalizeReportQuery({ q: input.q, department: input.department }),
    all: true
  });

const REASON_MIN_LENGTH = 3;
const REASON_MAX_LENGTH = 500;

type AdjustmentReadClient = Pick<Prisma.TransactionClient, 'attendanceReportAdjustment'>;

const loadEmployeeAdjustments = (
  client: AdjustmentReadClient,
  tenantId: string,
  employeeId: string,
  month: string
) =>
  client.attendanceReportAdjustment.findMany({
    where: {
      tenantId,
      employeeId,
      revokedAt: null,
      businessDateKey: {
        gte: `${month}-01`,
        lte: attendanceUtils.getLastDateKeyOfAttendanceReportMonth(month)
      }
    },
    select: activeAdjustmentSelect
  });

/** Recalculates one employee's whole month with the given active adjustments. */
const calculateEmployeeRecords = async (
  session: Pick<TenantScopedSession, 'tenantId'>,
  input: {
    employeeId: string;
    month: string;
    periodId: string;
    adjustments: ActiveAdjustmentRow[];
    /** The day being adjusted or revoked; its result is saved even when it is today. */
    exemptDateKey?: string;
  }
) => {
  const { overrides, adjustmentIdByDay } = buildOverrides(input.adjustments);
  const report = await getTenantMonthlyAttendanceReportData(session, {
    month: input.month,
    live: true,
    employeeIds: [input.employeeId],
    dayOverrides: overrides
  });
  const rows = report.rows as unknown as ReportRowWithCells[];

  if (rows.length === 0) {
    throw new ConflictError('This employee is not part of the attendance report for this month.');
  }

  // Today's attendance result is not saved here either (see holdBackToday).
  const exemptKey = input.exemptDateKey ? `${input.employeeId}:${input.exemptDateKey}` : null;
  const todayKey = await getTenantTodayKey(session.tenantId);
  const savedKeys = new Set<string>();
  const keptKeys = new Set<string>();

  if (todayKey.slice(0, 7) === input.month) {
    const savedToday = await prisma.attendanceReportDay.findFirst({
      where: { periodId: input.periodId, employeeId: input.employeeId, businessDateKey: todayKey },
      select: { id: true }
    });

    if (savedToday) {
      savedKeys.add(`${input.employeeId}:${todayKey}`);
    }
  }

  return buildRecords(
    {
      tenantId: session.tenantId,
      periodId: input.periodId,
      rows: holdBackToday(rows, todayKey, savedKeys, keptKeys, exemptKey),
      adjustedRows: holdBackToday(
        report.adjustedRows as unknown as ReportRowWithCells[],
        todayKey,
        savedKeys,
        keptKeys,
        exemptKey
      ),
      adjustmentIdByDay
    },
    getDeps()
  ).filter((record) => !keptKeys.has(`${record.employeeId}:${record.businessDateKey}`));
};

/**
 * Saves a recalculated month for one employee and records what changed. The adjusted day gets
 * its own history entry; other days that changed because the late-mark numbering moved get a
 * "cascade" entry explaining why.
 */
const writeEmployeeRecords = async (
  tx: Prisma.TransactionClient,
  input: {
    employeeId: string;
    periodId: string;
    periodStatus: 'open' | 'finalized';
    membershipId: string | null;
    records: ReportDayRecord[];
    directDateKey: string;
    directSource: string;
    directNote: string | null;
    directAdjustmentId: string | null;
    cascadeSource: string;
    cascadeNote: string;
    /** Record the changed day's history even when its status and pay did not change. */
    alwaysRecordDirect: boolean;
    /**
     * Also record the changed day when only its login, logout or break times changed (an approved
     * correction), even though its code and pay stayed the same. The entry says what the times were.
     */
    recordDirectTimeChange?: boolean;
  }
) => {
  const existing = (
    await tx.attendanceReportDay.findMany({ where: { periodId: input.periodId, employeeId: input.employeeId } })
  ).map(toStoredRow);
  const plan = planReportSync(existing, input.records);

  if (plan.toCreate.length > 0) {
    await tx.attendanceReportDay.createMany({ data: plan.toCreate });
  }

  await batchUpdateDays(tx, plan.toUpdate);

  const deps = getDeps();
  const timeChangeNote = (before: StoredDayRow, after: ReportDayRecord) => {
    const timezone = after.timezone ?? before.timezone ?? 'Asia/Calcutta';
    const show = (value: Date | null) => (value ? deps.formatTime(value, timezone) : '--');
    const parts: string[] = [];

    if ((before.firstLoginAt?.getTime() ?? null) !== (after.firstLoginAt?.getTime() ?? null)) {
      parts.push(`login ${show(before.firstLoginAt)} to ${show(after.firstLoginAt)}`);
    }

    if ((before.lastLogoutAt?.getTime() ?? null) !== (after.lastLogoutAt?.getTime() ?? null)) {
      parts.push(`logout ${show(before.lastLogoutAt)} to ${show(after.lastLogoutAt)}`);
    }

    if (before.breakMinutes !== after.breakMinutes) {
      parts.push(`break ${deps.formatMinutes(before.breakMinutes)} to ${deps.formatMinutes(after.breakMinutes)}`);
    }

    return parts.length > 0 ? `Attendance corrected: ${parts.join(', ')}` : null;
  };
  const directTimeNote = (item: (typeof plan.toUpdate)[number]) =>
    input.recordDirectTimeChange && item.record.businessDateKey === input.directDateKey && item.before.finalCode !== ''
      ? timeChangeNote(item.before, item.record)
      : null;

  const historyEntries = plan.toUpdate
    .filter((item) => {
      if (input.alwaysRecordDirect && item.record.businessDateKey === input.directDateKey) {
        return true;
      }

      // An approved correction that moved the times is recorded even when the result stayed the same.
      if (directTimeNote(item)) {
        return true;
      }

      // A day that had no result yet (blank) is getting its first real result, which is not a change.
      // A penalty that moved to or from another late day is recorded, with a note saying so.
      return item.finalChanged && item.before.finalCode !== '';
    })
    .map((item) => {
      const isDirect = item.record.businessDateKey === input.directDateKey;

      return buildHistoryEntry({
        tenantId: item.record.tenantId,
        periodId: input.periodId,
        periodStatus: input.periodStatus,
        changeSource: isDirect ? input.directSource : input.cascadeSource,
        changedByMembershipId: input.membershipId,
        adjustmentId: isDirect ? input.directAdjustmentId : item.record.appliedAdjustmentId,
        note: isDirect ? (input.directNote ?? directTimeNote(item)) : input.cascadeNote,
        before: item.before,
        after: item.record
      });
    });

  if (historyEntries.length > 0) {
    await tx.attendanceReportDayHistory.createMany({ data: historyEntries });
  }

  // Tells a sync that calculated without the lock that this employee's days have moved on.
  await tx.attendanceReportPeriod.update({
    where: { id: input.periodId },
    data: { version: { increment: 1 } }
  });

  return {
    changedDateKeys: plan.toUpdate
      .filter((item) => item.finalChanged)
      .map((item) => item.record.businessDateKey)
  };
};

type AdjustableDayContext = {
  period: { id: string; status: 'open' | 'finalized' };
  stored: StoredDayRow;
  active: { id: string; adjustmentType: string } | null;
};

/** Finds the saved day, checks the month can still change, and checks the adjustment fits the day. */
const loadAdjustableDay = async (
  client: Pick<Prisma.TransactionClient, 'attendanceReportPeriod' | 'attendanceReportDay' | 'attendanceReportAdjustment'>,
  session: TenantScopedSession,
  input: { employeeId: string; dateKey: string; type: AdjustmentType }
): Promise<AdjustableDayContext> => {
  const month = input.dateKey.slice(0, 7);
  const { periodYear, periodMonth } = splitMonth(month);
  const period = await client.attendanceReportPeriod.findUnique({
    where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } }
  });

  if (!period) {
    throw new ConflictError('Generate the attendance report for this month before adjusting it.');
  }

  if (period.status === 'finalized') {
    throw new ConflictError('This attendance report is finalized. Reopen it before adjusting.');
  }

  const dayRow = await client.attendanceReportDay.findUnique({
    where: {
      tenantId_employeeId_businessDateKey: {
        tenantId: session.tenantId,
        employeeId: input.employeeId,
        businessDateKey: input.dateKey
      }
    }
  });

  if (!dayRow) {
    throw new NotFoundError('Attendance report day');
  }

  const stored = toStoredRow(dayRow);
  const active = await client.attendanceReportAdjustment.findFirst({
    where: {
      tenantId: session.tenantId,
      employeeId: input.employeeId,
      businessDateKey: input.dateKey,
      revokedAt: null
    },
    select: { id: true, adjustmentType: true }
  });
  const available = getAvailableAdjustments(storedRowToAdjustableFacts(stored, active?.adjustmentType ?? null));

  if (!available.some((option) => option.type === input.type)) {
    throw new ValidationError('That adjustment is not available for this day');
  }

  return { period: { id: period.id, status: period.status }, stored, active };
};

const parseAdjustmentInput = (input: { employeeId: string; date: string; type: string }) => {
  if (!isAdjustmentType(input.type)) {
    throw new ValidationError('Choose a valid adjustment');
  }

  const dateKey = parseDateKey(input.date);

  return { employeeId: input.employeeId, dateKey, month: dateKey.slice(0, 7), type: input.type };
};

/**
 * Tenant-admin adjustment of one day: count a half day as a full day (with or without a late
 * mark), or waive a late mark. The raw login/logout is never touched. The employee's month is
 * recalculated, so later late marks and penalties are renumbered, and every changed day is
 * recorded in history.
 */
export const createAttendanceReportAdjustment = async (
  session: TenantScopedSession,
  input: { employeeId: string; date: string; type: string; reason: string }
) => {
  assertTenantAdmin(session);
  const { employeeId, dateKey, month, type } = parseAdjustmentInput(input);
  const { periodYear, periodMonth } = splitMonth(month);
  const reason = input.reason.trim();

  if (reason.length < REASON_MIN_LENGTH || reason.length > REASON_MAX_LENGTH) {
    throw new ValidationError(`A reason of ${String(REASON_MIN_LENGTH)} to ${String(REASON_MAX_LENGTH)} characters is required`);
  }

  await assertPayrollOpen(session.tenantId, periodYear, periodMonth);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(session.tenantId, month)}))`;

    const { period, stored, active } = await loadAdjustableDay(tx, session, { employeeId, dateKey, type });

    if (active) {
      await tx.attendanceReportAdjustment.update({
        where: { id: active.id },
        data: {
          revokedAt: new Date(),
          revokedByMembershipId: session.membershipId,
          revokeReason: 'Replaced by a new adjustment'
        }
      });
    }

    const adjustment = await tx.attendanceReportAdjustment.create({
      data: {
        tenantId: session.tenantId,
        employeeId,
        businessDate: stored.businessDate,
        businessDateKey: dateKey,
        adjustmentType: type,
        originalCode: stored.calculatedCode,
        // Provisional; replaced with the recalculated result below.
        newCode: stored.finalCode,
        originalPayable: Number(stored.calculatedPayable),
        newPayable: Number(stored.finalPayable),
        originalLop: Number(stored.calculatedLop),
        newLop: Number(stored.finalLop),
        waiveLateMark: ADJUSTMENT_TYPES[type].override.waiveLateMark,
        reason,
        createdByMembershipId: session.membershipId
      }
    });
    const adjustments = await loadEmployeeAdjustments(tx, session.tenantId, employeeId, month);
    const records = await calculateEmployeeRecords(session, {
      employeeId,
      month,
      periodId: period.id,
      adjustments,
      exemptDateKey: dateKey
    });
    const written = await writeEmployeeRecords(tx, {
      employeeId,
      periodId: period.id,
      periodStatus: period.status,
      membershipId: session.membershipId,
      records,
      directDateKey: dateKey,
      directSource: 'adjustment',
      directNote: reason,
      directAdjustmentId: adjustment.id,
      cascadeSource: 'adjustment_cascade',
      cascadeNote: `Late-mark numbering changed by an adjustment on ${dateKey}`,
      alwaysRecordDirect: true
    });
    const dayRecord = records.find((record) => record.businessDateKey === dateKey);

    if (dayRecord) {
      await tx.attendanceReportAdjustment.update({
        where: { id: adjustment.id },
        data: { newCode: dayRecord.finalCode, newPayable: dayRecord.finalPayable, newLop: dayRecord.finalLop }
      });
    }

    await writeAuditEvent(tx, {
      tenantId: session.tenantId,
      module: 'attendance',
      action: 'report_adjustment_create',
      entityType: 'attendance_report_adjustment',
      entityId: adjustment.id,
      summary: `Attendance adjusted (${ADJUSTMENT_TYPES[type].label}) on ${dateKey}`,
      actor: actorOf(session),
      beforeData: { code: stored.finalCode, payable: Number(stored.finalPayable), lop: Number(stored.finalLop) },
      afterData: { code: dayRecord?.finalCode, payable: dayRecord?.finalPayable, lop: dayRecord?.finalLop },
      metadata: { employeeId, businessDateKey: dateKey, type, reason, changedDays: written.changedDateKeys }
    });

    return {
      adjustmentId: adjustment.id,
      from: stored.finalCode,
      to: dayRecord?.finalCode ?? stored.finalCode,
      calculatedCode: stored.calculatedCode,
      changedDays: written.changedDateKeys
    };
  }, TRANSACTION_OPTIONS);

  return { employeeId, date: dateKey, type, ...result };
};

/** Removes an adjustment: the month is recalculated without it and every changed day is recorded. */
export const revokeAttendanceReportAdjustment = async (
  session: TenantScopedSession,
  input: { adjustmentId: string; reason?: string }
) => {
  assertTenantAdmin(session);
  const adjustment = await prisma.attendanceReportAdjustment.findFirst({
    where: { id: input.adjustmentId, tenantId: session.tenantId }
  });

  if (!adjustment) {
    throw new NotFoundError('Attendance report adjustment');
  }

  const month = adjustment.businessDateKey.slice(0, 7);
  const { periodYear, periodMonth } = splitMonth(month);
  const reason = input.reason?.trim() || null;

  if (reason && reason.length > REASON_MAX_LENGTH) {
    throw new ValidationError(`Reason must be at most ${String(REASON_MAX_LENGTH)} characters`);
  }

  await assertPayrollOpen(session.tenantId, periodYear, periodMonth);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(session.tenantId, month)}))`;

    const current = await tx.attendanceReportAdjustment.findFirstOrThrow({
      where: { id: adjustment.id, tenantId: session.tenantId }
    });

    if (current.revokedAt) {
      throw new ConflictError('This adjustment has already been revoked');
    }

    const period = await tx.attendanceReportPeriod.findUnique({
      where: { tenantId_periodYear_periodMonth: { tenantId: session.tenantId, periodYear, periodMonth } }
    });

    if (!period) {
      throw new ConflictError('The attendance report for this month does not exist');
    }

    if (period.status === 'finalized') {
      throw new ConflictError('This attendance report is finalized. Reopen it before changing adjustments.');
    }

    await tx.attendanceReportAdjustment.update({
      where: { id: current.id },
      data: { revokedAt: new Date(), revokedByMembershipId: session.membershipId, revokeReason: reason }
    });

    const adjustments = await loadEmployeeAdjustments(tx, session.tenantId, current.employeeId, month);
    const records = await calculateEmployeeRecords(session, {
      employeeId: current.employeeId,
      month,
      periodId: period.id,
      adjustments,
      exemptDateKey: current.businessDateKey
    });
    const written = await writeEmployeeRecords(tx, {
      employeeId: current.employeeId,
      periodId: period.id,
      periodStatus: period.status,
      membershipId: session.membershipId,
      records,
      directDateKey: current.businessDateKey,
      directSource: 'adjustment_revoked',
      directNote: reason,
      directAdjustmentId: current.id,
      cascadeSource: 'adjustment_cascade',
      cascadeNote: `Late-mark numbering changed when the adjustment on ${current.businessDateKey} was removed`,
      alwaysRecordDirect: true
    });

    await writeAuditEvent(tx, {
      tenantId: session.tenantId,
      module: 'attendance',
      action: 'report_adjustment_revoke',
      entityType: 'attendance_report_adjustment',
      entityId: current.id,
      summary: `Attendance adjustment revoked on ${current.businessDateKey}`,
      actor: actorOf(session),
      metadata: {
        employeeId: current.employeeId,
        businessDateKey: current.businessDateKey,
        reason,
        changedDays: written.changedDateKeys
      }
    });

    return {
      adjustmentId: current.id,
      employeeId: current.employeeId,
      date: current.businessDateKey,
      changedDays: written.changedDateKeys
    };
  }, TRANSACTION_OPTIONS);
};

/**
 * What an adjustment would change, without saving anything: every day whose result moves
 * (including later days when the late-mark numbering shifts) and the late-mark total before and after.
 */
export const previewAttendanceReportAdjustment = async (
  session: TenantScopedSession,
  input: { employeeId: string; date: string; type: string }
) => {
  assertTenantAdmin(session);
  const { employeeId, dateKey, month, type } = parseAdjustmentInput(input);
  const { periodYear, periodMonth } = splitMonth(month);

  await assertPayrollOpen(session.tenantId, periodYear, periodMonth);

  const { period } = await loadAdjustableDay(prisma, session, { employeeId, dateKey, type });
  const adjustments = (await loadEmployeeAdjustments(prisma, session.tenantId, employeeId, month)).filter(
    (adjustment) => adjustment.businessDateKey !== dateKey
  );

  adjustments.push({ id: 'preview', employeeId, businessDateKey: dateKey, adjustmentType: type });

  const records = await calculateEmployeeRecords(session, {
    employeeId,
    month,
    periodId: period.id,
    adjustments,
    exemptDateKey: dateKey
  });
  const existing = (
    await prisma.attendanceReportDay.findMany({ where: { periodId: period.id, employeeId } })
  ).map(toStoredRow);
  const existingByDate = new Map(existing.map((row) => [row.businessDateKey, row]));
  const changes = records
    .flatMap((record) => {
      const before = existingByDate.get(record.businessDateKey);

      if (
        !before ||
        (before.finalCode === record.finalCode &&
          Number(before.finalPayable) === record.finalPayable &&
          Number(before.finalLop) === record.finalLop)
      ) {
        return [];
      }

      return [
        {
          date: record.businessDateKey,
          fromCode: before.finalCode,
          toCode: record.finalCode,
          fromPayable: Number(before.finalPayable),
          toPayable: record.finalPayable,
          fromLop: Number(before.finalLop),
          toLop: record.finalLop
        }
      ];
    })
    .sort((left, right) => left.date.localeCompare(right.date));

  return {
    employeeId,
    date: dateKey,
    type,
    label: ADJUSTMENT_TYPES[type].label,
    changes,
    lateMarks: {
      before: existing.reduce((max, row) => Math.max(max, row.lateMarkSequence ?? 0), 0),
      after: records.reduce((max, record) => Math.max(max, record.lateMarkSequence ?? 0), 0)
    }
  };
};

/** Change history, adjustments and the adjustments that fit this day, newest first. */
export const getAttendanceReportDayHistory = async (
  session: TenantScopedSession,
  input: { employeeId: string; date: string }
) => {
  assertTenantAdmin(session);
  const dateKey = parseDateKey(input.date);
  const person = { select: { user: { select: { displayName: true, email: true } } } } as const;
  const [history, adjustments, day] = await Promise.all([
    prisma.attendanceReportDayHistory.findMany({
      where: { tenantId: session.tenantId, employeeId: input.employeeId, businessDateKey: dateKey },
      orderBy: { changedAt: 'desc' },
      include: { changedBy: person }
    }),
    prisma.attendanceReportAdjustment.findMany({
      where: { tenantId: session.tenantId, employeeId: input.employeeId, businessDateKey: dateKey },
      orderBy: { createdAt: 'desc' },
      include: { createdBy: person, revokedBy: person }
    }),
    prisma.attendanceReportDay.findUnique({
      where: {
        tenantId_employeeId_businessDateKey: {
          tenantId: session.tenantId,
          employeeId: input.employeeId,
          businessDateKey: dateKey
        }
      }
    })
  ]);
  const activeAdjustment = adjustments.find((entry) => entry.revokedAt === null) ?? null;
  return {
    employeeId: input.employeeId,
    date: dateKey,
    day: day
      ? {
          calculatedCode: day.calculatedCode,
          finalCode: day.finalCode,
          isAdjusted: day.isAdjusted,
          availableAdjustments: getAvailableAdjustments(
            storedRowToAdjustableFacts(toStoredRow(day), activeAdjustment?.adjustmentType ?? null)
          )
        }
      : null,
    history: history.map((entry) => ({
      id: entry.id,
      changedAt: entry.changedAt.toISOString(),
      changeSource: entry.changeSource,
      changedBy: displayNameOf(entry.changedBy),
      /** The adjustment this change belongs to, so the screen can show them together. */
      adjustmentId: entry.adjustmentId,
      periodStatusAtChange: entry.periodStatusAtChange,
      oldCode: entry.oldCode,
      newCode: entry.newCode,
      oldPayable: entry.oldPayable === null ? null : Number(entry.oldPayable),
      newPayable: Number(entry.newPayable),
      oldLop: entry.oldLop === null ? null : Number(entry.oldLop),
      newLop: Number(entry.newLop),
      note: entry.note
    })),
    adjustments: adjustments.map((entry) => ({
      id: entry.id,
      adjustmentType: entry.adjustmentType,
      label: isAdjustmentType(entry.adjustmentType) ? ADJUSTMENT_TYPES[entry.adjustmentType].label : entry.adjustmentType,
      originalCode: entry.originalCode,
      newCode: entry.newCode,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
      createdBy: displayNameOf(entry.createdBy),
      revokedAt: entry.revokedAt?.toISOString() ?? null,
      revokedBy: displayNameOf(entry.revokedBy),
      revokeReason: entry.revokeReason,
      active: entry.revokedAt === null
    }))
  };
};

export type AttendanceReportRefreshOutcome = 'refreshed' | 'skipped' | 'failed';

/**
 * Recalculates one employee's month in the saved report after a tenant-admin attendance change,
 * so the report is already up to date the next time it is opened. Never throws.
 * - 'refreshed': the employee's days were recalculated and saved.
 * - 'skipped': nothing to do (no saved report for the month, or the month is closed).
 * - 'failed': it could not be done; the caller should mark the month as changed instead.
 */
export const refreshAttendanceReportEmployeeDay = async (input: {
  tenantId: string;
  employeeId: string;
  dateKey: string;
  membershipId: string | null;
  /** What caused the refresh; only changes the wording recorded in the day's history. */
  change?: 'attendance' | 'leave';
}): Promise<AttendanceReportRefreshOutcome> => {
  const isLeaveChange = input.change === 'leave';
  const leaveNote = 'Changed because leave was approved or cancelled';

  try {
    const month = input.dateKey.slice(0, 7);
    const { periodYear, periodMonth } = splitMonth(month);
    const [period, payrollPeriod] = await Promise.all([
      prisma.attendanceReportPeriod.findUnique({
        where: { tenantId_periodYear_periodMonth: { tenantId: input.tenantId, periodYear, periodMonth } }
      }),
      prisma.payrollPeriod.findUnique({
        where: { tenantId_periodYear_periodMonth: { tenantId: input.tenantId, periodYear, periodMonth } },
        select: { status: true }
      })
    ]);

    if (!period || period.status !== 'open' || (payrollPeriod && payrollPeriod.status !== 'open')) {
      // A locked report takes no updates; the change is only noted so the page can say so.
      if (period) {
        await markAttendanceReportChanged({
          tenantId: input.tenantId,
          kind: 'dates',
          from: input.dateKey,
          employeeId: input.employeeId
        });
      }

      return 'skipped';
    }

    // Set when payroll locked the report between the check above and taking the month lock.
    let lockedMeanwhile = false;

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKeyFor(input.tenantId, month)}))`;

      const current = await tx.attendanceReportPeriod.findUniqueOrThrow({ where: { id: period.id } });

      if (current.status !== 'open') {
        lockedMeanwhile = true;
        return;
      }

      const adjustments = await loadEmployeeAdjustments(tx, input.tenantId, input.employeeId, month);
      const records = await calculateEmployeeRecords(
        { tenantId: input.tenantId },
        { employeeId: input.employeeId, month, periodId: period.id, adjustments }
      );

      await writeEmployeeRecords(tx, {
        employeeId: input.employeeId,
        periodId: period.id,
        periodStatus: current.status,
        membershipId: input.membershipId,
        records,
        directDateKey: input.dateKey,
        directSource: isLeaveChange ? 'leave_change' : 'attendance_change',
        directNote: isLeaveChange ? leaveNote : null,
        directAdjustmentId: null,
        cascadeSource: isLeaveChange ? 'leave_change' : 'attendance_change_cascade',
        cascadeNote: isLeaveChange
          ? leaveNote
          : `Late-mark numbering changed by an attendance change on ${input.dateKey}`,
        alwaysRecordDirect: false,
        recordDirectTimeChange: !isLeaveChange
      });
    }, TRANSACTION_OPTIONS);

    if (lockedMeanwhile) {
      await markAttendanceReportChanged({
        tenantId: input.tenantId,
        kind: 'dates',
        from: input.dateKey,
        employeeId: input.employeeId
      });

      return 'skipped';
    }

    return 'refreshed';
  } catch (error) {
    logger.warn({
      service: 'attendance-report',
      event: 'employee-refresh-failed',
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      message: error instanceof Error ? error.message : String(error)
    });

    return 'failed';
  }
};
