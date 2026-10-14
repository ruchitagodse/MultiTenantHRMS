import { resolveApprovedLeaveDateDistribution } from '@/modules/leave-distribution/approved-leave-date-distribution.service';
import { prisma } from '@/shared/db/prisma';

const number = (value: { toNumber(): number } | number) =>
  typeof value === 'number' ? value : value.toNumber();
const round = (value: number) => Number(value.toFixed(2));
const monthIndexForDateKey = (dateKey: string) => Number(dateKey.slice(5, 7)) - 1;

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

export type LeaveReportFilters = {
  search?: string;
  department?: string;
  employmentStatus?: string;
};

export const getTenantAnnualLeaveReport = async (
  tenantId: string,
  year: number,
  filters: LeaveReportFilters = {}
) => {
  const rangeStart = new Date(Date.UTC(year, 0, 1, 12));
  const rangeEnd = new Date(Date.UTC(year, 11, 31, 12));
  const [employees, requests, snapshots, ledger] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, archivedAt: null, employmentStatus: { not: 'terminated' } },
      select: {
        id: true, tenantId: true, displayName: true, email: true, employeeCode: true,
        joinDate: true, employmentStatus: true, departmentId: true, officeId: true, office: true,
        department: { select: { name: true } }
      },
      orderBy: { displayName: 'asc' }
    }),
    prisma.leaveRequest.findMany({
      where: {
        tenantId, status: 'approved', startDate: { lte: rangeEnd }, endDate: { gte: rangeStart }
      },
      select: {
        id: true, tenantId: true, employeeId: true, leaveType: true, startDate: true,
        endDate: true, halfDayPlacement: true, status: true
      }
    }),
    prisma.leaveBalanceSnapshot.findMany({
      where: { tenantId, leaveYear: year },
      select: {
        employeeId: true, openingBalance: true, carryForward: true, accrued: true,
        correction: true, consumed: true, availablePaid: true,
        bucket: { select: { name: true, code: true } }
      }
    }),
    prisma.leaveBalanceLedger.findMany({
      where: { tenantId, leaveYear: year },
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
    months: Array.from({ length: 12 }, emptyMonth),
    transactions: [] as Array<{
      date: string; type: string; amount: number; paidDays: number; lopDays: number;
      reason: string | null;
      request: { leaveType: string; startDate: string; endDate: string; status: string } | null;
    }> ,
    hasUnsplitHistoricalAllocation: false,
    buckets: new Map<string, { name: string; code: string; entitlement: number; remaining: number }>(),
    entitlement: 0, used: 0, remaining: 0, ledgerNet: 0
  }]));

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
    if (!row) continue;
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
    if (!employee) return [];
    return [{ request, result: await resolveApprovedLeaveDateDistribution({
      tenantId, employee, leaveRequest: request, range: { startDate: rangeStart, endDate: rangeEnd }
    }) }];
  }));

  for (const { request, result } of results.flat()) {
    const row = rows.get(request.employeeId);
    if (!row) continue;
    if (result.status === 'unavailable') {
      const firstMonth = request.startDate.getUTCFullYear() === year ? request.startDate.getUTCMonth() : 0;
      const lastMonth = request.endDate.getUTCFullYear() === year ? request.endDate.getUTCMonth() : 11;
      for (let index = Math.max(0, firstMonth); index <= Math.min(11, lastMonth); index += 1) {
        row.months[index].breakdownStatus = 'unavailable';
        row.months[index].breakdownReason ??= result.reason;
      }
      row.hasUnsplitHistoricalAllocation = true;
      continue;
    }
    for (const date of result.dates) {
      const month = row.months[monthIndexForDateKey(date.dateKey)];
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
