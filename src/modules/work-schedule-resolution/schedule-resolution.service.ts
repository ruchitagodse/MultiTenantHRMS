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

export const resolveMonthScheduleContextMap = async (
  employee: EmployeeScheduleResolutionSubject,
  monthCursorStart: Date,
  monthCursorEnd: Date,
  monthQueryStart: Date,
  monthQueryEnd: Date
): Promise<Map<string, ResolvedMonthScheduleContext>> => {
  const [office, assignmentRows, defaultSchedule] = await Promise.all([
    measureAsync('attendance.ess.month.office', () => getEmployeeOffice(employee), {
      tenantId: employee.tenantId,
      employeeId: employee.id
    }),
    measureAsync(
      'attendance.ess.month.assignments',
      () =>
        prisma.workScheduleAssignment.findMany({
          where: {
            tenantId: employee.tenantId,
            AND: [
              {
                OR: [
                  { assigneeType: 'employee', assigneeId: employee.id },
                  ...(employee.departmentId
                    ? [{ assigneeType: 'department' as const, assigneeId: employee.departmentId }]
                    : []),
                  ...(employee.officeId || employee.office ? [{ assigneeType: 'office' as const }] : []),
                  { assigneeType: 'tenant', assigneeId: null }
                ]
              },
              { effectiveFrom: { lte: monthQueryEnd } },
              { OR: [{ effectiveTo: null }, { effectiveTo: { gte: monthQueryStart } }] }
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
        tenantId: employee.tenantId,
        employeeId: employee.id,
        monthQueryStart: monthQueryStart.toISOString(),
        monthQueryEnd: monthQueryEnd.toISOString()
      }
    ),
    measureAsync(
      'attendance.ess.month.defaultSchedule',
      () =>
        prisma.workSchedule.findFirst({
          where: { tenantId: employee.tenantId, isDefault: true, status: 'active' },
          include: {
            days: {
              include: {
                occurrences: true,
                breaks: { orderBy: { sortOrder: 'asc' } }
              }
            }
          }
        }),
      { tenantId: employee.tenantId, employeeId: employee.id }
    )
  ]);

  const officeId = office?.id ?? null;
  const layers = buildScheduleResolutionLayers(employee, officeId);
  const assignments = assignmentRows
    .filter((assignment) => assignment.assigneeType !== 'office' || assignment.assigneeId === officeId)
    .map((assignment) => ({
      id: assignment.id,
      assigneeType: assignment.assigneeType,
      assigneeId: assignment.assigneeId,
      effectiveFrom: assignment.effectiveFrom,
      effectiveTo: assignment.effectiveTo,
      workSchedule: formatWorkSchedule(assignment.workSchedule)
    })) satisfies ResolvedMonthScheduleAssignment[];

  const fallbackResolution: WorkScheduleResolutionSnapshot | null = defaultSchedule
    ? {
        source: 'tenant',
        sourceLabel: 'Tenant default schedule',
        assignmentId: null,
        effectiveFrom: defaultSchedule.effectiveFrom.toISOString(),
        effectiveTo: null,
        workSchedule: formatWorkSchedule(defaultSchedule)
      }
    : null;

  const scheduleContextByDateKey = new Map<string, ResolvedMonthScheduleContext>();
  for (let cursor = monthCursorStart; cursor <= monthCursorEnd; cursor = addUtcDays(cursor, 1)) {
    const businessDateKey = getBusinessDateKey(cursor, 'UTC');
    const resolution = resolveScheduleResolutionForDate({
      targetDate: cursor,
      layers,
      assignments,
      fallbackResolution
    });

    if (!resolution) {
      throw new ValidationError('No resolved work schedule is available for this employee and date');
    }

    scheduleContextByDateKey.set(businessDateKey, {
      resolution,
      scheduleDay: getScheduleDaySnapshot(resolution, businessDateKey),
      holidayLookupKey: businessDateKey
    });
  }

  return scheduleContextByDateKey;
};
