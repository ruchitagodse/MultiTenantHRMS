import { HolidayScope, HolidayType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { measureAsync } from '@/shared/perf/timing';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { markAttendanceReportChanged, withReportChangeFlag } from '@/modules/attendance/attendance-report-flag';

const createHolidaySchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Holiday name must be at least 2 characters')
    .max(120, 'Holiday name must be 120 characters or fewer'),
  holidayDate: z.string().trim().min(10, 'Holiday date is required'),
  scope: z.nativeEnum(HolidayScope),
  holidayType: z.literal(HolidayType.compulsory),
  departmentId: z.string().trim().optional().nullable()
});

const updateHolidaySchema = z.object({
  holidayId: z.string().min(1),
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Holiday name must be at least 2 characters')
    .max(120, 'Holiday name must be 120 characters or fewer')
    .optional(),
  holidayDate: z.string().trim().min(10, 'Holiday date is required').optional(),
  scope: z.nativeEnum(HolidayScope).optional(),
  holidayType: z.literal(HolidayType.compulsory).optional(),
  departmentId: z.string().trim().optional().nullable()
});

type HolidayContext = TenantScopedSession | PlatformAdminSession;

const ensureTenantScope = (tenantId: string, ctx: HolidayContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Holiday');
  }
};

const ensureHolidayAdmin = (ctx: HolidayContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for holiday management');
  }
};

const normalizeName = (value: string) => value.trim();

const normalizeBusinessDateInput = (value: string) => {
  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Holiday date must be valid');
  }

  return {
    date: parsed,
    key: trimmed.slice(0, 10)
  };
};

const getBusinessDateKey = (value: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(value);

const getUtcRangeForBusinessDateKey = (dateKey: string) => {
  const start = new Date(`${dateKey}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
};

const formatHoliday = (holiday: {
  id: string;
  tenantId: string;
  name: string;
  holidayDate: Date;
  scope: HolidayScope;
  holidayType: HolidayType;
  departmentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  department?: { id: string; name: string } | null;
}) => ({
  id: holiday.id,
  tenantId: holiday.tenantId,
  name: holiday.name,
  holidayDate: holiday.holidayDate,
  holidayDateKey: holiday.holidayDate.toISOString().slice(0, 10),
  scope: holiday.scope,
  holidayType: holiday.holidayType,
  departmentId: holiday.departmentId,
  departmentName: holiday.department?.name ?? null,
  createdAt: holiday.createdAt,
  updatedAt: holiday.updatedAt
});

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'holidays',
    auditEvent: true,
    message,
    ...payload
  });
};

const assertDepartmentScopeInput = async (
  tenantId: string,
  scope: HolidayScope,
  departmentId: string | null | undefined
) => {
  if (scope === 'tenant') {
    return null;
  }

  if (!departmentId) {
    throw new ValidationError('Department is required for department-scoped holidays');
  }

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId,
      status: 'active'
    }
  });

  if (!department) {
    throw new ValidationError('Department-scoped holiday requires an active department');
  }

  return department;
};

const ensureUniqueHoliday = async (
  tenantId: string,
  holidayDate: Date,
  scope: HolidayScope,
  departmentId?: string | null,
  holidayId?: string
) => {
  const whereBase = {
    tenantId,
    id: holidayId ? { not: holidayId } : undefined,
    holidayDate,
    scope
  };

  const duplicate = await prisma.holiday.findFirst({
    where:
      scope === 'tenant'
        ? {
            ...whereBase,
            departmentId: null
          }
        : {
            ...whereBase,
            departmentId: departmentId ?? undefined
          }
  });

  if (duplicate) {
    throw new ConflictError(
      scope === 'tenant'
        ? 'A tenant-wide holiday already exists for this date'
        : 'A department-scoped holiday already exists for this department on this date'
    );
  }
};

export const listHolidays = async (tenantId: string, ctx: HolidayContext) => {
  ensureHolidayAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const [holidays, departments] = await Promise.all([
    prisma.holiday.findMany({
      where: {
        tenantId
      },
      include: {
        department: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: [{ holidayDate: 'asc' }, { scope: 'asc' }, { name: 'asc' }]
    }),
    prisma.department.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      select: {
        id: true,
        name: true
      },
      orderBy: {
        name: 'asc'
      }
    })
  ]);

  return {
    holidays: holidays.map(formatHoliday),
    departments
  };
};

export const getHolidayById = async (
  holidayId: string,
  tenantId: string,
  ctx: HolidayContext
) => {
  ensureHolidayAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const holiday = await prisma.holiday.findFirst({
    where: {
      id: holidayId,
      tenantId
    },
    include: {
      department: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  if (!holiday) {
    throw new NotFoundError('Holiday', holidayId);
  }

  return formatHoliday(holiday);
};

const createHolidayBase = async (
  input: z.input<typeof createHolidaySchema>,
  ctx: HolidayContext
) => {
  ensureHolidayAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createHolidaySchema.parse(input);
  const normalizedName = normalizeName(parsedInput.name);
  const { date: holidayDate } = normalizeBusinessDateInput(parsedInput.holidayDate);
  const department = await assertDepartmentScopeInput(
    parsedInput.tenantId,
    parsedInput.scope,
    parsedInput.departmentId
  );

  await ensureUniqueHoliday(
    parsedInput.tenantId,
    holidayDate,
    parsedInput.scope,
    department?.id ?? null
  );

  const holiday = await prisma.holiday.create({
    data: {
      tenantId: parsedInput.tenantId,
      name: normalizedName,
      holidayDate,
      scope: parsedInput.scope,
      holidayType: HolidayType.compulsory,
      departmentId: department?.id ?? null
    },
    include: {
      department: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  logAuditEvent('Holiday created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    holidayId: holiday.id
  });

  return formatHoliday(holiday);
};

const updateHolidayBase = async (
  input: z.input<typeof updateHolidaySchema>,
  ctx: HolidayContext
) => {
  ensureHolidayAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateHolidaySchema.parse(input);
  const existingHoliday = await prisma.holiday.findFirst({
    where: {
      id: parsedInput.holidayId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existingHoliday) {
    throw new NotFoundError('Holiday', parsedInput.holidayId);
  }

  const scope = parsedInput.scope ?? existingHoliday.scope;
  const holidayType = HolidayType.compulsory;
  const normalizedName =
    parsedInput.name === undefined ? existingHoliday.name : normalizeName(parsedInput.name);
  const holidayDate =
    parsedInput.holidayDate === undefined
      ? existingHoliday.holidayDate
      : normalizeBusinessDateInput(parsedInput.holidayDate).date;
  const department = await assertDepartmentScopeInput(
    parsedInput.tenantId,
    scope,
    parsedInput.departmentId === undefined ? existingHoliday.departmentId : parsedInput.departmentId
  );

  await ensureUniqueHoliday(
    parsedInput.tenantId,
    holidayDate,
    scope,
    department?.id ?? null,
    existingHoliday.id
  );

  const updatedHoliday = await prisma.holiday.update({
    where: {
      id: existingHoliday.id
    },
    data: {
      name: normalizedName,
      holidayDate,
      scope,
      holidayType,
      departmentId: department?.id ?? null
    },
    include: {
      department: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  logAuditEvent('Holiday updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    holidayId: existingHoliday.id
  });

  return formatHoliday(updatedHoliday);
};

const deleteHolidayBase = async (
  holidayId: string,
  tenantId: string,
  ctx: HolidayContext
) => {
  ensureHolidayAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const holiday = await prisma.holiday.findFirst({
    where: {
      id: holidayId,
      tenantId
    },
    include: {
      department: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  if (!holiday) {
    throw new NotFoundError('Holiday', holidayId);
  }

  await prisma.holiday.delete({
    where: {
      id: holiday.id
    }
  });

  logAuditEvent('Holiday deleted', {
    actorUserId: ctx.userId,
    tenantId,
    holidayId: holiday.id
  });

  return formatHoliday(holiday);
};

export const resolveHolidayForDepartment = async (
  departmentId: string | null,
  targetDate: Date,
  ctx: { tenantId: string; timeZone?: string }
) => {
  const timeZone =
    ctx.timeZone ??
    (
      await prisma.tenantSettings.findUnique({
        where: {
          tenantId: ctx.tenantId
        },
        select: {
          defaultTimezone: true
        }
      })
    )?.defaultTimezone ??
    'Asia/Calcutta';

  const businessDateKey = getBusinessDateKey(targetDate, timeZone);
  const { start, end } = getUtcRangeForBusinessDateKey(businessDateKey);

  if (departmentId) {
    const departmentHoliday = await measureAsync(
      'holidays.resolve.department',
      () =>
        prisma.holiday.findFirst({
          where: {
            tenantId: ctx.tenantId,
            departmentId,
            scope: 'department',
            holidayDate: {
              gte: start,
              lt: end
            }
          },
          include: {
            department: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }),
      {
        tenantId: ctx.tenantId,
        departmentId,
        businessDateKey
      }
    );

    if (departmentHoliday) {
      return formatHoliday(departmentHoliday);
    }
  }

  const tenantHoliday = await measureAsync(
    'holidays.resolve.tenant',
    () =>
      prisma.holiday.findFirst({
        where: {
          tenantId: ctx.tenantId,
          departmentId: null,
          scope: 'tenant',
          holidayDate: {
            gte: start,
            lt: end
          }
        },
        include: {
          department: {
            select: {
              id: true,
              name: true
            }
          }
        }
      }),
    {
      tenantId: ctx.tenantId,
      businessDateKey
    }
  );

  return tenantHoliday ? formatHoliday(tenantHoliday) : null;
};

export const holidayUtils = {
  getBusinessDateKey,
  normalizeBusinessDateInput
};

// Holidays decide which days count as working days, so changing one marks the saved report as changed.
export const createHoliday = withReportChangeFlag(
  createHolidayBase,
  (_args, holiday) => ({ tenantId: holiday.tenantId, kind: 'dates', from: holiday.holidayDate }) as const
);

export const deleteHoliday = withReportChangeFlag(
  deleteHolidayBase,
  (_args, holiday) => ({ tenantId: holiday.tenantId, kind: 'dates', from: holiday.holidayDate }) as const
);

export const updateHoliday = async (...args: Parameters<typeof updateHolidayBase>) => {
  const [input] = args;
  // The date may move, so both the old and the new month are marked.
  const before = await prisma.holiday
    .findFirst({ where: { id: input.holidayId, tenantId: input.tenantId }, select: { holidayDate: true } })
    .catch(() => null);
  const holiday = await updateHolidayBase(...args);

  await markAttendanceReportChanged([
    { tenantId: holiday.tenantId, kind: 'dates', from: holiday.holidayDate },
    ...(before ? [{ tenantId: holiday.tenantId, kind: 'dates' as const, from: before.holidayDate }] : [])
  ]);

  return holiday;
};
