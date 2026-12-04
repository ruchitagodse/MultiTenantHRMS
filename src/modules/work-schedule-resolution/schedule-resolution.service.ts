import { WorkScheduleAssigneeType } from '@prisma/client';
import { cache } from 'react';
import { formatWorkSchedule } from '@/modules/work-schedules';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { measureAsync } from '@/shared/perf/timing';
import {
  addUtcDays,
  getBusinessDateKey,
  parseBusinessDateKey
} from './business-date';

export type WorkScheduleResolutionSnapshot = {
  source: WorkScheduleAssigneeType;
  sourceLabel: string;
  assignmentId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  workSchedule: {
    id: string;
    tenantId: string;
    name: string;
    effectiveFrom: string;
    timezone: string;
    standardHoursPerDayMinutes: number;
    standardHoursPerDayLabel: string;
    fullDayMinimumMinutes: number;
    fullDayMinimumLabel: string;
    halfDayMinimumMinutes: number;
    halfDayMinimumLabel: string;
    scheduleType: 'duration_based' | 'clock_based';
    lateMarkEnabled: boolean;
    lateMarkGraceMinutes: number | null;
    logoutGraceMinutes: number;
    allowedLateMarksPerMonth: number | null;
    lateMarkPenaltyMode: 'lop' | 'lop_half_day' | null;
    isDefault: boolean;
    status: 'active' | 'archived';
    activeDayCount: number;
    totalWeeklyMinutes: number;
    totalWeeklyHoursLabel: string;
    saturdayPattern: string;
    occurrenceRules: Array<{
      id: string;
      dayOfWeek: string;
      label: string;
      occurrenceNumber: number;
      enabled: boolean;
    }>;
    createdAt: string;
    updatedAt: string;
    days: Array<{
      id: string;
      dayOfWeek: string;
      label: string;
      enabled: boolean;
      dailyMinutes: number | null;
      dailyHoursLabel: string;
      startTime: string | null;
      endTime: string | null;
      fullDayMinimumMinutes: number | null;
      fullDayMinimumLabel: string | null;
      halfDayMinimumMinutes: number | null;
      halfDayMinimumLabel: string | null;
      inheritsScheduleThresholds: boolean;
      resolvedFullDayMinimumMinutes: number;
      resolvedFullDayMinimumLabel: string;
      resolvedHalfDayMinimumMinutes: number;
      resolvedHalfDayMinimumLabel: string;
      breaks?: Array<{
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        durationMinutes: number;
        durationLabel: string;
        sortOrder: number;
        autoApplyOnLogout: boolean;
      }>;
    }>;
  };
};

export type EmployeeScheduleResolutionSubject = {
  id: string;
  tenantId: string;
  departmentId: string | null;
  officeId: string | null;
  office: string | null;
};

export type ResolvedMonthScheduleAssignment = {
  id: string;
  assigneeType: WorkScheduleAssigneeType;
  assigneeId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  workSchedule: WorkScheduleResolutionSnapshot['workSchedule'];
};

export type ScheduleResolutionLayer = {
  assigneeType: WorkScheduleAssigneeType;
  assigneeId: string | null;
  label: string;
};

const weekdayOrder = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday'
] as const;

export const formatMinutesAsHours = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${String(hours)}h ${remainder.toString().padStart(2, '0')}m`;
};

export const getWeekdayFromBusinessDateKey = (businessDateKey: string) => {
  const { year, month, day } = parseBusinessDateKey(businessDateKey);
  const weekdayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekdayOrder[weekdayIndex];
};

export const getOccurrenceNumberInMonth = (businessDateKey: string) => {
  const { day } = parseBusinessDateKey(businessDateKey);
  return Math.floor((day - 1) / 7) + 1;
};

export const getScheduleDaySnapshot = (
  resolution: WorkScheduleResolutionSnapshot,
  businessDateKey: string
) => {
  const weekday = getWeekdayFromBusinessDateKey(businessDateKey);
  const weekdayConfig = resolution.workSchedule.days.find(
    (day) => day.dayOfWeek === weekday
  );

  if (!weekdayConfig) {
    return {
      weekday,
      label: weekday,
      enabled: false,
      dailyMinutes: 0,
      dailyHoursLabel: '0h 00m',
      startTime: null,
      endTime: null,
      fullDayMinimumMinutes: null,
      fullDayMinimumLabel: null,
      halfDayMinimumMinutes: null,
      halfDayMinimumLabel: null,
      inheritsScheduleThresholds: true,
      resolvedFullDayMinimumMinutes: resolution.workSchedule.fullDayMinimumMinutes,
      resolvedFullDayMinimumLabel: resolution.workSchedule.fullDayMinimumLabel,
      resolvedHalfDayMinimumMinutes: resolution.workSchedule.halfDayMinimumMinutes,
      resolvedHalfDayMinimumLabel: resolution.workSchedule.halfDayMinimumLabel,
      occurrenceNumber: null,
      breaks: []
    };
  }

  const occurrenceNumber =
    weekday === 'saturday' ? getOccurrenceNumberInMonth(businessDateKey) : null;
  const occurrenceRule =
    weekday === 'saturday'
      ? resolution.workSchedule.occurrenceRules.find(
          (rule) => rule.dayOfWeek === 'saturday' && rule.occurrenceNumber === occurrenceNumber
        )
      : null;
  const enabled =
    weekday === 'saturday' && occurrenceNumber
      ? resolution.workSchedule.saturdayPattern === 'second_fourth'
        ? occurrenceNumber === 2 || occurrenceNumber === 4
        : resolution.workSchedule.saturdayPattern === 'second_fourth_fifth'
          ? occurrenceNumber === 2 || occurrenceNumber === 4 || occurrenceNumber === 5
          : occurrenceRule
            ? occurrenceRule.enabled
            : weekdayConfig.enabled
      : occurrenceRule
        ? occurrenceRule.enabled
        : weekdayConfig.enabled;
  const dailyMinutes = enabled ? weekdayConfig.dailyMinutes ?? 0 : 0;

  return {
    weekday,
    label: weekdayConfig.label,
    enabled,
    dailyMinutes,
    dailyHoursLabel: formatMinutesAsHours(dailyMinutes),
    startTime: enabled ? weekdayConfig.startTime : null,
    endTime: enabled ? weekdayConfig.endTime : null,
    fullDayMinimumMinutes: weekdayConfig.fullDayMinimumMinutes,
    fullDayMinimumLabel: weekdayConfig.fullDayMinimumLabel,
    halfDayMinimumMinutes: weekdayConfig.halfDayMinimumMinutes,
    halfDayMinimumLabel: weekdayConfig.halfDayMinimumLabel,
    inheritsScheduleThresholds: weekdayConfig.inheritsScheduleThresholds,
    resolvedFullDayMinimumMinutes: weekdayConfig.resolvedFullDayMinimumMinutes,
    resolvedFullDayMinimumLabel: weekdayConfig.resolvedFullDayMinimumLabel,
    resolvedHalfDayMinimumMinutes: weekdayConfig.resolvedHalfDayMinimumMinutes,
    resolvedHalfDayMinimumLabel: weekdayConfig.resolvedHalfDayMinimumLabel,
    occurrenceNumber,
    breaks: enabled ? weekdayConfig.breaks ?? [] : []
  };
};

const getEmployeeOfficeByIdCached = cache(async (tenantId: string, officeId: string) =>
  prisma.office.findFirst({
    where: { tenantId, id: officeId },
    select: { id: true, name: true }
  })
);

const getEmployeeOfficeByNameCached = cache(async (tenantId: string, officeName: string) =>
  prisma.office.findFirst({
    where: { tenantId, name: { equals: officeName, mode: 'insensitive' } },
    select: { id: true, name: true }
  })
);

export const getEmployeeOffice = async (employee: EmployeeScheduleResolutionSubject) =>
  employee.officeId
    ? getEmployeeOfficeByIdCached(employee.tenantId, employee.officeId)
    : employee.office
      ? getEmployeeOfficeByNameCached(employee.tenantId, employee.office)
      : null;

export const buildScheduleResolutionLayers = (
  employee: EmployeeScheduleResolutionSubject,
  officeId: string | null
): ScheduleResolutionLayer[] => [
  { assigneeType: 'employee', assigneeId: employee.id, label: 'Employee override' },
  {
    assigneeType: 'department',
    assigneeId: employee.departmentId,
    label: 'Department assignment'
  },
  { assigneeType: 'office', assigneeId: officeId, label: 'Office assignment' },
  { assigneeType: 'tenant', assigneeId: null, label: 'Tenant default schedule' }
];

export const getFormattedWorkSchedule = async (
  tenantId: string,
  workScheduleId: string
): Promise<WorkScheduleResolutionSnapshot['workSchedule']> => {
  const schedule = await prisma.workSchedule.findFirst({
    where: { id: workScheduleId, tenantId, status: 'active' },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: { orderBy: { sortOrder: 'asc' } }
        }
      }
    }
  });

  if (!schedule) {
    throw new NotFoundError('Work schedule', workScheduleId);
  }

  return formatWorkSchedule(schedule);
};

export const resolveScheduleResolutionForDate = ({
  targetDate,
  layers,
  assignments,
  fallbackResolution
}: {
  targetDate: Date;
  layers: ScheduleResolutionLayer[];
  assignments: ResolvedMonthScheduleAssignment[];
  fallbackResolution: WorkScheduleResolutionSnapshot | null;
}) => {
  for (const layer of layers) {
    if (layer.assigneeType !== 'tenant' && !layer.assigneeId) {
      continue;
    }

    const assignment = assignments.find(
      (currentAssignment) =>
        currentAssignment.assigneeType === layer.assigneeType &&
        currentAssignment.assigneeId === layer.assigneeId &&
        currentAssignment.effectiveFrom <= targetDate &&
        (!currentAssignment.effectiveTo || currentAssignment.effectiveTo >= targetDate)
    );

    if (assignment) {
      return {
        source: layer.assigneeType,
        sourceLabel: layer.label,
        assignmentId: assignment.id,
        effectiveFrom: assignment.effectiveFrom.toISOString(),
        effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
        workSchedule: assignment.workSchedule
      } satisfies WorkScheduleResolutionSnapshot;
    }
  }

  return fallbackResolution;
};

export type ResolvedMonthScheduleContext = {
  resolution: WorkScheduleResolutionSnapshot;
  scheduleDay: ReturnType<typeof getScheduleDaySnapshot>;
  holidayLookupKey: string;
};

export type MonthScheduleResolutionRequest = {
  employee: EmployeeScheduleResolutionSubject;
  monthCursorStart: Date;
  monthCursorEnd: Date;
  monthQueryStart: Date;
  monthQueryEnd: Date;
};

export type MonthScheduleResolutionOutcome =
  | { ok: true; contexts: Map<string, ResolvedMonthScheduleContext> }
  | { ok: false; error: Error };

const loadOfficeIdsByEmployeeId = async (
  tenantId: string,
  employees: EmployeeScheduleResolutionSubject[]
): Promise<Map<string, string | null>> => {
  const officeIdByEmployeeId = new Map<string, string | null>();

  if (employees.length === 1) {
    // Keep the per-request cached lookup for the single-employee (ESS) path.
    const [employee] = employees;
    const office = await measureAsync(
      'attendance.ess.month.office',
      () => getEmployeeOffice(employee),
      { tenantId, employeeId: employee.id }
    );
    officeIdByEmployeeId.set(employee.id, office?.id ?? null);
    return officeIdByEmployeeId;
  }

  const officeIds = new Set<string>();
  const officeNames = new Map<string, string>();
  for (const employee of employees) {
    if (employee.officeId) {
      officeIds.add(employee.officeId);
    } else if (employee.office) {
      officeNames.set(employee.office.toLowerCase(), employee.office);
    }
  }

  const officeConditions = [
    ...(officeIds.size > 0 ? [{ id: { in: Array.from(officeIds) } }] : []),
    ...Array.from(officeNames.values()).map((name) => ({
      name: { equals: name, mode: 'insensitive' as const }
    }))
  ];
  const offices =
    officeConditions.length > 0
      ? await measureAsync(
          'attendance.ess.month.office',
          () =>
            prisma.office.findMany({
              where: { tenantId, OR: officeConditions },
              select: { id: true, name: true }
            }),
          { tenantId, employeeCount: employees.length }
        )
      : [];
  const officeById = new Map(offices.map((office) => [office.id, office]));
  const officeByLowerName = new Map<string, { id: string; name: string }>();
  for (const office of offices) {
    const key = office.name.toLowerCase();
    if (!officeByLowerName.has(key)) {
      officeByLowerName.set(key, office);
    }
  }

  for (const employee of employees) {
    const office = employee.officeId
      ? officeById.get(employee.officeId)
      : employee.office
        ? officeByLowerName.get(employee.office.toLowerCase())
        : undefined;
    officeIdByEmployeeId.set(employee.id, office?.id ?? null);
  }

  return officeIdByEmployeeId;
};

/**
 * Resolves per-date schedule contexts for many employees with a constant number of
 * queries (offices, assignments, default schedule) instead of three per employee.
 * Results are aligned with `requests`. A request whose employee has no resolvable
 * schedule yields `{ ok: false }` so callers decide whether to fail or skip.
 */
export const resolveMonthScheduleContextMapsBatch = async (
  tenantId: string,
  requests: MonthScheduleResolutionRequest[]
): Promise<MonthScheduleResolutionOutcome[]> => {
  if (requests.length === 0) {
    return [];
  }

  const employeesById = new Map<string, EmployeeScheduleResolutionSubject>();
  let queryStart = requests[0].monthQueryStart;
  let queryEnd = requests[0].monthQueryEnd;
  for (const request of requests) {
    employeesById.set(request.employee.id, request.employee);
    if (request.monthQueryStart < queryStart) queryStart = request.monthQueryStart;
    if (request.monthQueryEnd > queryEnd) queryEnd = request.monthQueryEnd;
  }
  const employees = Array.from(employeesById.values());
  const departmentIds = Array.from(
    new Set(
      employees
        .map((employee) => employee.departmentId)
        .filter((departmentId): departmentId is string => Boolean(departmentId))
    )
  );
  const needsOfficeAssignments = employees.some((employee) =>
    Boolean(employee.officeId || employee.office)
  );

  const [officeIdByEmployeeId, assignmentRows, defaultSchedule] = await Promise.all([
    loadOfficeIdsByEmployeeId(tenantId, employees),
    measureAsync(
      'attendance.ess.month.assignments',
      () =>
        prisma.workScheduleAssignment.findMany({
          where: {
            tenantId,
            AND: [
              {
                OR: [
                  { assigneeType: 'employee', assigneeId: { in: employees.map((employee) => employee.id) } },
                  ...(departmentIds.length > 0
                    ? [{ assigneeType: 'department' as const, assigneeId: { in: departmentIds } }]
                    : []),
                  ...(needsOfficeAssignments ? [{ assigneeType: 'office' as const }] : []),
                  { assigneeType: 'tenant', assigneeId: null }
                ]
              },
              { effectiveFrom: { lte: queryEnd } },
              { OR: [{ effectiveTo: null }, { effectiveTo: { gte: queryStart } }] }
            ],
            workSchedule: { status: 'active' }
          },
          include: {
            workSchedule: {
              include: {
                days: {
                  include: {
                    occurrences: true,
                    breaks: { orderBy: { sortOrder: 'asc' } }
                  }
                }
              }
            }
          },
          orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
        }),
      {
        tenantId,
        employeeCount: employees.length,
        monthQueryStart: queryStart.toISOString(),
        monthQueryEnd: queryEnd.toISOString()
      }
    ),
    measureAsync(
      'attendance.ess.month.defaultSchedule',
      () =>
        prisma.workSchedule.findFirst({
          where: { tenantId, isDefault: true, status: 'active' },
          include: {
            days: {
              include: {
                occurrences: true,
                breaks: { orderBy: { sortOrder: 'asc' } }
              }
            }
          }
        }),
      { tenantId, employeeCount: employees.length }
    )
  ]);

  // Format every schedule once instead of once per employee per assignment.
  const formattedScheduleById = new Map<string, ReturnType<typeof formatWorkSchedule>>();
  const formatScheduleOnce = (schedule: Parameters<typeof formatWorkSchedule>[0]) => {
    const cached = formattedScheduleById.get(schedule.id);
    if (cached) {
      return cached;
    }

    const formatted = formatWorkSchedule(schedule);
    formattedScheduleById.set(schedule.id, formatted);
    return formatted;
  };

  // Rows arrive ordered (effectiveFrom desc, createdAt desc); grouping keeps that order
  // inside each layer, which is all resolveScheduleResolutionForDate relies on.
  const assignmentsByLayerKey = new Map<string, ResolvedMonthScheduleAssignment[]>();
  for (const row of assignmentRows) {
    const key = `${row.assigneeType}:${row.assigneeId ?? ''}`;
    const group = assignmentsByLayerKey.get(key) ?? [];
    group.push({
      id: row.id,
      assigneeType: row.assigneeType,
      assigneeId: row.assigneeId,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      workSchedule: formatScheduleOnce(row.workSchedule)
    });
    assignmentsByLayerKey.set(key, group);
  }

  const fallbackResolution: WorkScheduleResolutionSnapshot | null = defaultSchedule
    ? {
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        assignmentId: null,
        effectiveFrom: defaultSchedule.effectiveFrom.toISOString(),
        effectiveTo: null,
        workSchedule: formatScheduleOnce(defaultSchedule)
      }
    : null;

  return requests.map((request): MonthScheduleResolutionOutcome => {
    try {
      const { employee } = request;
      const officeId = officeIdByEmployeeId.get(employee.id) ?? null;
      const hasOfficeReference = Boolean(employee.officeId || employee.office);
      const layers = buildScheduleResolutionLayers(employee, officeId);
      const assignments = [
        ...(assignmentsByLayerKey.get(`employee:${employee.id}`) ?? []),
        ...(employee.departmentId
          ? (assignmentsByLayerKey.get(`department:${employee.departmentId}`) ?? [])
          : []),
        ...(hasOfficeReference ? (assignmentsByLayerKey.get(`office:${officeId ?? ''}`) ?? []) : []),
        ...(assignmentsByLayerKey.get('tenant:') ?? [])
      ];

      const contexts = new Map<string, ResolvedMonthScheduleContext>();
      for (
        let cursor = request.monthCursorStart;
        cursor <= request.monthCursorEnd;
        cursor = addUtcDays(cursor, 1)
      ) {
        const businessDateKey = getBusinessDateKey(cursor, 'UTC');
        const resolution = resolveScheduleResolutionForDate({
          targetDate: cursor,
          layers,
          assignments,
          fallbackResolution
        });

        if (!resolution) {
          throw new ValidationError(
            'No resolved work schedule is available for this employee and date'
          );
        }

        contexts.set(businessDateKey, {
          resolution,
          scheduleDay: getScheduleDaySnapshot(resolution, businessDateKey),
          holidayLookupKey: businessDateKey
        });
      }

      return { ok: true, contexts };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
    }
  });
};

export const resolveMonthScheduleContextMap = async (
  employee: EmployeeScheduleResolutionSubject,
  monthCursorStart: Date,
  monthCursorEnd: Date,
  monthQueryStart: Date,
  monthQueryEnd: Date
): Promise<Map<string, ResolvedMonthScheduleContext>> => {
  const [outcome] = await resolveMonthScheduleContextMapsBatch(employee.tenantId, [
    { employee, monthCursorStart, monthCursorEnd, monthQueryStart, monthQueryEnd }
  ]);

  if (!outcome.ok) {
    throw outcome.error;
  }

  return outcome.contexts;
};
