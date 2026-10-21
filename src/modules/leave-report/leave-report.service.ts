import { resolveApprovedLeaveDateDistribution } from '@/modules/leave-distribution/approved-leave-date-distribution.service';
import { prisma } from '@/shared/db/prisma';

const number = (value: { toNumber(): number } | number) =>
  typeof value === 'number' ? value : value.toNumber();
const round = (value: number) => Number(value.toFixed(2));
const monthKeyForDateKey = (dateKey: string) => dateKey.slice(0, 7);

export type LeaveReportPeriod =
  | { mode: 'financial_year'; startYear: number }
  | { mode: 'to_date' };

export type LeaveReportMonth = MonthlyLeaveBreakdown & {
  key: string;
  label: string;
};

const paidLeaveBucket = (leaveType: string) => {
  const normalized = leaveType.trim().toLowerCase();
  if (normalized === 'cl' || normalized.includes('casual')) return 'cl' as const;
  if (normalized === 'sl' || normalized.includes('sick')) return 'sl' as const;
  if (normalized === 'pl' || normalized.includes('privilege')) return 'pl' as const;
  return null;
};

type MonthlyLeaveBreakdown = {
  paidDays: number;
  lopDays: number;
  totalDays: number;
  clDays: number;
  slDays: number;
  plDays: number;
  breakdownStatus: 'not_applicable' | 'reconstructed' | 'unavailable';
  breakdownReason: string | null;
};

const emptyMonth = (): MonthlyLeaveBreakdown => ({
  paidDays: 0, lopDays: 0, totalDays: 0, clDays: 0, slDays: 0, plDays: 0,
  breakdownStatus: 'not_applicable', breakdownReason: null
});

const monthStart = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12));

const monthKey = (date: Date) =>
  `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const monthLabel = (date: Date, includeYear: boolean) => date.toLocaleString('en-US', {
  month: 'short',
  ...(includeYear ? { year: 'numeric' } : {}),
  timeZone: 'UTC'
});

const buildMonthTimeline = (startDate: Date, endDate: Date): LeaveReportMonth[] => {
  const months: LeaveReportMonth[] = [];
  const includeYear = (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 + endDate.getUTCMonth() - startDate.getUTCMonth() > 11;
  for (let cursor = monthStart(startDate); cursor <= endDate; cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1, 12))) {
    months.push({ key: monthKey(cursor), label: monthLabel(cursor, includeYear), ...emptyMonth() });
  }
  return months;
};

const getFinancialYearRange = (startYear: number) => ({
  startDate: new Date(Date.UTC(startYear, 3, 1, 12)),
  endDate: new Date(Date.UTC(startYear + 1, 2, 31, 12))
});

const getToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12));
};

export type LeaveReportFilters = {
  employeeId?: string;
  search?: string;
  department?: string;
  employmentStatus?: string;
};

export const getTenantAnnualLeaveReport = async (
  tenantId: string,
  period: LeaveReportPeriod | number,
  filters: LeaveReportFilters = {}
) => {
  // Numeric callers use the selected financial year's start year.
  const reportPeriod: LeaveReportPeriod = typeof period === 'number'
    ? { mode: 'financial_year', startYear: period }
    : period;
  const today = getToday();
  const financialYear = reportPeriod.mode === 'financial_year'
    ? getFinancialYearRange(reportPeriod.startYear)
    : null;
  const snapshotLeaveYear = reportPeriod.mode === 'financial_year'
    ? reportPeriod.startYear
    : today.getUTCFullYear();
  const [employees, requests, snapshots, ledger] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, archivedAt: null, employmentStatus: { not: 'terminated' }, ...(filters.employeeId ? { id: filters.employeeId } : {}) },
      select: {
        id: true, tenantId: true, displayName: true, email: true, employeeCode: true,
        joinDate: true, employmentStatus: true, departmentId: true, officeId: true, office: true,
        department: { select: { name: true } }
      },
      orderBy: { displayName: 'asc' }
    }),
    prisma.leaveRequest.findMany({
      where: {
        tenantId,
        status: 'approved',
        startDate: { lte: financialYear?.endDate ?? today },
        ...(financialYear ? { endDate: { gte: financialYear.startDate } } : {})
      },
      select: {
        id: true, tenantId: true, employeeId: true, leaveType: true, startDate: true,
        endDate: true, halfDayPlacement: true, status: true
      }
    }),
    prisma.leaveBalanceSnapshot.findMany({
      where: { tenantId, leaveYear: snapshotLeaveYear },
      select: {
        employeeId: true, openingBalance: true, carryForward: true, accrued: true,
        correction: true, consumed: true, availablePaid: true,
        bucket: { select: { name: true, code: true } }
      }
    }),
    prisma.leaveBalanceLedger.findMany({
      where: {
        tenantId,
        createdAt: {
          ...(financialYear ? { gte: financialYear.startDate } : {}),
          lte: financialYear?.endDate ?? today
        }
      },
      select: {
        employeeId: true, entryType: true, amount: true, paidDays: true, lopDays: true,
        reason: true, createdAt: true,
        request: { select: { leaveType: true, startDate: true, endDate: true, status: true } }
      },
      orderBy: { createdAt: 'desc' }
    })
  ]);

  const rows = new Map(employees.map((employee) => [employee.id, {
    ...employee,
    months: [] as LeaveReportMonth[],
    transactions: [] as Array<{
      date: string; type: string; amount: number; paidDays: number; lopDays: number;
      reason: string | null;
      request: { leaveType: string; startDate: string; endDate: string; status: string } | null;
    }> ,
    hasUnsplitHistoricalAllocation: false,
    buckets: new Map<string, { name: string; code: string; entitlement: number; remaining: number }>(),
    entitlement: 0, used: 0, remaining: 0, ledgerNet: 0
  }]));

  const employeeRanges = new Map<string, { startDate: Date; endDate: Date }>();
  for (const row of rows.values()) {
    const startDate = financialYear?.startDate ?? row.joinDate;
    const endDate = financialYear?.endDate ?? today;
    if (!startDate || startDate > endDate) continue;
    employeeRanges.set(row.id, { startDate, endDate });
    row.months = buildMonthTimeline(startDate, endDate);
  }

  for (const snapshot of snapshots) {
    const row = rows.get(snapshot.employeeId);
    if (!row) continue;
    const entitlement = number(snapshot.openingBalance) + number(snapshot.carryForward) +
      number(snapshot.accrued) + number(snapshot.correction);
    row.entitlement += entitlement;
    row.used += number(snapshot.consumed);
    row.remaining += number(snapshot.availablePaid);
    if (snapshot.bucket) {
      const bucket = row.buckets.get(snapshot.bucket.code) ?? {
        name: snapshot.bucket.name, code: snapshot.bucket.code, entitlement: 0, remaining: 0
      };
      bucket.entitlement += entitlement;
      bucket.remaining += number(snapshot.availablePaid);
      row.buckets.set(bucket.code, bucket);
    }
  }

  for (const entry of ledger) {
    const row = rows.get(entry.employeeId);
    const range = employeeRanges.get(entry.employeeId);
    if (!row || !range || entry.createdAt < range.startDate || entry.createdAt > range.endDate) continue;
    row.ledgerNet += number(entry.amount);
    row.transactions.push({
      date: entry.createdAt.toISOString(), type: entry.entryType, amount: number(entry.amount),
      paidDays: number(entry.paidDays), lopDays: number(entry.lopDays), reason: entry.reason,
      request: entry.request ? {
        leaveType: entry.request.leaveType,
        startDate: entry.request.startDate.toISOString(),
        endDate: entry.request.endDate.toISOString(), status: entry.request.status
      } : null
    });
  }

  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const results = await Promise.all(requests.flatMap(async (request) => {
    const employee = employeeById.get(request.employeeId);
    const range = employee ? employeeRanges.get(employee.id) : null;
    if (!employee || !range || request.endDate < range.startDate || request.startDate > range.endDate) return [];
    return [{ request, result: await resolveApprovedLeaveDateDistribution({
      tenantId, employee, leaveRequest: request, range
    }) }];
  }));

  for (const { request, result } of results.flat()) {
    const row = rows.get(request.employeeId);
    if (!row) continue;
    if (result.status === 'unavailable') {
      const range = employeeRanges.get(request.employeeId);
      if (!range) continue;
      const firstDate = request.startDate < range.startDate ? range.startDate : request.startDate;
      const lastDate = request.endDate > range.endDate ? range.endDate : request.endDate;
      const firstMonthKey = monthKeyForDateKey(firstDate.toISOString());
      const lastMonthKey = monthKeyForDateKey(lastDate.toISOString());
      for (const month of row.months) {
        if (month.key >= firstMonthKey && month.key <= lastMonthKey) {
          month.breakdownStatus = 'unavailable';
          month.breakdownReason ??= result.reason;
        }
      }
      row.hasUnsplitHistoricalAllocation = true;
      continue;
    }
    for (const date of result.dates) {
      const month = row.months.find((currentMonth) => currentMonth.key === monthKeyForDateKey(date.dateKey));
      if (!month) continue;
      const bucket = paidLeaveBucket(date.leaveType);
      month.paidDays += date.paidFraction;
      month.lopDays += date.lopFraction;
      month.totalDays += date.paidFraction + date.lopFraction;
      if (bucket === 'cl') month.clDays += date.paidFraction;
      if (bucket === 'sl') month.slDays += date.paidFraction;
      if (bucket === 'pl') month.plDays += date.paidFraction;
      if (month.breakdownStatus !== 'unavailable') month.breakdownStatus = 'reconstructed';
    }
  }

  const search = filters.search?.trim().toLowerCase();
  return [...rows.values()]
    .filter((row) =>
      (!filters.employeeId || row.id === filters.employeeId) &&
      (!search || `${row.displayName} ${row.email} ${row.employeeCode ?? ''}`.toLowerCase().includes(search)) &&
      (!filters.department || row.department?.name === filters.department) &&
      (!filters.employmentStatus || row.employmentStatus === filters.employmentStatus)
    )
    .map((row) => ({
      ...row,
      buckets: [...row.buckets.values()].map((bucket) => ({
        ...bucket, entitlement: round(bucket.entitlement), remaining: round(bucket.remaining)
      })),
      entitlement: round(row.entitlement), used: round(row.used), remaining: round(row.remaining),
      ledgerNet: round(row.ledgerNet),
      months: row.months.map((month) => ({
        ...month,
        paidDays: round(month.paidDays), lopDays: round(month.lopDays),
        totalDays: round(month.totalDays), clDays: round(month.clDays),
        slDays: round(month.slDays), plDays: round(month.plDays)
      }))
    }));
};
