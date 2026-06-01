import { DepartmentStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/shared/db/prisma';
import { assertValidTimezone as validateTimezone } from '@/shared/config/timezones';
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

const createDepartmentSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(120, 'Department name must be 120 characters or fewer'),
  code: z
    .string()
    .trim()
    .min(2, 'Department code must be at least 2 characters')
    .max(32, 'Department code must be 32 characters or fewer')
    .optional()
    .nullable(),
  timezone: z
    .string()
    .trim()
    .min(3, 'Timezone is required')
    .max(64, 'Timezone must be 64 characters or fewer')
});

const updateDepartmentSchema = z.object({
  departmentId: z.string().min(1),
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(120, 'Department name must be 120 characters or fewer')
    .optional(),
  code: z
    .string()
    .trim()
    .min(2, 'Department code must be at least 2 characters')
    .max(32, 'Department code must be 32 characters or fewer')
    .optional()
    .nullable(),
  timezone: z
    .string()
    .trim()
    .min(3, 'Timezone is required')
    .max(64, 'Timezone must be 64 characters or fewer')
    .optional()
});

type DepartmentContext = TenantScopedSession | PlatformAdminSession;

const ensureTenantScope = (tenantId: string, ctx: DepartmentContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Department');
  }
};

const ensureDepartmentAdmin = (ctx: DepartmentContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for department management');
  }
};

const normalizeCode = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return trimmed ? trimmed.toUpperCase() : null;
};

const normalizeName = (value: string) => value.trim();
const assertValidTimezone = (timezone: string) => {
  try {
    validateTimezone(timezone);
  } catch {
    throw new ValidationError('Invalid timezone value');
  }
};

const formatDepartment = (
  department: {
    id: string;
    tenantId: string;
    name: string;
    code: string | null;
    timezone: string;
    status: DepartmentStatus;
    createdAt: Date;
    updatedAt: Date;
  }
) => ({
  id: department.id,
  tenantId: department.tenantId,
  name: department.name,
  code: department.code,
  timezone: department.timezone,
  status: department.status,
  createdAt: department.createdAt,
  updatedAt: department.updatedAt
});

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'departments',
    auditEvent: true,
    message,
    ...payload
  });
};

export const listDepartments = async (
  tenantId: string,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const departments = await prisma.department.findMany({
    where: {
      tenantId
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }]
  });

  return departments.map(formatDepartment);
};

export const getDepartmentById = async (
  departmentId: string,
  tenantId: string,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  return formatDepartment(department);
};

export const createDepartment = async (
  input: z.input<typeof createDepartmentSchema>,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createDepartmentSchema.parse(input);
  const normalizedName = normalizeName(parsedInput.name);
  const normalizedCode = normalizeCode(parsedInput.code);
  const timezone = parsedInput.timezone.trim();
  assertValidTimezone(timezone);

  const duplicateDepartment = await prisma.department.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      OR: [
        { name: { equals: normalizedName, mode: 'insensitive' } },
        ...(normalizedCode
          ? [{ code: { equals: normalizedCode, mode: 'insensitive' as const } }]
          : [])
      ]
    }
  });

  if (duplicateDepartment) {
    throw new ConflictError(
      duplicateDepartment.name.toLowerCase() === normalizedName.toLowerCase()
        ? 'Department name already exists for this tenant'
        : 'Department code already exists for this tenant'
    );
  }

  const department = await prisma.department.create({
    data: {
      tenantId: parsedInput.tenantId,
      name: normalizedName,
      code: normalizedCode,
      timezone
    }
  });

  logAuditEvent('Department created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    departmentId: department.id
  });

  return formatDepartment(department);
};

export const updateDepartment = async (
  input: z.input<typeof updateDepartmentSchema>,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateDepartmentSchema.parse(input);
  const department = await prisma.department.findFirst({
    where: {
      id: parsedInput.departmentId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', parsedInput.departmentId);
  }

  const normalizedName = parsedInput.name
    ? normalizeName(parsedInput.name)
    : department.name;
  const normalizedCode =
    parsedInput.code === undefined
      ? department.code
      : normalizeCode(parsedInput.code);
  const timezone = parsedInput.timezone?.trim() ?? department.timezone;
  assertValidTimezone(timezone);

  const duplicateDepartment = await prisma.department.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      id: {
        not: department.id
      },
      OR: [
        { name: { equals: normalizedName, mode: 'insensitive' } },
        ...(normalizedCode
          ? [{ code: { equals: normalizedCode, mode: 'insensitive' as const } }]
          : [])
      ]
    }
  });

  if (duplicateDepartment) {
    throw new ConflictError(
      duplicateDepartment.name.toLowerCase() === normalizedName.toLowerCase()
        ? 'Department name already exists for this tenant'
        : 'Department code already exists for this tenant'
    );
  }

  const updatedDepartment = await prisma.department.update({
    where: {
      id: department.id
    },
    data: {
      name: normalizedName,
      code: normalizedCode,
      timezone
    }
  });

  logAuditEvent('Department updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    departmentId: department.id
  });

  return formatDepartment(updatedDepartment);
};

export const archiveDepartment = async (
  departmentId: string,
  tenantId: string,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  if (department.status === 'archived') {
    throw new ConflictError('Department is already archived');
  }

  const archivedDepartment = await prisma.department.update({
    where: {
      id: department.id
    },
    data: {
      status: 'archived'
    }
  });

  logAuditEvent('Department archived', {
    actorUserId: ctx.userId,
    tenantId,
    departmentId: department.id
  });

  return formatDepartment(archivedDepartment);
};

export const restoreDepartment = async (
  departmentId: string,
  tenantId: string,
  ctx: DepartmentContext
) => {
  ensureDepartmentAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  if (department.status === 'active') {
    throw new ConflictError('Department is already active');
  }

  const restoredDepartment = await prisma.department.update({
    where: {
      id: department.id
    },
    data: {
      status: 'active'
    }
  });

  logAuditEvent('Department restored', {
    actorUserId: ctx.userId,
    tenantId,
    departmentId: department.id
  });

  return formatDepartment(restoredDepartment);
};

export const departmentUtils = {
  normalizeCode,
  normalizeName,
  assertValidTimezone
};
