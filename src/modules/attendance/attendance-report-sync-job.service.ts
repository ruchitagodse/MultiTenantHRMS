import { getBusinessDateKey } from '@/modules/work-schedule-resolution/business-date';
import { prisma } from '@/shared/db/prisma';
import { ConflictError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { syncAttendanceReportForMonthAsSystem } from './attendance-report-store.service';

/** The route is allowed 60 seconds; stop starting new syncs well before that. */
const SYNC_TIME_BUDGET_MS = 45_000;
const DEFAULT_TIMEZONE = 'Asia/Calcutta';

type SyncMonthResult = {
  tenantId: string;
  month: string;
  status: 'synced' | 'up_to_date' | 'skipped' | 'failed';
  reason?: string;
  days?: number;
};

const monthKeyOf = (year: number, monthNumber: number) => `${year}-${String(monthNumber).padStart(2, '0')}`;

/** The month before and the month of the tenant's local date, previous month first (the LOP report reads that one). */
const monthsToKeepCurrent = (localDateKey: string) => {
  const year = Number(localDateKey.slice(0, 4));
  const monthNumber = Number(localDateKey.slice(5, 7));
  const previous = new Date(Date.UTC(year, monthNumber - 2, 1));
  const next = new Date(Date.UTC(year, monthNumber, 1));

  return {
    previousMonth: monthKeyOf(previous.getUTCFullYear(), previous.getUTCMonth() + 1),
    currentMonth: monthKeyOf(year, monthNumber),
    /** First day of the month after the current one, as a date key. */
    nextMonthFirstKey: `${monthKeyOf(next.getUTCFullYear(), next.getUTCMonth() + 1)}-01`
  };
};

/**
 * Brings the saved attendance report up to date for every active tenant, up to yesterday (today is still in
 * progress and is never saved by this job). It covers the previous month and the current month, because the
 * LOP report reads the previous month and the Report tab shows the current one.
 *
 * A month is synced only when it is behind: never synced, flagged as changed since the last sync, or last synced
 * before the day it needed to reach (today for the current month, the 1st of the next month for a past month,
 * which means every day of it was finished at that sync). Finalized months and months already approved for
 * payroll are skipped. Tenants that were synced least recently go first, so a time-limited night does not keep
 * starving the same tenant.
 */
export const runAttendanceReportSyncJob = async (now = new Date()) => {
  const deadline = Date.now() + SYNC_TIME_BUDGET_MS;
  const tenants = await prisma.tenant.findMany({
    where: { status: 'active' },
    select: { id: true, settings: { select: { defaultTimezone: true } } }
  });
  const planned = tenants.map((tenant) => {
    const timezone = tenant.settings?.defaultTimezone ?? DEFAULT_TIMEZONE;
    const todayKey = getBusinessDateKey(now, timezone);
    return { tenantId: tenant.id, timezone, todayKey, ...monthsToKeepCurrent(todayKey) };
  });
  const periods = planned.length === 0
    ? []
    : await prisma.attendanceReportPeriod.findMany({
      where: { tenantId: { in: planned.map((item) => item.tenantId) } },
      select: {
        tenantId: true, periodYear: true, periodMonth: true, status: true, lastSyncedAt: true, changedSinceSyncAt: true
      }
    });
  const periodOf = (tenantId: string, month: string) =>
    periods.find((period) => period.tenantId === tenantId && monthKeyOf(period.periodYear, period.periodMonth) === month);
  const oldestSyncOf = (item: (typeof planned)[number]) => {
    const times = [item.previousMonth, item.currentMonth].map((month) => periodOf(item.tenantId, month)?.lastSyncedAt?.getTime() ?? 0);
    return Math.min(...times);
  };
  planned.sort((left, right) => oldestSyncOf(left) - oldestSyncOf(right) || left.tenantId.localeCompare(right.tenantId));

  const results: SyncMonthResult[] = [];
  let tenantsLeft: string[] = [];

  for (let index = 0; index < planned.length && tenantsLeft.length === 0; index += 1) {
    const item = planned[index];

    for (const month of [item.previousMonth, item.currentMonth]) {
      const period = periodOf(item.tenantId, month);

      if (period?.status === 'finalized') {
        results.push({ tenantId: item.tenantId, month, status: 'skipped', reason: 'finalized' });
        continue;
      }

      const target = item.todayKey < item.nextMonthFirstKey ? item.todayKey : item.nextMonthFirstKey;
      const lastSyncedKey = period?.lastSyncedAt ? getBusinessDateKey(period.lastSyncedAt, item.timezone) : null;
      const behind = !period?.lastSyncedAt || period.changedSinceSyncAt !== null || (lastSyncedKey !== null && lastSyncedKey < target);

      if (!behind) {
        results.push({ tenantId: item.tenantId, month, status: 'up_to_date' });
        continue;
      }

      if (Date.now() >= deadline) {
        tenantsLeft = planned.slice(index).map((entry) => entry.tenantId);
        break;
      }

      try {
        const outcome = await syncAttendanceReportForMonthAsSystem(item.tenantId, { month });
        results.push({ tenantId: item.tenantId, month, status: 'synced', days: outcome.days });
      } catch (error) {
        // An approved payroll month or a report finalized meanwhile is expected, not a failure.
        if (error instanceof ConflictError) {
          results.push({ tenantId: item.tenantId, month, status: 'skipped', reason: error.message });
          continue;
        }

        logger.error({
          service: 'attendance-report', event: 'scheduled-sync-failed', tenantId: item.tenantId, month,
          message: error instanceof Error ? error.message : String(error)
        });
        results.push({ tenantId: item.tenantId, month, status: 'failed', reason: error instanceof Error ? error.message : 'Sync failed' });
      }
    }
  }

  if (tenantsLeft.length > 0) {
    logger.warn({ tenantsLeft: tenantsLeft.length, tenantIdsLeft: tenantsLeft }, 'Attendance report sync job stopped on its time budget with tenants left');
  }

  const count = (status: SyncMonthResult['status']) => results.filter((result) => result.status === status).length;

  return {
    tenants: planned.length,
    synced: count('synced'),
    upToDate: count('up_to_date'),
    skipped: count('skipped'),
    failed: count('failed'),
    tenantsLeft: tenantsLeft.length,
    results
  };
};
