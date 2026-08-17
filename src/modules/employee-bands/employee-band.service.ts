import { EmployeeBandStatus, Prisma } from '@prisma/client';
import type { EmployeeProfileStatus } from '@prisma/client';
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

const moneySchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed)) {
      throw new ValidationError('Salary guidance must be a valid number');
    }

    return Number(parsed.toFixed(2));
  });

const experienceSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed)) {
      throw new ValidationError('Experience guidance must be a valid number');
    }

    if (parsed < 0) {
      throw new ValidationError('Experience guidance cannot be negative');
    }

    return Number(parsed.toFixed(2));
  });

const createEmployeeBandSchema = z.object({
  tenantId: z.string().min(1),
  code: z
    .string()
    .trim()
    .min(1, 'Band code is required')
    .max(32, 'Band code must be 32 characters or fewer'),
  name: z
    .string()
    .trim()
    .min(2, 'Band name must be at least 2 characters')
    .max(120, 'Band name must be 120 characters or fewer'),
  description: z.string().trim().max(240).optional().nullable(),
  status: z.nativeEnum(EmployeeBandStatus).optional(),
  minSalary: moneySchema.optional(),
  maxSalary: moneySchema.optional(),
  minExperienceYears: experienceSchema.optional(),
  maxExperienceYears: experienceSchema.optional(),
  gradeCode: z.string().trim().max(32).optional().nullable(),
  gradeName: z.string().trim().max(120).optional().nullable(),
  policyNotes: z.string().trim().max(1000).optional().nullable()
});

const updateEmployeeBandSchema = z.object({
  employeeBandId: z.string().min(1),
  tenantId: z.string().min(1),
  code: z
    .string()
    .trim()
    .min(1, 'Band code is required')
    .max(32, 'Band code must be 32 characters or fewer')
    .optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Band name must be at least 2 characters')
    .max(120, 'Band name must be 120 characters or fewer')
    .optional(),
  description: z.string().trim().max(240).optional().nullable(),
  status: z.nativeEnum(EmployeeBandStatus).optional(),
  minSalary: moneySchema.optional(),
  maxSalary: moneySchema.optional(),
  minExperienceYears: experienceSchema.optional(),
  maxExperienceYears: experienceSchema.optional(),
  gradeCode: z.string().trim().max(32).optional().nullable(),
  gradeName: z.string().trim().max(120).optional().nullable(),
  policyNotes: z.string().trim().max(1000).optional().nullable()
});

const assignEmployeeBandSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  employeeBandId: z.string().min(1).optional().nullable(),
  effectiveFrom: z.string().datetime().or(z.string().date()).optional().nullable(),
  reason: z.string().trim().max(240).optional().nullable()
});

type EmployeeBandContext = TenantScopedSession | PlatformAdminSession;

export type EmployeeBandReportFilters = {
  bandId?: string | null;
  status?: 'active' | 'archived' | 'all' | null;
  assignment?: 'assigned' | 'unassigned' | null;
  departmentId?: string | null;
  officeId?: string | null;
  employeeStatus?: EmployeeProfileStatus | null;
  fromDate?: string | null;
  toDate?: string | null;
  search?: string | null;
  includeArchived?: boolean | null;
  page?: number | null;
  pageSize?: number | null;
};

const resolveReportPagination = (filters: EmployeeBandReportFilters) => {
  const requestedPageSize = typeof filters.pageSize === 'number' && Number.isFinite(filters.pageSize)
    ? filters.pageSize
    : 10;
  const requestedPage = typeof filters.page === 'number' && Number.isFinite(filters.page)
    ? filters.page
    : 1;
  const pageSize = Math.min(50, Math.max(1, requestedPageSize));
  const page = Math.max(1, requestedPage);
  return { page, pageSize, skip: (page - 1) * pageSize };
};

const buildEmployeeStatusFilter = (employeeStatus: EmployeeProfileStatus | null | undefined) => {
  if (!employeeStatus) {
    return {};
  }

  return employeeStatus === 'active'
    ? { employeeStatus: { in: ['active', 'probation'] as EmployeeProfileStatus[] } }
    : { employeeStatus };
};

type EmployeeBandRecord = {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  description: string | null;
  status: EmployeeBandStatus;
  minSalary: Prisma.Decimal | null;
  maxSalary: Prisma.Decimal | null;
  minExperienceYears: Prisma.Decimal | null;
  maxExperienceYears: Prisma.Decimal | null;
  gradeCode: string | null;
  gradeName: string | null;
  metadataJson: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
};

const ensureTenantScope = (tenantId: string, ctx: EmployeeBandContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Employee band');
  }
};

const ensureEmployeeBandAdmin = (ctx: EmployeeBandContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for employee-band management');
  }
};

const normalizeCode = (value: string) => value.trim().toUpperCase();

const normalizeName = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const normalizeOptionalString = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const extractPolicyNotes = (metadataJson: Prisma.JsonValue | null) => {
  if (!metadataJson || typeof metadataJson !== 'object' || Array.isArray(metadataJson)) {
    return null;
  }

  const candidate = (metadataJson as Record<string, unknown>).policyNotes;
  return typeof candidate === 'string' && candidate.trim() ? candidate : null;
};

const buildMetadataJson = (
  policyNotes: string | null
): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  policyNotes ? ({ policyNotes } as Prisma.JsonObject) : Prisma.DbNull;

const validateSalaryRange = (minSalary: number | null, maxSalary: number | null) => {
  if (minSalary !== null && maxSalary !== null && minSalary > maxSalary) {
    throw new ValidationError('Minimum salary cannot exceed maximum salary');
  }
};

const validateExperienceRange = (
  minExperienceYears: number | null,
  maxExperienceYears: number | null
) => {
  if (
    minExperienceYears !== null &&
    maxExperienceYears !== null &&
    minExperienceYears > maxExperienceYears
  ) {
    throw new ValidationError('Minimum experience cannot exceed maximum experience');
  }
};

const formatEmployeeBand = (
  employeeBand: EmployeeBandRecord,
  employeeCount = 0
) => ({
  id: employeeBand.id,
  tenantId: employeeBand.tenantId,
  code: employeeBand.code,
  name: employeeBand.name,
  description: employeeBand.description,
  status: employeeBand.status,
  minSalary: employeeBand.minSalary ? Number(employeeBand.minSalary.toString()) : null,
  maxSalary: employeeBand.maxSalary ? Number(employeeBand.maxSalary.toString()) : null,
  minExperienceYears: employeeBand.minExperienceYears
    ? Number(employeeBand.minExperienceYears.toString())
    : null,
  maxExperienceYears: employeeBand.maxExperienceYears
    ? Number(employeeBand.maxExperienceYears.toString())
    : null,
  gradeCode: employeeBand.gradeCode,
  gradeName: employeeBand.gradeName,
  policyNotes: extractPolicyNotes(employeeBand.metadataJson),
  metadataJson: employeeBand.metadataJson,
  employeeCount,
  createdAt: employeeBand.createdAt,
  updatedAt: employeeBand.updatedAt
});

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'employee-bands',
    auditEvent: true,
    message,
    ...payload
  });
};

const ensureUniqueEmployeeBand = async (
  tenantId: string,
  code: string,
  name: string,
  employeeBandId?: string
) => {
  const duplicate = await prisma.employeeBand.findFirst({
    where: {
      tenantId,
      id: employeeBandId ? { not: employeeBandId } : undefined,
      OR: [
        {
          code: {
            equals: code,
            mode: 'insensitive'
          }
        },
        {
          name: {
            equals: name,
            mode: 'insensitive'
          }
        }
      ]
    }
  });

  if (!duplicate) {
    return;
  }

  if (duplicate.code.toLowerCase() === code.toLowerCase()) {
    throw new ConflictError('Employee band code already exists for this tenant');
  }

  throw new ConflictError('Employee band name already exists for this tenant');
};

const withEmployeeCounts = async (records: EmployeeBandRecord[]) => {
  if (!records.length) {
    return [];
  }

  const counts = await prisma.employee.groupBy({
    by: ['employeeBandId'],
    where: {
      tenantId: records[0].tenantId,
      archivedAt: null,
      employeeBandId: {
        in: records.map((record) => record.id)
      }
    },
    _count: {
      _all: true
    }
  });

  const countsById = new Map<string, number>();
  for (const count of counts) {
    if (count.employeeBandId) {
      countsById.set(count.employeeBandId, count._count._all);
    }
  }

  return records.map((record) => formatEmployeeBand(record, countsById.get(record.id) ?? 0));
};

const getEmployeeBandRecord = async (employeeBandId: string, tenantId: string) => {
  const employeeBand = await prisma.employeeBand.findFirst({
    where: {
      id: employeeBandId,
      tenantId
    }
  });

  if (!employeeBand) {
    throw new NotFoundError('Employee band', employeeBandId);
  }

  return employeeBand;
};

const getEmployeeRecord = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true,
      archivedAt: true,
      employeeBandId: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const formatBandHistoryEntry = (entry: {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeBandId: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  reason: string | null;
  changedByMembershipId: string | null;
  createdAt: Date;
  updatedAt: Date;
  employeeBand: EmployeeBandRecord;
}) => ({
  id: entry.id,
  tenantId: entry.tenantId,
  employeeId: entry.employeeId,
  employeeBandId: entry.employeeBandId,
  effectiveFrom: entry.effectiveFrom.toISOString(),
  effectiveTo: entry.effectiveTo?.toISOString() ?? null,
  reason: entry.reason,
  changedByMembershipId: entry.changedByMembershipId,
  createdAt: entry.createdAt.toISOString(),
  updatedAt: entry.updatedAt.toISOString(),
  employeeBand: formatEmployeeBand(entry.employeeBand)
});

export const listEmployeeBands = async (tenantId: string, ctx: EmployeeBandContext) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const employeeBands = await prisma.employeeBand.findMany({
    where: {
      tenantId
    },
    orderBy: [{ status: 'asc' }, { code: 'asc' }, { name: 'asc' }]
  });

  return withEmployeeCounts(employeeBands);
};

export const getEmployeeBandById = async (
  employeeBandId: string,
  tenantId: string,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const [formatted] = await withEmployeeCounts([await getEmployeeBandRecord(employeeBandId, tenantId)]);
  return formatted;
};

export const createEmployeeBand = async (
  input: z.input<typeof createEmployeeBandSchema>,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createEmployeeBandSchema.parse(input);
  const code = normalizeCode(parsedInput.code);
  const name = normalizeName(parsedInput.name);
  const description = normalizeOptionalString(parsedInput.description);
  const policyNotes = normalizeOptionalString(parsedInput.policyNotes);
  const minSalary = parsedInput.minSalary ?? null;
  const maxSalary = parsedInput.maxSalary ?? null;
  const minExperienceYears = parsedInput.minExperienceYears ?? null;
  const maxExperienceYears = parsedInput.maxExperienceYears ?? null;
  const gradeCode = normalizeOptionalString(parsedInput.gradeCode)?.toUpperCase() ?? null;
  const gradeName = normalizeOptionalString(parsedInput.gradeName);
  validateSalaryRange(minSalary, maxSalary);
  validateExperienceRange(minExperienceYears, maxExperienceYears);
  await ensureUniqueEmployeeBand(parsedInput.tenantId, code, name);

  const employeeBand = await prisma.employeeBand.create({
    data: {
      tenantId: parsedInput.tenantId,
      code,
      name,
      description,
      status: parsedInput.status ?? 'active',
      minSalary: minSalary === null ? null : new Prisma.Decimal(minSalary),
      maxSalary: maxSalary === null ? null : new Prisma.Decimal(maxSalary),
      minExperienceYears:
        minExperienceYears === null ? null : new Prisma.Decimal(minExperienceYears),
      maxExperienceYears:
        maxExperienceYears === null ? null : new Prisma.Decimal(maxExperienceYears),
      gradeCode,
      gradeName,
      metadataJson: buildMetadataJson(policyNotes)
    }
  });

  logAuditEvent('Employee band created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeBandId: employeeBand.id
  });

  return formatEmployeeBand(employeeBand);
};

export const updateEmployeeBand = async (
  input: z.input<typeof updateEmployeeBandSchema>,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeBandSchema.parse(input);
  const existing = await getEmployeeBandRecord(parsedInput.employeeBandId, parsedInput.tenantId);
  const code = parsedInput.code === undefined ? existing.code : normalizeCode(parsedInput.code);
  const name = parsedInput.name === undefined ? existing.name : normalizeName(parsedInput.name);
  const description =
    parsedInput.description === undefined
      ? existing.description
      : normalizeOptionalString(parsedInput.description);
  const policyNotes =
    parsedInput.policyNotes === undefined
      ? extractPolicyNotes(existing.metadataJson)
      : normalizeOptionalString(parsedInput.policyNotes);
  const minSalary =
    parsedInput.minSalary === undefined
      ? existing.minSalary
        ? Number(existing.minSalary.toString())
        : null
      : parsedInput.minSalary;
  const maxSalary =
    parsedInput.maxSalary === undefined
      ? existing.maxSalary
        ? Number(existing.maxSalary.toString())
        : null
      : parsedInput.maxSalary;
  const minExperienceYears =
    parsedInput.minExperienceYears === undefined
      ? existing.minExperienceYears
        ? Number(existing.minExperienceYears.toString())
        : null
      : parsedInput.minExperienceYears;
  const maxExperienceYears =
    parsedInput.maxExperienceYears === undefined
      ? existing.maxExperienceYears
        ? Number(existing.maxExperienceYears.toString())
        : null
      : parsedInput.maxExperienceYears;
  const gradeCode =
    parsedInput.gradeCode === undefined
      ? existing.gradeCode
      : normalizeOptionalString(parsedInput.gradeCode)?.toUpperCase() ?? null;
  const gradeName =
    parsedInput.gradeName === undefined
      ? existing.gradeName
      : normalizeOptionalString(parsedInput.gradeName);

  validateSalaryRange(minSalary, maxSalary);
  validateExperienceRange(minExperienceYears, maxExperienceYears);
  await ensureUniqueEmployeeBand(parsedInput.tenantId, code, name, existing.id);

  const employeeBand = await prisma.employeeBand.update({
    where: {
      id: existing.id
    },
    data: {
      code,
      name,
      description,
      status: parsedInput.status ?? existing.status,
      minSalary: minSalary === null ? null : new Prisma.Decimal(minSalary),
      maxSalary: maxSalary === null ? null : new Prisma.Decimal(maxSalary),
      minExperienceYears:
        minExperienceYears === null ? null : new Prisma.Decimal(minExperienceYears),
      maxExperienceYears:
        maxExperienceYears === null ? null : new Prisma.Decimal(maxExperienceYears),
      gradeCode,
      gradeName,
      metadataJson: buildMetadataJson(policyNotes)
    }
  });

  logAuditEvent('Employee band updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeBandId: existing.id
  });

  return formatEmployeeBand(employeeBand);
};

export const archiveEmployeeBand = async (
  employeeBandId: string,
  tenantId: string,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const existing = await getEmployeeBandRecord(employeeBandId, tenantId);
  const employeeBand = await prisma.employeeBand.update({
    where: {
      id: existing.id
    },
    data: {
      status: 'archived'
    }
  });

  logAuditEvent('Employee band archived', {
    actorUserId: ctx.userId,
    tenantId,
    employeeBandId: existing.id
  });

  return formatEmployeeBand(employeeBand);
};

export const listEmployeeBandHistory = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  await getEmployeeRecord(employeeId, tenantId);

  const history = await prisma.employeeBandAssignment.findMany({
    where: {
      employeeId,
      tenantId
    },
    include: {
      employeeBand: true
    },
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
  });

  return history.map(formatBandHistoryEntry);
};

export const getCurrentEmployeeBand = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  await getEmployeeRecord(employeeId, tenantId);

  const assignment = await prisma.employeeBandAssignment.findFirst({
    where: {
      employeeId,
      tenantId,
      effectiveTo: null
    },
    include: {
      employeeBand: true
    },
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
  });

  return assignment ? formatBandHistoryEntry(assignment) : null;
};

export const assignEmployeeBand = async (
  input: z.input<typeof assignEmployeeBandSchema>,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = assignEmployeeBandSchema.parse(input);
  const employee = await getEmployeeRecord(parsedInput.employeeId, parsedInput.tenantId);
  const effectiveFrom = parsedInput.effectiveFrom ? new Date(parsedInput.effectiveFrom) : new Date();
  const reason = normalizeOptionalString(parsedInput.reason);

  let nextBand: EmployeeBandRecord | null = null;
  if (parsedInput.employeeBandId) {
    nextBand = await getEmployeeBandRecord(parsedInput.employeeBandId, parsedInput.tenantId);
    if (nextBand.status !== 'active') {
      throw new ConflictError('Only active employee bands can be assigned to employees');
    }
  }

  const currentAssignment = await prisma.employeeBandAssignment.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      employeeId: employee.id,
      effectiveTo: null
    },
    include: {
      employeeBand: true
    },
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]
  });

  if (currentAssignment && currentAssignment.effectiveFrom.getTime() > effectiveFrom.getTime()) {
    throw new ConflictError('Band effective date cannot be earlier than the current active assignment');
  }

  if (!currentAssignment && !nextBand) {
    return null;
  }

  if (
    currentAssignment &&
    nextBand &&
    currentAssignment.employeeBandId === nextBand.id &&
    currentAssignment.effectiveFrom.getTime() === effectiveFrom.getTime() &&
    normalizeOptionalString(currentAssignment.reason) === reason
  ) {
    return formatBandHistoryEntry(currentAssignment);
  }

  const result = await prisma.$transaction(async (tx) => {
    if (currentAssignment) {
      await tx.employeeBandAssignment.update({
        where: {
          id: currentAssignment.id
        },
        data: {
          effectiveTo: effectiveFrom
        }
      });
    }

    let createdAssignment: typeof currentAssignment | null = null;

    if (nextBand) {
      createdAssignment = await tx.employeeBandAssignment.create({
        data: {
          tenantId: parsedInput.tenantId,
          employeeId: employee.id,
          employeeBandId: nextBand.id,
          effectiveFrom,
          reason,
          changedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
        },
        include: {
          employeeBand: true
        }
      });
    }

    await tx.employee.update({
      where: {
        id: employee.id
      },
      data: {
        employeeBandId: nextBand?.id ?? null
      }
    });

    return createdAssignment;
  });

  logAuditEvent(
    nextBand
      ? currentAssignment
        ? 'Employee band changed for employee'
        : 'Employee band assigned to employee'
      : 'Employee band cleared for employee',
    {
      actorUserId: ctx.userId,
      tenantId: parsedInput.tenantId,
      employeeId: employee.id,
      employeeBandId: nextBand?.id ?? null
    }
  );

  return result ? formatBandHistoryEntry(result) : null;
};

const resolveReportBandIds = async (
  tenantId: string,
  filters: EmployeeBandReportFilters
) => {
  if (filters.bandId) {
    const band = await prisma.employeeBand.findFirst({
      where: {
        id: filters.bandId,
        tenantId
      },
      select: {
        id: true
      }
    });

    if (!band) {
      throw new NotFoundError('Employee band', filters.bandId);
    }

    return [band.id];
  }

  if (!filters.status || filters.status === 'all') {
    return null;
  }

  const bands = await prisma.employeeBand.findMany({
    where: {
      tenantId,
      status: filters.status
    },
    select: {
      id: true
    }
  });

  return bands.map((band) => band.id);
};

const buildEmployeeCurrentBandWhere = (
  tenantId: string,
  filters: EmployeeBandReportFilters,
  bandIds: string[] | null
): Prisma.EmployeeWhereInput => {
  const search = normalizeOptionalString(filters.search);

  return {
    tenantId,
    ...(filters.includeArchived ? {} : { archivedAt: null }),
    ...(filters.assignment === 'unassigned'
      ? { employeeBandId: null }
      : filters.assignment === 'assigned'
        ? { employeeBandId: bandIds ? { in: bandIds } : { not: null } }
        : bandIds
          ? { employeeBandId: { in: bandIds } }
          : filters.status === 'all' || !filters.status
            ? {}
            : { employeeBandId: { not: null } }),
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.officeId ? { officeId: filters.officeId } : {}),
    ...buildEmployeeStatusFilter(filters.employeeStatus),
    ...(search
      ? {
          OR: [
            { displayName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { employeeCode: { contains: search, mode: 'insensitive' } },
            { designation: { contains: search, mode: 'insensitive' } }
          ]
        }
      : {})
  };
};

export const getEmployeeBandReportSummary = async (
  tenantId: string,
  filters: EmployeeBandReportFilters,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const bandIds = await resolveReportBandIds(tenantId, filters);
  const employeeWhere = buildEmployeeCurrentBandWhere(tenantId, filters, bandIds);

  const [totalBands, activeBands, assignedEmployees, unassignedEmployees, movementEvents] =
    await Promise.all([
      prisma.employeeBand.count({
        where: {
          tenantId,
          ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {})
        }
      }),
      prisma.employeeBand.count({
        where: {
          tenantId,
          status: 'active',
          ...(filters.bandId ? { id: filters.bandId } : {})
        }
      }),
      prisma.employee.count({
        where: {
          ...employeeWhere,
          employeeBandId: bandIds ? { in: bandIds } : { not: null }
        }
      }),
      prisma.employee.count({
        where: {
          ...employeeWhere,
          employeeBandId: null
        }
      }),
      prisma.employeeBandAssignment.count({
        where: {
          tenantId,
          ...(bandIds ? { employeeBandId: { in: bandIds } } : {}),
          ...(filters.fromDate || filters.toDate
            ? {
                effectiveFrom: {
                  ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
                  ...(filters.toDate ? { lte: new Date(filters.toDate) } : {})
                }
              }
            : {})
        }
      })
    ]);

  return {
    totalBands,
    activeBands,
    assignedEmployees,
    unassignedEmployees,
    movementEvents
  };
};

export const getEmployeeBandHeadcountReport = async (
  tenantId: string,
  filters: EmployeeBandReportFilters,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const bandIds = await resolveReportBandIds(tenantId, filters);
  const pagination = resolveReportPagination(filters);
  const where: Prisma.EmployeeBandWhereInput = {
    tenantId,
    ...(bandIds ? { id: { in: bandIds } } : {}),
    ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {})
  };
  const total = await prisma.employeeBand.count({ where });
  const bands = await prisma.employeeBand.findMany({
    where,
    orderBy: [{ status: 'asc' }, { code: 'asc' }, { name: 'asc' }],
    skip: pagination.skip,
    take: pagination.pageSize
  });

  const employeeCounts = await prisma.employee.groupBy({
    by: ['employeeBandId'],
    where: {
      ...buildEmployeeCurrentBandWhere(tenantId, filters, bandIds),
      employeeBandId: {
        in: bands.map((band) => band.id)
      }
    },
    _count: {
      _all: true
    }
  });

  const countsByBandId = new Map<string, number>();
  for (const count of employeeCounts) {
    if (count.employeeBandId) {
      countsByBandId.set(count.employeeBandId, count._count._all);
    }
  }

  return {
    rows: bands.map((band) => ({
      ...formatEmployeeBand(band, countsByBandId.get(band.id) ?? 0),
      currentEmployeeCount: countsByBandId.get(band.id) ?? 0
    })),
    pagination: { page: pagination.page, pageSize: pagination.pageSize, total, totalPages: Math.max(1, Math.ceil(total / pagination.pageSize)) }
  };
};

export const listEmployeesByBand = async (
  tenantId: string,
  filters: EmployeeBandReportFilters,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const bandIds = await resolveReportBandIds(tenantId, filters);
  const pagination = resolveReportPagination(filters);
  const where = buildEmployeeCurrentBandWhere(tenantId, filters, bandIds);
  const total = await prisma.employee.count({ where });
  const employees = await prisma.employee.findMany({
    where,
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true,
      designation: true,
      employeeStatus: true,
      office: true,
      officeRecord: {
        select: {
          id: true,
          name: true
        }
      },
      department: {
        select: {
          id: true,
          name: true
        }
      },
      employeeBandRecord: true
    },
    orderBy: [{ displayName: 'asc' }],
    skip: pagination.skip,
    take: pagination.pageSize
  });

  return {
    rows: employees.map((employee) => ({
      id: employee.id,
      displayName: employee.displayName,
      email: employee.email,
      employeeCode: employee.employeeCode,
      designation: employee.designation,
      employeeStatus: employee.employeeStatus,
      office: employee.officeRecord?.name ?? employee.office ?? null,
      officeId: employee.officeRecord?.id ?? null,
      department: employee.department,
      employeeBand: employee.employeeBandRecord
        ? formatEmployeeBand(employee.employeeBandRecord)
        : null
    })),
    pagination: { page: pagination.page, pageSize: pagination.pageSize, total, totalPages: Math.max(1, Math.ceil(total / pagination.pageSize)) }
  };
};

export const listEmployeeBandMovements = async (
  tenantId: string,
  filters: EmployeeBandReportFilters,
  ctx: EmployeeBandContext
) => {
  ensureEmployeeBandAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  if (filters.fromDate && filters.toDate && new Date(filters.fromDate) > new Date(filters.toDate)) {
    throw new ValidationError('From date cannot be later than to date');
  }

  const bandIds = await resolveReportBandIds(tenantId, filters);
  const search = normalizeOptionalString(filters.search);
  const pagination = resolveReportPagination(filters);
  const where: Prisma.EmployeeBandAssignmentWhereInput = {
    tenantId,
    ...(bandIds ? { employeeBandId: { in: bandIds } } : {}),
    ...(filters.fromDate || filters.toDate
      ? {
          effectiveFrom: {
            ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
            ...(filters.toDate ? { lte: new Date(filters.toDate) } : {})
          }
        }
      : {}),
    employee: {
      is: {
        ...(filters.includeArchived ? {} : { archivedAt: null }),
        ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters.officeId ? { officeId: filters.officeId } : {}),
        ...buildEmployeeStatusFilter(filters.employeeStatus),
        ...(search
          ? {
              OR: [
                { displayName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { employeeCode: { contains: search, mode: 'insensitive' } }
              ]
            }
          : {})
      }
    }
  };
  const total = await prisma.employeeBandAssignment.count({ where });

  const assignments = await prisma.employeeBandAssignment.findMany({
    where,
    include: {
      employeeBand: true,
      employee: {
        select: {
          id: true,
          displayName: true,
          employeeCode: true,
          email: true
        }
      }
    },
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    skip: pagination.skip,
    take: pagination.pageSize
  });

  return {
    rows: await Promise.all(assignments.map(async (assignment) => {
      const previousAssignment = await prisma.employeeBandAssignment.findFirst({
        where: {
          tenantId,
          employeeId: assignment.employeeId,
          OR: [
            { effectiveFrom: { lt: assignment.effectiveFrom } },
            {
              effectiveFrom: assignment.effectiveFrom,
              createdAt: { lt: assignment.createdAt }
            }
          ]
        },
        include: { employeeBand: true },
        orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
      });

      return {
        ...formatBandHistoryEntry(assignment),
        employee: assignment.employee,
        previousEmployeeBand: previousAssignment
          ? formatEmployeeBand(previousAssignment.employeeBand)
          : null
      };
    })),
    pagination: { page: pagination.page, pageSize: pagination.pageSize, total, totalPages: Math.max(1, Math.ceil(total / pagination.pageSize)) }
  };
};

export const employeeBandUtils = {
  normalizeCode,
  normalizeName,
  normalizeOptionalString,
  extractPolicyNotes,
  validateSalaryRange,
  validateExperienceRange
};
