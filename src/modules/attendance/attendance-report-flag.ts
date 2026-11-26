import { prisma } from '@/shared/db/prisma';
import { logger } from '@/shared/logging/logger';

/**
 * Marks saved attendance reports as "changed since the last sync" when the data they are built
 * from changes (attendance, approved leave, holidays, work schedules). Opening the report then
 * costs nothing extra: the page reads the flag from the month's row it already loads.
 *
 * This module only needs the database and the logger, so any service can import it without
 * creating an import cycle. Setting the flag never fails the action that triggered it.
 */

export type ReportChangeScope =
  /** The months touched by these dates (an inclusive range). */
  | {
      tenantId: string;
      kind: 'dates';
      from: string | Date;
      to?: string | Date;
      /** Set when the change touches one employee only; the next sync then recalculates just them. */
      employeeId?: string;
    }
  /** Every saved month (for example a work-schedule change). */
  | { tenantId: string; kind: 'all' };

const MAX_MONTHS_PER_CHANGE = 36;

// Logging must never break the action that is being flagged.
const warn = (payload: Record<string, unknown>) => {
  try {
    logger.warn(payload);
  } catch {
    // ignore
  }
};

/** YYYY-MM-DD from a date or an ISO string. */
export const toReportDateKey = (value: string | Date) =>
  (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);

/** Every YYYY-MM between two dates, inclusive (capped, so a bad range cannot loop for long). */
export const reportMonthsBetween = (from: string | Date, to: string | Date = from) => {
  const fromKey = toReportDateKey(from);
  const toKey = toReportDateKey(to);
  const [fromYear, fromMonth] = fromKey.split('-').map(Number);
  const [toYear, toMonth] = toKey.split('-').map(Number);
  const months: Array<{ year: number; month: number }> = [];
  let year = fromYear;
  let month = fromMonth;

  while ((year < toYear || (year === toYear && month <= toMonth)) && months.length < MAX_MONTHS_PER_CHANGE) {
    months.push({ year, month });
    month += 1;

    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return months;
};

export const markAttendanceReportChanged = async (
  scopes: ReportChangeScope | ReportChangeScope[] | null | undefined
) => {
  if (!scopes) {
    return;
  }

  for (const scope of Array.isArray(scopes) ? scopes : [scopes]) {
    try {
      const changedSinceSyncAt = new Date();

      if (scope.kind === 'all') {
        await prisma.attendanceReportPeriod.updateMany({
          where: { tenantId: scope.tenantId, status: { in: ['open', 'finalized'] } },
          // Sync prepares its calculation outside the month lock. Bumping the version makes it
          // discard that calculation if this change arrives before its write phase.
          data: { changedSinceSyncAt, changedAllEmployees: true, version: { increment: 1 } }
        });
        continue;
      }

      for (const { year, month } of reportMonthsBetween(scope.from, scope.to)) {
        await prisma.attendanceReportPeriod.updateMany({
          where: {
            tenantId: scope.tenantId,
            periodYear: year,
            periodMonth: month,
            status: { in: ['open', 'finalized'] }
          },
          // The time and the employee are saved in one update, so a sync never sees one without the other.
          data: scope.employeeId
            ? { changedSinceSyncAt, changedEmployeeIds: { push: scope.employeeId }, version: { increment: 1 } }
            : { changedSinceSyncAt, changedAllEmployees: true, version: { increment: 1 } }
        });
      }
    } catch (error) {
      warn({
        service: 'attendance-report',
        event: 'flag-failed',
        tenantId: scope.tenantId,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }
};

type ScopeResult = ReportChangeScope | Array<ReportChangeScope | null> | null | undefined;

/**
 * Wraps a service function: after it succeeds, the saved report is marked as changed for the
 * dates `describe` returns. If `describe` throws or the flag cannot be set, the original
 * result is still returned.
 */
export const withReportChangeFlag =
  <Args extends unknown[], Result>(
    action: (...args: Args) => Promise<Result>,
    describe: (args: Args, result: Result) => ScopeResult | Promise<ScopeResult>
  ) =>
  async (...args: Args): Promise<Result> => {
    const result = await action(...args);

    try {
      const scope = await describe(args, result);
      await markAttendanceReportChanged(
        Array.isArray(scope) ? scope.filter((entry): entry is ReportChangeScope => entry !== null) : scope
      );
    } catch (error) {
      warn({
        service: 'attendance-report',
        event: 'flag-describe-failed',
        message: error instanceof Error ? error.message : String(error)
      });
    }

    return result;
  };

export type EmployeeReportRefreshTarget = {
  tenantId: string;
  employeeId: string;
  /** The first and last day the change covers (a single day when `to` is left out). */
  from: string | Date;
  to?: string | Date;
  membershipId: string | null;
  change: 'attendance' | 'leave';
};

/**
 * Updates one employee in the saved report for every month the change covers, right away.
 * A month that cannot be updated is marked as changed instead, so the report offers a sync.
 * The report service is loaded on demand because it depends on modules that use this one.
 * Never throws.
 */
export const refreshAttendanceReportForEmployee = async (input: EmployeeReportRefreshTarget) => {
  const firstMonth = toReportDateKey(input.from).slice(0, 7);

  for (const { year, month } of reportMonthsBetween(input.from, input.to ?? input.from)) {
    const monthKey = `${String(year)}-${String(month).padStart(2, '0')}`;
    // The first day the change really covers in this month: the start date in the first month, the 1st after.
    const dateKey = monthKey === firstMonth ? toReportDateKey(input.from) : `${monthKey}-01`;

    try {
      const { refreshAttendanceReportEmployeeDay } = await import('./attendance-report-store.service');
      const outcome = await refreshAttendanceReportEmployeeDay({
        tenantId: input.tenantId,
        employeeId: input.employeeId,
        dateKey,
        membershipId: input.membershipId,
        change: input.change
      });

      if (outcome === 'failed') {
        await markAttendanceReportChanged({
          tenantId: input.tenantId,
          kind: 'dates',
          from: dateKey,
          employeeId: input.employeeId
        });
      }
    } catch (error) {
      warn({
        service: 'attendance-report',
        event: 'employee-refresh-unavailable',
        tenantId: input.tenantId,
        message: error instanceof Error ? error.message : String(error)
      });
      await markAttendanceReportChanged({
        tenantId: input.tenantId,
        kind: 'dates',
        from: dateKey,
        employeeId: input.employeeId
      });
    }
  }
};

/**
 * Wraps a service function: after it succeeds, the employee it changed is updated in the saved
 * report. If that cannot be done the result is still returned.
 */
export const withEmployeeReportRefresh =
  <Args extends unknown[], Result>(
    action: (...args: Args) => Promise<Result>,
    describe: (
      args: Args,
      result: Result
    ) => EmployeeReportRefreshTarget | null | Promise<EmployeeReportRefreshTarget | null>
  ) =>
  async (...args: Args): Promise<Result> => {
    const result = await action(...args);

    try {
      const target = await describe(args, result);

      if (target) {
        await refreshAttendanceReportForEmployee(target);
      }
    } catch (error) {
      warn({
        service: 'attendance-report',
        event: 'employee-refresh-describe-failed',
        message: error instanceof Error ? error.message : String(error)
      });
    }

    return result;
  };
