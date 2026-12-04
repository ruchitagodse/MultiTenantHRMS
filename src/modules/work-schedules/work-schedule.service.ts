import {
  Weekday,
  WorkScheduleLateMarkPenaltyMode,
  WorkScheduleStatus,
  WorkScheduleType
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { assertValidTimezone, normalizeTimezone } from '@/shared/config/timezones';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { withReportChangeFlag } from '@/modules/attendance/attendance-report-flag';

type WorkScheduleContext = TenantScopedSession | PlatformAdminSession;

const weekdayValues = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
] as const;

const weekdaySchema = z.enum(weekdayValues);
const scheduleTypeSchema = z.enum(['duration_based', 'clock_based']);

const dayInputSchema = z.object({
  dayOfWeek: weekdaySchema,
  enabled: z.boolean(),
  dailyMinutes: z.number().int().min(30).max(1440).optional().nullable(),
  fullDayMinimumMinutes: z.number().int().min(1).max(1440).optional().nullable(),
  halfDayMinimumMinutes: z.number().int().min(1).max(1440).optional().nullable(),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Start time must use HH:MM')
    .optional()
    .nullable(),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'End time must use HH:MM')
    .optional()
    .nullable()
});

const breakInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Break name is required')
    .max(80, 'Break name must be 80 characters or fewer'),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Break start time must use HH:MM'),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Break end time must use HH:MM'),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  sortOrder: z.number().int().min(0).optional(),
  autoApplyOnLogout: z.boolean().optional()
});

const occurrenceRuleInputSchema = z.object({
  dayOfWeek: weekdaySchema,
  occurrenceNumber: z.number().int().min(1).max(5),
  enabled: z.boolean()
});

const lateMarkPenaltyModeSchema = z.enum(['lop', 'lop_half_day']);

const createWorkScheduleSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Schedule name must be at least 2 characters')
    .max(120, 'Schedule name must be 120 characters or fewer'),
  effectiveFrom: z.string().datetime().or(z.string().date()),
  timezone: z.string().trim().min(2).max(120),
  standardHoursPerDayMinutes: z
    .number()
    .int()
    .min(30, 'Standard hours per day must be at least 30 minutes')
    .max(1440, 'Standard hours per day cannot exceed 24 hours'),
  fullDayMinimumMinutes: z.number().int().min(1).max(1440).optional(),
  halfDayMinimumMinutes: z.number().int().min(1).max(1440).optional(),
  scheduleType: scheduleTypeSchema,
  lateMarkEnabled: z.boolean().optional(),
  lateMarkGraceMinutes: z.number().int().min(0).max(1440).optional().nullable(),
  logoutGraceMinutes: z.number().int().min(0).max(1440).optional(),
  allowedLateMarksPerMonth: z.number().int().min(1).max(31).optional().nullable(),
  lateMarkPenaltyMode: lateMarkPenaltyModeSchema.optional().nullable(),
  isDefault: z.boolean().optional(),
  days: z
    .array(
      dayInputSchema.extend({
        breaks: z.array(breakInputSchema).optional()
      })
    )
    .length(7, 'All seven weekdays must be configured'),
  occurrenceRules: z.array(occurrenceRuleInputSchema).optional()
});

const updateWorkScheduleSchema = createWorkScheduleSchema
  .omit({ tenantId: true })
  .partial()
  .extend({
    scheduleId: z.string().min(1),
    tenantId: z.string().min(1)
  });

const weekdayLabels: Record<(typeof weekdayValues)[number], string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday'
};

const ensureTenantScope = (tenantId: string, ctx: WorkScheduleContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Work schedule');
  }
};

const ensureWorkScheduleAdmin = (ctx: WorkScheduleContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for work-schedule management');
  }
};

const normalizeName = (value: string) => value.trim();

const parseDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    throw new ValidationError('Effective-from date is invalid');
  }

  return date;
};

const parseTimeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map((part) => Number(part));
  return hours * 60 + minutes;
};

const formatMinutesAsHours = (minutes: number | null | undefined) => {
  if (!minutes) {
    return '0h 00m';
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${String(hours)}h ${String(remainingMinutes).padStart(2, '0')}m`;
};

const normalizeAttendanceThresholds = ({
  standardHoursPerDayMinutes,
  fullDayMinimumMinutes,
  halfDayMinimumMinutes
}: {
  standardHoursPerDayMinutes: number;
  fullDayMinimumMinutes?: number | null;
  halfDayMinimumMinutes?: number | null;
}) => {
  const normalizedFullDayMinimumMinutes =
    fullDayMinimumMinutes ?? Math.max(30, standardHoursPerDayMinutes - 60);
  const normalizedHalfDayMinimumMinutes =
    halfDayMinimumMinutes ?? Math.max(1, Math.round(standardHoursPerDayMinutes / 2));

  if (normalizedFullDayMinimumMinutes > standardHoursPerDayMinutes) {
    throw new ValidationError('Full-day minimum cannot exceed standard hours per day');
  }

  if (normalizedHalfDayMinimumMinutes >= normalizedFullDayMinimumMinutes) {
    throw new ValidationError('Half-day minimum must be less than full-day minimum');
  }

  return {
    fullDayMinimumMinutes: normalizedFullDayMinimumMinutes,
    halfDayMinimumMinutes: normalizedHalfDayMinimumMinutes
  };
};

const normalizeDayAttendanceThresholds = ({
  weekday,
  scheduledMinutes,
  fullDayMinimumMinutes,
  halfDayMinimumMinutes
}: {
  weekday: (typeof weekdayValues)[number];
  scheduledMinutes: number;
  fullDayMinimumMinutes?: number | null;
  halfDayMinimumMinutes?: number | null;
}) => {
  if (fullDayMinimumMinutes == null && halfDayMinimumMinutes == null) {
    return {
      inheritsScheduleThresholds: true,
      fullDayMinimumMinutes: null,
      halfDayMinimumMinutes: null
    };
  }

  if (fullDayMinimumMinutes == null || halfDayMinimumMinutes == null) {
    throw new ValidationError(
      `${weekdayLabels[weekday]} custom attendance thresholds require both full-day and half-day minimums`
    );
  }

  if (fullDayMinimumMinutes > scheduledMinutes) {
    throw new ValidationError(
      `${weekdayLabels[weekday]} full-day minimum cannot exceed scheduled working minutes`
    );
  }

  if (halfDayMinimumMinutes >= fullDayMinimumMinutes) {
    throw new ValidationError(
      `${weekdayLabels[weekday]} half-day minimum must be less than full-day minimum`
    );
  }

  return {
    inheritsScheduleThresholds: false,
    fullDayMinimumMinutes,
    halfDayMinimumMinutes
  };
};

const normalizeLateMarkPolicy = ({
  scheduleType,
  lateMarkEnabled,
  lateMarkGraceMinutes,
  allowedLateMarksPerMonth,
  lateMarkPenaltyMode
}: {
  scheduleType: z.infer<typeof scheduleTypeSchema>;
  lateMarkEnabled?: boolean;
  lateMarkGraceMinutes?: number | null;
  allowedLateMarksPerMonth?: number | null;
  lateMarkPenaltyMode?: z.infer<typeof lateMarkPenaltyModeSchema> | null;
}) => {
  if (!lateMarkEnabled) {
    return {
      lateMarkEnabled: false,
      lateMarkGraceMinutes: null,
      allowedLateMarksPerMonth: null,
      lateMarkPenaltyMode: null
    };
  }

  if (scheduleType !== 'clock_based') {
    throw new ValidationError('Late mark policy is supported only for clock-based schedules');
  }

  return {
    lateMarkEnabled: true,
    lateMarkGraceMinutes: lateMarkGraceMinutes ?? 30,
    allowedLateMarksPerMonth: allowedLateMarksPerMonth ?? 3,
    lateMarkPenaltyMode: (lateMarkPenaltyMode ?? 'lop') as WorkScheduleLateMarkPenaltyMode
  };
};

const normalizeOccurrenceRules = (
  occurrenceRules: z.infer<typeof occurrenceRuleInputSchema>[] | undefined
) => {
  if (!occurrenceRules?.length) {
    return [];
  }

  const uniqueKeys = new Set<string>();
  return occurrenceRules
    .map((rule) => ({
      dayOfWeek: rule.dayOfWeek as Weekday,
      occurrenceNumber: rule.occurrenceNumber,
      enabled: rule.enabled
    }))
    .sort((left, right) => left.occurrenceNumber - right.occurrenceNumber)
    .map((rule) => {
      if (rule.dayOfWeek !== 'saturday') {
        throw new ValidationError('Monthly occurrence rules are limited to Saturday in this pass');
      }

      const key = `${rule.dayOfWeek}:${String(rule.occurrenceNumber)}`;
      if (uniqueKeys.has(key)) {
        throw new ValidationError('Occurrence rules must be unique per weekday occurrence');
      }

      uniqueKeys.add(key);
      return rule;
    });
};

const assertSaturdayOccurrenceConsistency = ({
  normalizedDays,
  normalizedOccurrenceRules
}: {
  normalizedDays: ReturnType<typeof normalizeDays>;
  normalizedOccurrenceRules: ReturnType<typeof normalizeOccurrenceRules>;
}) => {
  const saturday = normalizedDays.find((day) => day.dayOfWeek === 'saturday');
  const hasEnabledSaturdayOccurrence = normalizedOccurrenceRules.some((rule) => rule.enabled);

  if (saturday && hasEnabledSaturdayOccurrence && !saturday.enabled) {
    throw new ValidationError(
      'Saturday must be enabled when Saturday occurrence rules include working Saturdays'
    );
  }
};

const deriveSaturdayPattern = (
  saturdayEnabled: boolean,
  occurrenceRules: Array<{ occurrenceNumber: number; enabled: boolean }>
) => {
  const enabledOccurrences = occurrenceRules
    .filter((rule) => rule.enabled)
    .map((rule) => rule.occurrenceNumber)
    .sort((a, b) => a - b)
    .join(',');
  const disabledOccurrences = occurrenceRules
    .filter((rule) => !rule.enabled)
    .map((rule) => rule.occurrenceNumber)
    .sort((a, b) => a - b)
    .join(',');

  if (!occurrenceRules.length) {
    return saturdayEnabled ? 'all_working' : 'all_off';
  }

  if (saturdayEnabled && disabledOccurrences === '2,4') {
    return 'first_third_fifth';
  }

  if (saturdayEnabled && enabledOccurrences === '2,4') {
    return 'second_fourth';
  }

  if (saturdayEnabled && enabledOccurrences === '2,4,5') {
    return 'second_fourth_fifth';
  }

  if (!saturdayEnabled && enabledOccurrences === '2,4') {
    return 'second_fourth';
  }

  if (!saturdayEnabled && enabledOccurrences === '2,4,5') {
    return 'second_fourth_fifth';
  }

  return 'custom';
};

const normalizeBreaks = (
  scheduleType: z.infer<typeof scheduleTypeSchema>,
  weekday: (typeof weekdayValues)[number],
  dayEnabled: boolean,
  dayStartTime: string | null,
  dayEndTime: string | null,
  breaks: z.infer<typeof breakInputSchema>[] | undefined
) => {
  if (!dayEnabled || !breaks?.length) {
    return [];
  }

  const dayStartMinutes = dayStartTime ? parseTimeToMinutes(dayStartTime) : null;
  const dayEndMinutes = dayEndTime ? parseTimeToMinutes(dayEndTime) : null;
  const normalizedBreaks = breaks
    .map((workBreak, index) => {
      const breakStartMinutes = parseTimeToMinutes(workBreak.startTime);
      const breakEndMinutes = parseTimeToMinutes(workBreak.endTime);

      if (breakEndMinutes <= breakStartMinutes) {
        throw new ValidationError(
          `${weekdayLabels[weekday]} break "${workBreak.name.trim()}" end time must be later than start time`
        );
      }

      if (
        scheduleType === 'clock_based' &&
        (dayStartMinutes === null ||
          dayEndMinutes === null ||
          breakStartMinutes < dayStartMinutes ||
          breakEndMinutes > dayEndMinutes)
      ) {
        throw new ValidationError(
          `${weekdayLabels[weekday]} break "${workBreak.name.trim()}" must stay inside working hours`
        );
      }

      const durationMinutes = breakEndMinutes - breakStartMinutes;
      if (workBreak.durationMinutes !== undefined && workBreak.durationMinutes !== durationMinutes) {
        throw new ValidationError(
          `${weekdayLabels[weekday]} break "${workBreak.name.trim()}" duration must match start and end time`
        );
      }

      return {
        name: workBreak.name.trim(),
        startTime: workBreak.startTime,
        endTime: workBreak.endTime,
        durationMinutes,
        sortOrder: workBreak.sortOrder ?? index,
        autoApplyOnLogout: workBreak.autoApplyOnLogout ?? true
      };
    })
    .sort((first, second) =>
      first.startTime === second.startTime
        ? first.endTime.localeCompare(second.endTime)
        : first.startTime.localeCompare(second.startTime)
    );

  for (let index = 1; index < normalizedBreaks.length; index += 1) {
    const previousBreakEnd = parseTimeToMinutes(normalizedBreaks[index - 1].endTime);
    const currentBreakStart = parseTimeToMinutes(normalizedBreaks[index].startTime);

    if (currentBreakStart < previousBreakEnd) {
      throw new ValidationError(`${weekdayLabels[weekday]} break rows must not overlap`);
    }
  }

  return normalizedBreaks.map((workBreak) => ({
    ...workBreak,
    sortOrder: workBreak.sortOrder
  }));
};

const normalizeDays = (
  scheduleType: z.infer<typeof scheduleTypeSchema>,
  days: Array<z.infer<typeof dayInputSchema> & { breaks?: z.infer<typeof breakInputSchema>[] }>
) => {
  const uniqueDays = new Set(days.map((day) => day.dayOfWeek));
  if (uniqueDays.size !== weekdayValues.length) {
    throw new ValidationError('Each weekday must appear exactly once');
  }

  const normalized = weekdayValues.map((weekday) => {
    const input = days.find((candidate) => candidate.dayOfWeek === weekday);
    if (!input) {
      throw new ValidationError(`Missing ${weekdayLabels[weekday]} configuration`);
    }

    if (!input.enabled) {
      return {
        dayOfWeek: weekday as Weekday,
        enabled: false,
        dailyMinutes: null,
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: null,
        halfDayMinimumMinutes: null,
        inheritsScheduleThresholds: true,
        breaks: []
      };
    }

    if (scheduleType === 'duration_based') {
      if (!input.dailyMinutes) {
        throw new ValidationError(
          `${weekdayLabels[weekday]} must define working minutes for duration-based schedules`
        );
      }

      const normalizedThresholds = normalizeDayAttendanceThresholds({
        weekday,
        scheduledMinutes: input.dailyMinutes,
        fullDayMinimumMinutes: input.fullDayMinimumMinutes,
        halfDayMinimumMinutes: input.halfDayMinimumMinutes
      });

      return {
        dayOfWeek: weekday as Weekday,
        enabled: true,
        dailyMinutes: input.dailyMinutes,
        startTime: null,
        endTime: null,
        fullDayMinimumMinutes: normalizedThresholds.fullDayMinimumMinutes,
        halfDayMinimumMinutes: normalizedThresholds.halfDayMinimumMinutes,
        inheritsScheduleThresholds: normalizedThresholds.inheritsScheduleThresholds,
        breaks: normalizeBreaks(scheduleType, weekday, true, null, null, input.breaks)
      };
    }

    if (!input.startTime || !input.endTime) {
      throw new ValidationError(
        `${weekdayLabels[weekday]} must define start and end time for clock-based schedules`
      );
    }

    const startMinutes = parseTimeToMinutes(input.startTime);
    const endMinutes = parseTimeToMinutes(input.endTime);

    if (endMinutes <= startMinutes) {
      throw new ValidationError(
        `${weekdayLabels[weekday]} end time must be later than start time`
      );
    }

    const normalizedBreaks = normalizeBreaks(
      scheduleType,
      weekday,
      true,
      input.startTime,
      input.endTime,
      input.breaks
    );
    const netDailyMinutes =
      endMinutes -
      startMinutes -
      normalizedBreaks.reduce((sum, workBreak) => sum + workBreak.durationMinutes, 0);

    if (netDailyMinutes < 30) {
      throw new ValidationError(
        `${weekdayLabels[weekday]} working time after breaks must be at least 30 minutes`
      );
    }

    const normalizedThresholds = normalizeDayAttendanceThresholds({
      weekday,
      scheduledMinutes: netDailyMinutes,
      fullDayMinimumMinutes: input.fullDayMinimumMinutes,
      halfDayMinimumMinutes: input.halfDayMinimumMinutes
    });

    return {
      dayOfWeek: weekday as Weekday,
      enabled: true,
      dailyMinutes: netDailyMinutes,
      startTime: input.startTime,
      endTime: input.endTime,
      fullDayMinimumMinutes: normalizedThresholds.fullDayMinimumMinutes,
      halfDayMinimumMinutes: normalizedThresholds.halfDayMinimumMinutes,
      inheritsScheduleThresholds: normalizedThresholds.inheritsScheduleThresholds,
      breaks: normalizedBreaks
    };
  });

  if (!normalized.some((day) => day.enabled)) {
    throw new ValidationError('At least one working day must be enabled');
  }

  return normalized;
};

const ensureUniqueScheduleName = async (
  tenantId: string,
  name: string,
  scheduleId?: string
) => {
  const duplicate = await prisma.workSchedule.findFirst({
    where: {
      tenantId,
      id: scheduleId ? { not: scheduleId } : undefined,
      name: {
        equals: name,
        mode: 'insensitive'
      }
    }
  });

  if (duplicate) {
    throw new ConflictError('Work schedule name already exists for this tenant');
  }
};

const createScheduleDaysPayload = ({
  normalizedDays,
  normalizedOccurrenceRules
}: {
  normalizedDays: ReturnType<typeof normalizeDays>;
  normalizedOccurrenceRules: ReturnType<typeof normalizeOccurrenceRules>;
}) => ({
  create: normalizedDays.map((day) => ({
    dayOfWeek: day.dayOfWeek,
    enabled: day.enabled,
    dailyMinutes: day.dailyMinutes,
    startTime: day.startTime,
    endTime: day.endTime,
    fullDayMinimumMinutes: day.fullDayMinimumMinutes,
    halfDayMinimumMinutes: day.halfDayMinimumMinutes,
    occurrences:
      day.dayOfWeek === 'saturday'
        ? {
            create: normalizedOccurrenceRules.map((rule) => ({
              occurrenceNumber: rule.occurrenceNumber,
              enabled: rule.enabled
            }))
          }
        : undefined,
    breaks: {
      create: day.breaks.map((workBreak) => ({
        name: workBreak.name,
        startTime: workBreak.startTime,
        endTime: workBreak.endTime,
        durationMinutes: workBreak.durationMinutes,
        sortOrder: workBreak.sortOrder,
        autoApplyOnLogout: workBreak.autoApplyOnLogout
      }))
    }
  }))
});

export const formatWorkSchedule = (
  schedule: {
    id: string;
    tenantId: string;
    name: string;
    effectiveFrom: Date;
    timezone: string;
    standardHoursPerDayMinutes: number;
    fullDayMinimumMinutes: number;
    halfDayMinimumMinutes: number;
    scheduleType: WorkScheduleType;
    lateMarkEnabled: boolean;
    lateMarkGraceMinutes: number | null;
    logoutGraceMinutes: number;
    allowedLateMarksPerMonth: number | null;
    lateMarkPenaltyMode: WorkScheduleLateMarkPenaltyMode | null;
    isDefault: boolean;
    status: WorkScheduleStatus;
    createdAt: Date;
    updatedAt: Date;
    days: Array<{
      id: string;
      dayOfWeek: Weekday;
      enabled: boolean;
      dailyMinutes: number | null;
      startTime: string | null;
      endTime: string | null;
      fullDayMinimumMinutes: number | null;
      halfDayMinimumMinutes: number | null;
      occurrences: Array<{
        id: string;
        occurrenceNumber: number;
        enabled: boolean;
      }>;
      breaks?: Array<{
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        durationMinutes: number;
        sortOrder: number;
        autoApplyOnLogout: boolean;
      }>;
    }>;
  }
) => {
  const orderedDays = weekdayValues.map((weekday) => {
    const day = schedule.days.find((currentDay) => currentDay.dayOfWeek === weekday);
    if (!day) {
      throw new ValidationError(`Work schedule is missing ${weekdayLabels[weekday]} configuration`);
    }

    return day;
  });
  const saturday = orderedDays.find((day) => day.dayOfWeek === 'saturday');
  const totalWeeklyMinutes = orderedDays.reduce(
    (sum, day) => sum + (day.enabled ? day.dailyMinutes ?? 0 : 0),
    0
  );
  const occurrenceRules = orderedDays.flatMap((day) =>
    day.occurrences.map((occurrence) => ({
      id: occurrence.id,
      dayOfWeek: day.dayOfWeek,
      label: `${weekdayLabels[day.dayOfWeek]} ${String(occurrence.occurrenceNumber)}`,
      occurrenceNumber: occurrence.occurrenceNumber,
      enabled: occurrence.enabled
    }))
  );

  return {
    id: schedule.id,
    tenantId: schedule.tenantId,
    name: schedule.name,
    effectiveFrom: schedule.effectiveFrom.toISOString(),
    timezone: normalizeTimezone(schedule.timezone),
    standardHoursPerDayMinutes: schedule.standardHoursPerDayMinutes,
    standardHoursPerDayLabel: formatMinutesAsHours(schedule.standardHoursPerDayMinutes),
    fullDayMinimumMinutes: schedule.fullDayMinimumMinutes,
    fullDayMinimumLabel: formatMinutesAsHours(schedule.fullDayMinimumMinutes),
    halfDayMinimumMinutes: schedule.halfDayMinimumMinutes,
    halfDayMinimumLabel: formatMinutesAsHours(schedule.halfDayMinimumMinutes),
    scheduleType: schedule.scheduleType,
    lateMarkEnabled: schedule.lateMarkEnabled,
    lateMarkGraceMinutes: schedule.lateMarkGraceMinutes,
    logoutGraceMinutes: schedule.logoutGraceMinutes,
    allowedLateMarksPerMonth: schedule.allowedLateMarksPerMonth,
    lateMarkPenaltyMode: schedule.lateMarkPenaltyMode,
    isDefault: schedule.isDefault,
    status: schedule.status,
    activeDayCount: orderedDays.filter((day) => day.enabled).length,
    totalWeeklyMinutes,
    totalWeeklyHoursLabel: formatMinutesAsHours(totalWeeklyMinutes),
    saturdayPattern: saturday
      ? deriveSaturdayPattern(saturday.enabled, saturday.occurrences)
      : 'all_off',
    occurrenceRules,
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
    days: orderedDays.map((day) => ({
      id: day.id,
      dayOfWeek: day.dayOfWeek,
      label: weekdayLabels[day.dayOfWeek],
      enabled: day.enabled,
      dailyMinutes: day.dailyMinutes,
      dailyHoursLabel: formatMinutesAsHours(day.dailyMinutes),
      startTime: day.startTime,
      endTime: day.endTime,
      fullDayMinimumMinutes: day.fullDayMinimumMinutes,
      fullDayMinimumLabel:
        day.fullDayMinimumMinutes === null ? null : formatMinutesAsHours(day.fullDayMinimumMinutes),
      halfDayMinimumMinutes: day.halfDayMinimumMinutes,
      halfDayMinimumLabel:
        day.halfDayMinimumMinutes === null ? null : formatMinutesAsHours(day.halfDayMinimumMinutes),
      inheritsScheduleThresholds: day.fullDayMinimumMinutes === null && day.halfDayMinimumMinutes === null,
      resolvedFullDayMinimumMinutes:
        day.fullDayMinimumMinutes ?? schedule.fullDayMinimumMinutes,
      resolvedFullDayMinimumLabel: formatMinutesAsHours(
        day.fullDayMinimumMinutes ?? schedule.fullDayMinimumMinutes
      ),
      resolvedHalfDayMinimumMinutes:
        day.halfDayMinimumMinutes ?? schedule.halfDayMinimumMinutes,
      resolvedHalfDayMinimumLabel: formatMinutesAsHours(
        day.halfDayMinimumMinutes ?? schedule.halfDayMinimumMinutes
      ),
      breaks: (day.breaks ?? [])
        .sort((first, second) => first.sortOrder - second.sortOrder)
        .map((workBreak) => ({
          id: workBreak.id,
          name: workBreak.name,
          startTime: workBreak.startTime,
          endTime: workBreak.endTime,
          durationMinutes: workBreak.durationMinutes,
          durationLabel: formatMinutesAsHours(workBreak.durationMinutes),
          sortOrder: workBreak.sortOrder,
          autoApplyOnLogout: workBreak.autoApplyOnLogout
        }))
    }))
  };
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'work-schedules',
    auditEvent: true,
    message,
    ...payload
  });
};

export const listWorkSchedules = async (tenantId: string, ctx: WorkScheduleContext) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const schedules = await prisma.workSchedule.findMany({
    where: {
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    },
    orderBy: [{ isDefault: 'desc' }, { status: 'asc' }, { name: 'asc' }]
  });

  return schedules.map(formatWorkSchedule);
};

export const getWorkScheduleById = async (
  scheduleId: string,
  tenantId: string,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const schedule = await prisma.workSchedule.findFirst({
    where: {
      id: scheduleId,
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  if (!schedule) {
    throw new NotFoundError('Work schedule', scheduleId);
  }

  return formatWorkSchedule(schedule);
};

const createWorkScheduleBase = async (
  input: z.input<typeof createWorkScheduleSchema>,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createWorkScheduleSchema.parse(input);
  const normalizedName = normalizeName(parsedInput.name);
  const normalizedDays = normalizeDays(parsedInput.scheduleType, parsedInput.days);
  const normalizedOccurrenceRules = normalizeOccurrenceRules(parsedInput.occurrenceRules);
  assertSaturdayOccurrenceConsistency({
    normalizedDays,
    normalizedOccurrenceRules
  });
  const normalizedTimezone = normalizeTimezone(parsedInput.timezone);
  assertValidTimezone(normalizedTimezone);
  const normalizedThresholds = normalizeAttendanceThresholds({
    standardHoursPerDayMinutes: parsedInput.standardHoursPerDayMinutes,
    fullDayMinimumMinutes: parsedInput.fullDayMinimumMinutes,
    halfDayMinimumMinutes: parsedInput.halfDayMinimumMinutes
  });
  const normalizedLateMarkPolicy = normalizeLateMarkPolicy({
    scheduleType: parsedInput.scheduleType,
    lateMarkEnabled: parsedInput.lateMarkEnabled,
    lateMarkGraceMinutes: parsedInput.lateMarkGraceMinutes,
    allowedLateMarksPerMonth: parsedInput.allowedLateMarksPerMonth,
    lateMarkPenaltyMode: parsedInput.lateMarkPenaltyMode
  });
  await ensureUniqueScheduleName(parsedInput.tenantId, normalizedName);

  const schedule = await prisma.$transaction(async (transaction) => {
    if (parsedInput.isDefault) {
      await transaction.workSchedule.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          isDefault: true
        },
        data: {
          isDefault: false
        }
      });
    }

    return transaction.workSchedule.create({
      data: {
        tenantId: parsedInput.tenantId,
        name: normalizedName,
        effectiveFrom: parseDate(parsedInput.effectiveFrom),
        timezone: normalizedTimezone,
        standardHoursPerDayMinutes: parsedInput.standardHoursPerDayMinutes,
        fullDayMinimumMinutes: normalizedThresholds.fullDayMinimumMinutes,
        halfDayMinimumMinutes: normalizedThresholds.halfDayMinimumMinutes,
        scheduleType: parsedInput.scheduleType,
        lateMarkEnabled: normalizedLateMarkPolicy.lateMarkEnabled,
        lateMarkGraceMinutes: normalizedLateMarkPolicy.lateMarkGraceMinutes,
        allowedLateMarksPerMonth: normalizedLateMarkPolicy.allowedLateMarksPerMonth,
        lateMarkPenaltyMode: normalizedLateMarkPolicy.lateMarkPenaltyMode,
        logoutGraceMinutes: parsedInput.logoutGraceMinutes ?? 15,
        isDefault: parsedInput.isDefault ?? false,
        days: createScheduleDaysPayload({
          normalizedDays,
          normalizedOccurrenceRules
        })
      },
      include: {
        days: {
          include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
          }
        }
      }
    });
  });

  logAuditEvent('Work schedule created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    workScheduleId: schedule.id
  });

  return formatWorkSchedule(schedule);
};

const updateWorkScheduleBase = async (
  input: z.input<typeof updateWorkScheduleSchema>,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateWorkScheduleSchema.parse(input);
  const existing = await prisma.workSchedule.findFirst({
    where: {
      id: parsedInput.scheduleId,
      tenantId: parsedInput.tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', parsedInput.scheduleId);
  }

  const nextName =
    parsedInput.name === undefined ? existing.name : normalizeName(parsedInput.name);
  const nextScheduleType = parsedInput.scheduleType ?? existing.scheduleType;
  const nextStandardHoursPerDayMinutes =
    parsedInput.standardHoursPerDayMinutes ?? existing.standardHoursPerDayMinutes;
  const normalizedThresholds = normalizeAttendanceThresholds({
    standardHoursPerDayMinutes: nextStandardHoursPerDayMinutes,
    fullDayMinimumMinutes: parsedInput.fullDayMinimumMinutes ?? existing.fullDayMinimumMinutes,
    halfDayMinimumMinutes: parsedInput.halfDayMinimumMinutes ?? existing.halfDayMinimumMinutes
  });
  const normalizedLateMarkPolicy = normalizeLateMarkPolicy({
    scheduleType: nextScheduleType,
    lateMarkEnabled: parsedInput.lateMarkEnabled ?? existing.lateMarkEnabled,
    lateMarkGraceMinutes:
      parsedInput.lateMarkGraceMinutes === undefined
        ? existing.lateMarkGraceMinutes
        : parsedInput.lateMarkGraceMinutes,
    allowedLateMarksPerMonth:
      parsedInput.allowedLateMarksPerMonth === undefined
        ? existing.allowedLateMarksPerMonth
        : parsedInput.allowedLateMarksPerMonth,
    lateMarkPenaltyMode:
      parsedInput.lateMarkPenaltyMode === undefined
        ? existing.lateMarkPenaltyMode
        : parsedInput.lateMarkPenaltyMode
  });
  const nextLogoutGraceMinutes = parsedInput.logoutGraceMinutes ?? existing.logoutGraceMinutes;
  const normalizedDays =
    parsedInput.days === undefined
      ? normalizeDays(
          nextScheduleType,
          existing.days.map((day) => ({
            dayOfWeek: day.dayOfWeek,
            enabled: day.enabled,
              dailyMinutes: day.dailyMinutes,
              startTime: day.startTime,
              endTime: day.endTime,
              fullDayMinimumMinutes: day.fullDayMinimumMinutes,
              halfDayMinimumMinutes: day.halfDayMinimumMinutes,
              breaks: day.breaks.map((workBreak) => ({
                name: workBreak.name,
                startTime: workBreak.startTime,
              endTime: workBreak.endTime,
              durationMinutes: workBreak.durationMinutes,
              sortOrder: workBreak.sortOrder,
              autoApplyOnLogout: workBreak.autoApplyOnLogout
            }))
          }))
        )
      : normalizeDays(nextScheduleType, parsedInput.days);
  const normalizedOccurrenceRules =
    parsedInput.occurrenceRules === undefined
      ? existing.days.flatMap((day) =>
          day.occurrences.map((occurrence) => ({
            dayOfWeek: day.dayOfWeek,
            occurrenceNumber: occurrence.occurrenceNumber,
            enabled: occurrence.enabled
          }))
        )
      : normalizeOccurrenceRules(parsedInput.occurrenceRules);
  if (parsedInput.days !== undefined || parsedInput.occurrenceRules !== undefined) {
    assertSaturdayOccurrenceConsistency({
      normalizedDays,
      normalizedOccurrenceRules
    });
  }
  const nextTimezone =
    parsedInput.timezone === undefined
      ? existing.timezone
      : normalizeTimezone(parsedInput.timezone);
  assertValidTimezone(nextTimezone);

  await ensureUniqueScheduleName(parsedInput.tenantId, nextName, existing.id);

  const schedule = await prisma.$transaction(async (transaction) => {
    const nextIsDefault = parsedInput.isDefault ?? existing.isDefault;
    if (nextIsDefault) {
      await transaction.workSchedule.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          id: {
            not: existing.id
          },
          isDefault: true
        },
        data: {
          isDefault: false
        }
      });
    }

    await transaction.workScheduleDay.deleteMany({
      where: {
        workScheduleId: existing.id
      }
    });

    return transaction.workSchedule.update({
      where: {
        id: existing.id
      },
      data: {
        name: nextName,
        effectiveFrom:
          parsedInput.effectiveFrom === undefined
            ? existing.effectiveFrom
            : parseDate(parsedInput.effectiveFrom),
        timezone: nextTimezone,
        standardHoursPerDayMinutes: nextStandardHoursPerDayMinutes,
        fullDayMinimumMinutes: normalizedThresholds.fullDayMinimumMinutes,
        halfDayMinimumMinutes: normalizedThresholds.halfDayMinimumMinutes,
        scheduleType: nextScheduleType,
        lateMarkEnabled: normalizedLateMarkPolicy.lateMarkEnabled,
        lateMarkGraceMinutes: normalizedLateMarkPolicy.lateMarkGraceMinutes,
        allowedLateMarksPerMonth: normalizedLateMarkPolicy.allowedLateMarksPerMonth,
        lateMarkPenaltyMode: normalizedLateMarkPolicy.lateMarkPenaltyMode,
        logoutGraceMinutes: nextLogoutGraceMinutes,
        isDefault: nextIsDefault,
        days: createScheduleDaysPayload({
          normalizedDays,
          normalizedOccurrenceRules
        })
      },
      include: {
        days: {
          include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
          }
        }
      }
    });
  });

  logAuditEvent('Work schedule updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    workScheduleId: existing.id
  });

  return formatWorkSchedule(schedule);
};

const archiveWorkScheduleBase = async (
  scheduleId: string,
  tenantId: string,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const existing = await prisma.workSchedule.findFirst({
    where: {
      id: scheduleId,
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', scheduleId);
  }

  if (existing.status === 'archived') {
    throw new ConflictError('Work schedule is already archived');
  }

  const schedule = await prisma.workSchedule.update({
    where: {
      id: existing.id
    },
    data: {
      status: 'archived',
      isDefault: false
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  logAuditEvent('Work schedule archived', {
    actorUserId: ctx.userId,
    tenantId,
    workScheduleId: existing.id
  });

  return formatWorkSchedule(schedule);
};

const restoreWorkScheduleBase = async (
  scheduleId: string,
  tenantId: string,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const existing = await prisma.workSchedule.findFirst({
    where: {
      id: scheduleId,
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', scheduleId);
  }

  if (existing.status === 'active') {
    throw new ConflictError('Work schedule is already active');
  }

  const schedule = await prisma.workSchedule.update({
    where: {
      id: existing.id
    },
    data: {
      status: 'active'
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  logAuditEvent('Work schedule restored', {
    actorUserId: ctx.userId,
    tenantId,
    workScheduleId: existing.id
  });

  return formatWorkSchedule(schedule);
};

const setDefaultWorkScheduleBase = async (
  scheduleId: string,
  tenantId: string,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const existing = await prisma.workSchedule.findFirst({
    where: {
      id: scheduleId,
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', scheduleId);
  }

  if (existing.status !== 'active') {
    throw new ConflictError('Only active work schedules can become the default');
  }

  const schedule = await prisma.$transaction(async (transaction) => {
    await transaction.workSchedule.updateMany({
      where: {
        tenantId,
        isDefault: true
      },
      data: {
        isDefault: false
      }
    });

    return transaction.workSchedule.update({
      where: {
        id: existing.id
      },
      data: {
        isDefault: true
      },
      include: {
        days: {
          include: {
          occurrences: true,
          breaks: {
            orderBy: {
              sortOrder: 'asc'
            }
          }
          }
        }
      }
    });
  });

  logAuditEvent('Work schedule default changed', {
    actorUserId: ctx.userId,
    tenantId,
    workScheduleId: existing.id
  });

  return formatWorkSchedule(schedule);
};

export const workScheduleUtils = {
  normalizeDays,
  normalizeOccurrenceRules,
  assertSaturdayOccurrenceConsistency,
  deriveSaturdayPattern,
  normalizeLateMarkPolicy,
  formatMinutesAsHours,
  createScheduleDaysPayload
};

// Work schedules define working days, thresholds and late-mark rules, so changing one marks every open
// saved attendance report as changed.
export const createWorkSchedule = withReportChangeFlag(
  createWorkScheduleBase,
  (args) => ({ tenantId: args[0].tenantId, kind: 'all' }) as const
);

export const updateWorkSchedule = withReportChangeFlag(
  updateWorkScheduleBase,
  (args) => ({ tenantId: args[0].tenantId, kind: 'all' }) as const
);

export const archiveWorkSchedule = withReportChangeFlag(
  archiveWorkScheduleBase,
  (args) => ({ tenantId: args[1], kind: 'all' }) as const
);

export const restoreWorkSchedule = withReportChangeFlag(
  restoreWorkScheduleBase,
  (args) => ({ tenantId: args[1], kind: 'all' }) as const
);

export const setDefaultWorkSchedule = withReportChangeFlag(
  setDefaultWorkScheduleBase,
  (args) => ({ tenantId: args[1], kind: 'all' }) as const
);
