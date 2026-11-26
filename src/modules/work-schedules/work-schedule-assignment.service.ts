import { WorkScheduleAssigneeType } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import {
  formatWorkSchedule,
} from './work-schedule.service';
import { withReportChangeFlag } from '@/modules/attendance/attendance-report-flag';

type WorkScheduleContext = TenantScopedSession | PlatformAdminSession;
type ResolvedWorkSchedule = {
  source: WorkScheduleAssigneeType;
  sourceLabel: string;
  assignmentId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  workSchedule: ReturnType<typeof formatWorkSchedule>;
};

const assigneeTypeSchema = z.enum(['employee', 'department', 'office', 'tenant']);
const listAssignmentsSchema = z.object({
  tenantId: z.string().min(1),
  assigneeType: assigneeTypeSchema.optional(),
  assigneeId: z.string().min(1).optional(),
  activeOn: z.string().datetime().or(z.string().date()).optional()
});

const createAssignmentSchema = z.object({
  tenantId: z.string().min(1),
  workScheduleId: z.string().min(1),
  assigneeType: assigneeTypeSchema,
  assigneeId: z.string().min(1).optional().nullable(),
  effectiveFrom: z.string().datetime().or(z.string().date()),
  effectiveTo: z.string().datetime().or(z.string().date()).optional().nullable()
});

const updateAssignmentSchema = z.object({
  assignmentId: z.string().min(1),
  tenantId: z.string().min(1),
  workScheduleId: z.string().min(1).optional(),
  effectiveFrom: z.string().datetime().or(z.string().date()).optional(),
  effectiveTo: z.string().datetime().or(z.string().date()).optional().nullable()
});

const endAssignmentSchema = z.object({
  assignmentId: z.string().min(1),
  tenantId: z.string().min(1),
  effectiveTo: z.string().datetime().or(z.string().date())
});

const ensureTenantScope = (tenantId: string, ctx: WorkScheduleContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Work schedule assignment');
  }
};

const parseDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    throw new ValidationError('Date value is invalid');
  }

  return date;
};

const ensureValidAssignmentWindow = (effectiveFrom: Date, effectiveTo?: Date | null) => {
  if (effectiveTo && effectiveTo < effectiveFrom) {
    throw new ValidationError('Assignment end date must be on or after the effective-from date');
  }
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'work-schedule-assignments',
    auditEvent: true,
    message,
    ...payload
  });
};

const ensureAssigneeExists = async (
  tenantId: string,
  assigneeType: z.infer<typeof assigneeTypeSchema>,
  assigneeId: string | null | undefined
) => {
  if (assigneeType === 'tenant') {
    return null;
  }

  if (!assigneeId) {
    throw new ValidationError('Assignee is required for this assignment type');
  }

  if (assigneeType === 'employee') {
    const employee = await prisma.employee.findFirst({
      where: {
        id: assigneeId,
        tenantId
      }
    });
    if (!employee) {
      throw new NotFoundError('Employee', assigneeId);
    }
    return employee;
  }

  if (assigneeType === 'department') {
    const department = await prisma.department.findFirst({
      where: {
        id: assigneeId,
        tenantId
      }
    });
    if (!department) {
      throw new NotFoundError('Department', assigneeId);
    }
    if (department.status !== 'active') {
      throw new ConflictError('Only active departments can receive work-schedule assignments');
    }
    return department;
  }

  const office = await prisma.office.findFirst({
    where: {
      id: assigneeId,
      tenantId
    }
  });
  if (!office) {
    throw new NotFoundError('Office', assigneeId);
  }
  if (office.status !== 'active') {
    throw new ConflictError('Only active offices can receive work-schedule assignments');
  }
  return office;
};

const getActorEmployee = async (tenantId: string, userId: string) =>
  prisma.employee.findFirst({
    where: {
      tenantId,
      membership: {
        userId
      }
    },
    select: {
      id: true
    }
  });

const ensureScheduleResolutionAuthority = async (
  employee: {
    id: string;
    tenantId: string;
    managerEmployeeId: string | null;
  },
  ctx: WorkScheduleContext
) => {
  ensureTenantScope(employee.tenantId, ctx);

  if (ctx.scope === 'platform' || ctx.role === 'tenant_admin') {
    return;
  }

  if (ctx.role !== 'employee') {
    throw new ForbiddenError('Only tenant admins or employee ESS sessions can resolve work schedules');
  }

  const actorEmployee = await getActorEmployee(employee.tenantId, ctx.userId);
  if (!actorEmployee) {
    throw new ForbiddenError('Employee context required for work-schedule resolution');
  }

  if (actorEmployee.id === employee.id) {
    return;
  }

  if (employee.managerEmployeeId !== actorEmployee.id) {
    throw new ForbiddenError('Employees can only resolve their own schedule or a direct report schedule');
  }
};

const applyOfficeTimezoneWhenDepartmentMissing = ({
  resolution,
  officeTimezone
}: {
  resolution: ResolvedWorkSchedule;
  officeTimezone: string | null | undefined;
}) => {
  if (!officeTimezone || resolution.source !== 'office') {
    return resolution;
  }

  return {
    ...resolution,
    workSchedule: {
      ...resolution.workSchedule,
      timezone: officeTimezone
    }
  };
};

const ensureAssignmentAuthority = async (
  tenantId: string,
  assigneeType: z.infer<typeof assigneeTypeSchema>,
  assigneeId: string | null | undefined,
  ctx: WorkScheduleContext
) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role === 'tenant_admin') {
    return;
  }

  if (ctx.role !== 'employee' || assigneeType !== 'employee' || !assigneeId) {
    throw new ForbiddenError('Only tenant admins can manage this work-schedule assignment');
  }

  const actorEmployee = await getActorEmployee(tenantId, ctx.userId);
  if (!actorEmployee) {
    throw new ForbiddenError('Employee context required for manager schedule authority');
  }

  const targetEmployee = await prisma.employee.findFirst({
    where: {
      id: assigneeId,
      tenantId
    },
    select: {
      managerEmployeeId: true
    }
  });

  if (!targetEmployee) {
    throw new NotFoundError('Employee', assigneeId);
  }

  if (targetEmployee.managerEmployeeId !== actorEmployee.id) {
    throw new ForbiddenError('Only the direct reporting manager can manage this employee schedule');
  }
};

const ensureAssignmentReadAuthority = (
  tenantId: string,
  ctx: WorkScheduleContext
) => {
  ensureTenantScope(tenantId, ctx);

  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for assignment management views');
  }
};

const ensureNoOverlappingAssignments = async ({
  tenantId,
  assigneeType,
  assigneeId,
  effectiveFrom,
  effectiveTo,
  assignmentId
}: {
  tenantId: string;
  assigneeType: z.infer<typeof assigneeTypeSchema>;
  assigneeId: string | null;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
  assignmentId?: string;
}) => {
  const overlap = await prisma.workScheduleAssignment.findFirst({
    where: {
      tenantId,
      assigneeType: assigneeType as WorkScheduleAssigneeType,
      assigneeId,
      id: assignmentId ? { not: assignmentId } : undefined,
      AND: [
        {
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveFrom } }]
        },
        ...(effectiveTo
          ? [
              {
                effectiveFrom: {
                  lte: effectiveTo
                }
              }
            ]
          : [])
      ]
    }
  });

  if (overlap) {
    throw new ConflictError('A work-schedule assignment already exists for this assignee and date range');
  }
};

const getFormattedSchedule = async (tenantId: string, workScheduleId: string) => {
  const schedule = await prisma.workSchedule.findFirst({
    where: {
      id: workScheduleId,
      tenantId
    },
    include: {
      days: {
        include: {
          occurrences: true
        }
      }
    }
  });

  if (!schedule) {
    throw new NotFoundError('Work schedule', workScheduleId);
  }

  if (schedule.status !== 'active') {
    throw new ConflictError('Only active work schedules can be assigned');
  }

  return formatWorkSchedule(schedule);
};

const syncTenantDefaultFlag = async (tenantId: string, workScheduleId: string) => {
  await prisma.workSchedule.updateMany({
    where: {
      tenantId
    },
    data: {
      isDefault: false
    }
  });
  await prisma.workSchedule.update({
    where: {
      id: workScheduleId
    },
    data: {
      isDefault: true
    }
  });
};

const createWorkScheduleAssignmentBase = async (
  input: z.input<typeof createAssignmentSchema>,
  ctx: WorkScheduleContext
) => {
  const parsedInput = createAssignmentSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);
  await ensureAssignmentAuthority(
    parsedInput.tenantId,
    parsedInput.assigneeType,
    parsedInput.assigneeId,
    ctx
  );

  await getFormattedSchedule(parsedInput.tenantId, parsedInput.workScheduleId);
  await ensureAssigneeExists(parsedInput.tenantId, parsedInput.assigneeType, parsedInput.assigneeId);

  const effectiveFrom = parseDate(parsedInput.effectiveFrom);
  const effectiveTo = parsedInput.effectiveTo ? parseDate(parsedInput.effectiveTo) : null;
  ensureValidAssignmentWindow(effectiveFrom, effectiveTo);
  await ensureNoOverlappingAssignments({
    tenantId: parsedInput.tenantId,
    assigneeType: parsedInput.assigneeType,
    assigneeId: parsedInput.assigneeType === 'tenant' ? null : parsedInput.assigneeId ?? null,
    effectiveFrom,
    effectiveTo
  });

  const assignment = await prisma.workScheduleAssignment.create({
    data: {
      tenantId: parsedInput.tenantId,
      workScheduleId: parsedInput.workScheduleId,
      assigneeType: parsedInput.assigneeType,
      assigneeId: parsedInput.assigneeType === 'tenant' ? null : parsedInput.assigneeId ?? null,
      effectiveFrom,
      effectiveTo,
      assignedByUserId: ctx.userId
    }
  });

  if (parsedInput.assigneeType === 'tenant') {
    await syncTenantDefaultFlag(parsedInput.tenantId, parsedInput.workScheduleId);
  }

  logAuditEvent('Work schedule assignment created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    assignmentId: assignment.id,
    assigneeType: parsedInput.assigneeType,
    assigneeId: parsedInput.assigneeId ?? null
  });

  return {
    id: assignment.id,
    assigneeType: assignment.assigneeType,
    assigneeId: assignment.assigneeId,
    effectiveFrom: assignment.effectiveFrom.toISOString(),
    effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
    workSchedule: await getFormattedSchedule(parsedInput.tenantId, assignment.workScheduleId)
  };
};

export const listWorkScheduleAssignments = async (
  input: z.input<typeof listAssignmentsSchema>,
  ctx: WorkScheduleContext
) => {
  const parsedInput = listAssignmentsSchema.parse(input);
  ensureAssignmentReadAuthority(parsedInput.tenantId, ctx);

  const activeOn = parsedInput.activeOn ? parseDate(parsedInput.activeOn) : null;
  const assignments = await prisma.workScheduleAssignment.findMany({
    where: {
      tenantId: parsedInput.tenantId,
      assigneeType: parsedInput.assigneeType as WorkScheduleAssigneeType | undefined,
      assigneeId: parsedInput.assigneeId,
      ...(activeOn
        ? {
            effectiveFrom: { lte: activeOn },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: activeOn } }]
          }
        : {})
    },
    include: {
      workSchedule: {
        include: {
          days: {
            include: {
              occurrences: true
            }
          }
        }
      }
    },
    orderBy: [{ assigneeType: 'asc' }, { assigneeId: 'asc' }, { effectiveFrom: 'desc' }]
  });

  return assignments.map((assignment) => ({
    id: assignment.id,
    assigneeType: assignment.assigneeType,
    assigneeId: assignment.assigneeId,
    effectiveFrom: assignment.effectiveFrom.toISOString(),
    effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
    workSchedule: formatWorkSchedule(assignment.workSchedule)
  }));
};

const updateWorkScheduleAssignmentBase = async (
  input: z.input<typeof updateAssignmentSchema>,
  ctx: WorkScheduleContext
) => {
  const parsedInput = updateAssignmentSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const existing = await prisma.workScheduleAssignment.findFirst({
    where: {
      id: parsedInput.assignmentId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule assignment', parsedInput.assignmentId);
  }

  await ensureAssignmentAuthority(parsedInput.tenantId, existing.assigneeType, existing.assigneeId, ctx);

  const nextWorkScheduleId = parsedInput.workScheduleId ?? existing.workScheduleId;
  const nextEffectiveFrom =
    parsedInput.effectiveFrom === undefined
      ? existing.effectiveFrom
      : parseDate(parsedInput.effectiveFrom);
  const nextEffectiveTo =
    parsedInput.effectiveTo === undefined
      ? existing.effectiveTo
      : parsedInput.effectiveTo
        ? parseDate(parsedInput.effectiveTo)
        : null;

  ensureValidAssignmentWindow(nextEffectiveFrom, nextEffectiveTo);
  await getFormattedSchedule(parsedInput.tenantId, nextWorkScheduleId);
  await ensureNoOverlappingAssignments({
    tenantId: parsedInput.tenantId,
    assigneeType: existing.assigneeType,
    assigneeId: existing.assigneeId,
    effectiveFrom: nextEffectiveFrom,
    effectiveTo: nextEffectiveTo,
    assignmentId: existing.id
  });

  const assignment = await prisma.workScheduleAssignment.update({
    where: {
      id: existing.id
    },
    data: {
      workScheduleId: nextWorkScheduleId,
      effectiveFrom: nextEffectiveFrom,
      effectiveTo: nextEffectiveTo,
      assignedByUserId: ctx.userId
    }
  });

  if (existing.assigneeType === 'tenant') {
    await syncTenantDefaultFlag(parsedInput.tenantId, nextWorkScheduleId);
  }

  logAuditEvent('Work schedule assignment updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    assignmentId: existing.id
  });

  return {
    id: assignment.id,
    assigneeType: assignment.assigneeType,
    assigneeId: assignment.assigneeId,
    effectiveFrom: assignment.effectiveFrom.toISOString(),
    effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
    workSchedule: await getFormattedSchedule(parsedInput.tenantId, assignment.workScheduleId)
  };
};

const endWorkScheduleAssignmentBase = async (
  input: z.input<typeof endAssignmentSchema>,
  ctx: WorkScheduleContext
) => {
  const parsedInput = endAssignmentSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const existing = await prisma.workScheduleAssignment.findFirst({
    where: {
      id: parsedInput.assignmentId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Work schedule assignment', parsedInput.assignmentId);
  }

  await ensureAssignmentAuthority(parsedInput.tenantId, existing.assigneeType, existing.assigneeId, ctx);

  const effectiveTo = parseDate(parsedInput.effectiveTo);
  if (effectiveTo < existing.effectiveFrom) {
    throw new ValidationError('Assignment end date cannot be before its effective-from date');
  }

  const assignment = await prisma.workScheduleAssignment.update({
    where: {
      id: existing.id
    },
    data: {
      effectiveTo,
      assignedByUserId: ctx.userId
    }
  });

  if (existing.assigneeType === 'tenant') {
    await prisma.workSchedule.update({
      where: {
        id: existing.workScheduleId
      },
      data: {
        isDefault: false
      }
    });
  }

  logAuditEvent('Work schedule assignment ended', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    assignmentId: existing.id
  });

  return {
    id: assignment.id,
    assigneeType: assignment.assigneeType,
    assigneeId: assignment.assigneeId,
    effectiveFrom: assignment.effectiveFrom.toISOString(),
    effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
    workSchedule: await getFormattedSchedule(parsedInput.tenantId, assignment.workScheduleId)
  };
};

export const resolveWorkScheduleForEmployee = async (
  employeeId: string,
  targetDateInput: string | Date,
  ctx: WorkScheduleContext
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId
    },
    select: {
      id: true,
      tenantId: true,
      departmentId: true,
      officeId: true,
      office: true,
      managerEmployeeId: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  await ensureScheduleResolutionAuthority(employee, ctx);

  const targetDate = typeof targetDateInput === 'string' ? parseDate(targetDateInput) : targetDateInput;
  const office = employee.officeId
    ? await prisma.office.findFirst({
        where: {
          tenantId: employee.tenantId,
          id: employee.officeId
        },
        select: {
          id: true,
          timezone: true
        }
      })
    : employee.office
      ? await prisma.office.findFirst({
        where: {
          tenantId: employee.tenantId,
          name: {
            equals: employee.office,
            mode: 'insensitive'
          }
        },
        select: {
          id: true,
          timezone: true
        }
      })
      : null;

  const layers: Array<{
    assigneeType: WorkScheduleAssigneeType;
    assigneeId: string | null;
    label: string;
  }> = [
    { assigneeType: 'employee', assigneeId: employee.id, label: 'Employee override' },
    { assigneeType: 'department', assigneeId: employee.departmentId, label: 'Department assignment' },
    { assigneeType: 'office', assigneeId: office?.id ?? null, label: 'Office assignment' },
    { assigneeType: 'tenant', assigneeId: null, label: 'Tenant default schedule' }
  ];

  for (const layer of layers) {
    if (layer.assigneeType !== 'tenant' && !layer.assigneeId) {
      continue;
    }

    const assignment = await prisma.workScheduleAssignment.findFirst({
      where: {
        tenantId: employee.tenantId,
        assigneeType: layer.assigneeType,
        assigneeId: layer.assigneeId,
        effectiveFrom: { lte: targetDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: targetDate } }],
        workSchedule: {
          status: 'active'
        }
      },
      orderBy: {
        effectiveFrom: 'desc'
      }
    });

    if (assignment) {
      const resolution: ResolvedWorkSchedule = {
        source: layer.assigneeType,
        sourceLabel: layer.label,
        assignmentId: assignment.id,
        effectiveFrom: assignment.effectiveFrom.toISOString(),
        effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
        workSchedule: await getFormattedSchedule(employee.tenantId, assignment.workScheduleId)
      };

      return applyOfficeTimezoneWhenDepartmentMissing({
        resolution,
        officeTimezone: office?.timezone
      });
    }
  }

  const defaultSchedule = await prisma.workSchedule.findFirst({
    where: {
      tenantId: employee.tenantId,
      isDefault: true,
      status: 'active'
    },
    include: {
      days: {
        include: {
          occurrences: true
        }
      }
    }
  });

  if (defaultSchedule) {
    const resolution: ResolvedWorkSchedule = {
      source: 'tenant' as const,
      sourceLabel: 'Tenant default schedule',
      assignmentId: null,
      effectiveFrom: defaultSchedule.effectiveFrom.toISOString(),
      effectiveTo: null,
      workSchedule: formatWorkSchedule(defaultSchedule)
    };
    return resolution;
  }

  throw new ValidationError('No resolved work schedule is available for this employee and date');
};

export const resolveAttendanceTimezone = async (
  employeeId: string,
  targetDateInput: string | Date,
  ctx: WorkScheduleContext
) => {
  const resolution = await resolveWorkScheduleForEmployee(employeeId, targetDateInput, ctx);
  return {
    timezone: resolution.workSchedule.timezone,
    source: resolution.source,
    sourceLabel: resolution.sourceLabel,
    workScheduleId: resolution.workSchedule.id,
    workScheduleName: resolution.workSchedule.name
  };
};

// A schedule assignment decides working days and late-mark rules, so changing one marks every open
// saved report as changed.
export const createWorkScheduleAssignment = withReportChangeFlag(
  createWorkScheduleAssignmentBase,
  (args) => ({ tenantId: args[0].tenantId, kind: 'all' }) as const
);

export const updateWorkScheduleAssignment = withReportChangeFlag(
  updateWorkScheduleAssignmentBase,
  (args) => ({ tenantId: args[0].tenantId, kind: 'all' }) as const
);

export const endWorkScheduleAssignment = withReportChangeFlag(
  endWorkScheduleAssignmentBase,
  (args) => ({ tenantId: args[0].tenantId, kind: 'all' }) as const
);
