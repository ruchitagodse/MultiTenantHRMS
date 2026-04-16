import { Weekday, WorkScheduleStatus, WorkScheduleType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';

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

const createWorkScheduleSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Schedule name must be at least 2 characters')
    .max(120, 'Schedule name must be 120 characters or fewer'),
  effectiveFrom: z.string().datetime().or(z.string().date()),
  standardHoursPerDayMinutes: z
    .number()
    .int()
    .min(30, 'Standard hours per day must be at least 30 minutes')
    .max(1440, 'Standard hours per day cannot exceed 24 hours'),
  scheduleType: scheduleTypeSchema,
  isDefault: z.boolean().optional(),
  days: z.array(dayInputSchema).length(7, 'All seven weekdays must be configured')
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
  return `${hours}h ${remainingMinutes.toString().padStart(2, '0')}m`;
};

const normalizeDays = (
  scheduleType: z.infer<typeof scheduleTypeSchema>,
  days: z.infer<typeof dayInputSchema>[]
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
        endTime: null
      };
    }

    if (scheduleType === 'duration_based') {
      if (!input.dailyMinutes) {
        throw new ValidationError(
          `${weekdayLabels[weekday]} must define working minutes for duration-based schedules`
        );
      }

      return {
        dayOfWeek: weekday as Weekday,
        enabled: true,
        dailyMinutes: input.dailyMinutes,
        startTime: null,
        endTime: null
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

    return {
      dayOfWeek: weekday as Weekday,
      enabled: true,
      dailyMinutes: endMinutes - startMinutes,
      startTime: input.startTime,
      endTime: input.endTime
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

const formatWorkSchedule = (
  schedule: {
    id: string;
    tenantId: string;
    name: string;
    effectiveFrom: Date;
    standardHoursPerDayMinutes: number;
    scheduleType: WorkScheduleType;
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
    }>;
  }
) => {
  const orderedDays = weekdayValues.map((weekday) =>
    schedule.days.find((day) => day.dayOfWeek === weekday)!
  );
  const totalWeeklyMinutes = orderedDays.reduce(
    (sum, day) => sum + (day.enabled ? day.dailyMinutes ?? 0 : 0),
    0
  );

  return {
    id: schedule.id,
    tenantId: schedule.tenantId,
    name: schedule.name,
    effectiveFrom: schedule.effectiveFrom.toISOString(),
    standardHoursPerDayMinutes: schedule.standardHoursPerDayMinutes,
    standardHoursPerDayLabel: formatMinutesAsHours(schedule.standardHoursPerDayMinutes),
    scheduleType: schedule.scheduleType,
    isDefault: schedule.isDefault,
    status: schedule.status,
    activeDayCount: orderedDays.filter((day) => day.enabled).length,
    totalWeeklyMinutes,
    totalWeeklyHoursLabel: formatMinutesAsHours(totalWeeklyMinutes),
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
      endTime: day.endTime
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
      days: true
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
      days: true
    }
  });

  if (!schedule) {
    throw new NotFoundError('Work schedule', scheduleId);
  }

  return formatWorkSchedule(schedule);
};

export const createWorkSchedule = async (
  input: z.input<typeof createWorkScheduleSchema>,
  ctx: WorkScheduleContext
) => {
  ensureWorkScheduleAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createWorkScheduleSchema.parse(input);
  const normalizedName = normalizeName(parsedInput.name);
  const normalizedDays = normalizeDays(parsedInput.scheduleType, parsedInput.days);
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
        standardHoursPerDayMinutes: parsedInput.standardHoursPerDayMinutes,
        scheduleType: parsedInput.scheduleType,
        isDefault: parsedInput.isDefault ?? false,
        days: {
          create: normalizedDays
        }
      },
      include: {
        days: true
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

export const updateWorkSchedule = async (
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
      days: true
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', parsedInput.scheduleId);
  }

  const nextName =
    parsedInput.name === undefined ? existing.name : normalizeName(parsedInput.name);
  const nextScheduleType = parsedInput.scheduleType ?? existing.scheduleType;
  const nextDays =
    parsedInput.days === undefined
      ? existing.days.map((day) => ({
          dayOfWeek: day.dayOfWeek,
          enabled: day.enabled,
          dailyMinutes: day.dailyMinutes,
          startTime: day.startTime,
          endTime: day.endTime
        }))
      : normalizeDays(nextScheduleType, parsedInput.days);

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
        standardHoursPerDayMinutes:
          parsedInput.standardHoursPerDayMinutes ?? existing.standardHoursPerDayMinutes,
        scheduleType: nextScheduleType,
        isDefault: nextIsDefault,
        days: {
          create: nextDays
        }
      },
      include: {
        days: true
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

export const archiveWorkSchedule = async (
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
      days: true
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule', scheduleId);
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
      days: true
    }
  });

  logAuditEvent('Work schedule archived', {
    actorUserId: ctx.userId,
    tenantId,
    workScheduleId: existing.id
  });

  return formatWorkSchedule(schedule);
};

export const setDefaultWorkSchedule = async (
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
      days: true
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
        days: true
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
  formatMinutesAsHours
};
