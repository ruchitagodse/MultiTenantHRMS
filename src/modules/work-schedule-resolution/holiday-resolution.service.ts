import { HolidayScope, HolidayType } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { measureAsync } from '@/shared/perf/timing';
import { addUtcDays, buildBusinessDateKeysInRange, getBusinessDateKey } from './business-date';

export type HolidayResolutionEmployee = {
  tenantId: string;
  departmentId: string | null;
};

export type HolidaySnapshot = {
  id: string;
  tenantId: string;
  name: string;
  holidayDate: Date;
  holidayDateKey: string;
  scope: HolidayScope;
  holidayType: HolidayType;
  departmentId: string | null;
  departmentName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type HolidayWithDepartment = Omit<HolidaySnapshot, 'holidayDateKey' | 'departmentName'> & {
  department: { id: string; name: string } | null;
};

export const buildHolidaySnapshot = (
  holiday: HolidayWithDepartment,
  timeZone = 'UTC'
): HolidaySnapshot => ({
  id: holiday.id,
  tenantId: holiday.tenantId,
  name: holiday.name,
  holidayDate: holiday.holidayDate,
  holidayDateKey: getBusinessDateKey(holiday.holidayDate, timeZone),
  scope: holiday.scope,
  holidayType: holiday.holidayType,
  departmentId: holiday.departmentId,
  departmentName: holiday.department?.name ?? null,
  createdAt: holiday.createdAt,
  updatedAt: holiday.updatedAt
});

export const buildHolidayLookupMap = (
  holidays: HolidaySnapshot[],
  departmentId: string | null
) => {
  const tenantHolidayByKey = new Map<string, HolidaySnapshot>();
  const departmentHolidayByKey = new Map<string, HolidaySnapshot>();

  for (const holiday of holidays) {
    if (holiday.scope === 'department' && departmentId && holiday.departmentId === departmentId) {
      departmentHolidayByKey.set(holiday.holidayDateKey, holiday);
      continue;
    }

    if (holiday.scope === 'tenant') {
      tenantHolidayByKey.set(holiday.holidayDateKey, holiday);
    }
  }

  const mergedHolidayByKey = new Map(tenantHolidayByKey);
  for (const [holidayDateKey, holiday] of departmentHolidayByKey) {
    mergedHolidayByKey.set(holidayDateKey, holiday);
  }

  return mergedHolidayByKey;
};

export type HolidayRangeRequest = {
  departmentId: string | null;
  start: Date;
  end: Date;
};

/**
 * Batched equivalent of resolveMonthHolidayLookupMap: one timezone lookup and one
 * holiday query for many (department, date range) requests. Results are aligned
 * with `requests` and match what the per-request function would return.
 */
export const resolveHolidayLookupMapsForRanges = async (
  tenantId: string,
  requests: HolidayRangeRequest[]
): Promise<Array<Map<string, HolidaySnapshot>>> => {
  if (requests.length === 0) {
    return [];
  }

  let rangeStart = requests[0].start;
  let rangeEnd = requests[0].end;
  const departmentIds = new Set<string>();
  for (const request of requests) {
    if (request.start < rangeStart) rangeStart = request.start;
    if (request.end > rangeEnd) rangeEnd = request.end;
    if (request.departmentId) departmentIds.add(request.departmentId);
  }

  const tenantTimezone =
    (
      await prisma.tenantSettings.findUnique({
        where: { tenantId },
        select: { defaultTimezone: true }
      })
    )?.defaultTimezone ?? 'Asia/Calcutta';
  const holidays = await measureAsync(
    'attendance.ess.month.holidays',
    () =>
      prisma.holiday.findMany({
        where: {
          tenantId,
          holidayDate: { gte: addUtcDays(rangeStart, -1), lte: addUtcDays(rangeEnd, 1) },
          OR: [
            { scope: 'tenant', departmentId: null },
            ...(departmentIds.size > 0
              ? [{ scope: 'department' as const, departmentId: { in: Array.from(departmentIds) } }]
              : [])
          ]
        },
        include: { department: { select: { id: true, name: true } } },
        orderBy: [{ holidayDate: 'asc' }, { scope: 'asc' }]
      }),
    {
      tenantId,
      requestCount: requests.length,
      monthQueryStart: rangeStart.toISOString(),
      monthQueryEnd: rangeEnd.toISOString()
    }
  );
  const snapshots = holidays.map((holiday) => buildHolidaySnapshot(holiday, tenantTimezone));

  return requests.map((request) => {
    const businessDateKeys = new Set(buildBusinessDateKeysInRange(request.start, request.end));

    return buildHolidayLookupMap(
      snapshots.filter((holiday) => businessDateKeys.has(holiday.holidayDateKey)),
      request.departmentId
    );
  });
};

export const resolveMonthHolidayLookupMap = async (
  employee: HolidayResolutionEmployee,
  monthQueryStart: Date,
  monthQueryEnd: Date
) => {
  const tenantTimezone =
    (
      await prisma.tenantSettings.findUnique({
        where: { tenantId: employee.tenantId },
        select: { defaultTimezone: true }
      })
    )?.defaultTimezone ?? 'Asia/Calcutta';
  const monthBusinessDateKeys = new Set(
    buildBusinessDateKeysInRange(monthQueryStart, monthQueryEnd)
  );
  const holidayQueryStart = addUtcDays(monthQueryStart, -1);
  const holidayQueryEnd = addUtcDays(monthQueryEnd, 1);
  const holidays = await measureAsync(
    'attendance.ess.month.holidays',
    () =>
      prisma.holiday.findMany({
        where: {
          tenantId: employee.tenantId,
          holidayDate: { gte: holidayQueryStart, lte: holidayQueryEnd },
          OR: [
            { scope: 'tenant', departmentId: null },
            ...(employee.departmentId
              ? [{ scope: 'department' as const, departmentId: employee.departmentId }]
              : [])
          ]
        },
        include: { department: { select: { id: true, name: true } } },
        orderBy: [{ holidayDate: 'asc' }, { scope: 'asc' }]
      }),
    {
      tenantId: employee.tenantId,
      monthQueryStart: monthQueryStart.toISOString(),
      monthQueryEnd: monthQueryEnd.toISOString()
    }
  );

  return buildHolidayLookupMap(
    holidays
      .map((holiday) => buildHolidaySnapshot(holiday, tenantTimezone))
      .filter((holiday) => monthBusinessDateKeys.has(holiday.holidayDateKey)),
    employee.departmentId
  );
};
