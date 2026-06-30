import { JobTitleStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';

const createJobTitleSchema = z.object({
  tenantId: z.string().min(1),
  title: z
    .string()
    .trim()
    .min(2, 'Job title must be at least 2 characters')
    .max(120, 'Job title must be 120 characters or fewer'),
  description: z
    .string()
    .trim()
    .max(240, 'Description must be 240 characters or fewer')
    .optional()
    .nullable(),
  status: z.nativeEnum(JobTitleStatus).optional()
});

const updateJobTitleSchema = z.object({
  jobTitleId: z.string().min(1),
  tenantId: z.string().min(1),
  title: z
    .string()
    .trim()
    .min(2, 'Job title must be at least 2 characters')
    .max(120, 'Job title must be 120 characters or fewer')
    .optional(),
  description: z
    .string()
    .trim()
    .max(240, 'Description must be 240 characters or fewer')
    .optional()
    .nullable(),
  status: z.nativeEnum(JobTitleStatus).optional()
});

type JobTitleContext = TenantScopedSession | PlatformAdminSession;

const ensureTenantScope = (tenantId: string, ctx: JobTitleContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Job title');
  }
};

const ensureJobTitleAdmin = (ctx: JobTitleContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for job-title management');
  }
};

const normalizeTitle = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const normalizeOptionalString = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const formatJobTitle = (jobTitle: {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  status: JobTitleStatus;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: jobTitle.id,
  tenantId: jobTitle.tenantId,
  title: jobTitle.title,
  description: jobTitle.description,
  status: jobTitle.status,
  createdAt: jobTitle.createdAt,
  updatedAt: jobTitle.updatedAt
});

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'job-titles',
    auditEvent: true,
    message,
    ...payload
  });
};

const ensureUniqueJobTitle = async (
  tenantId: string,
  title: string,
  jobTitleId?: string
) => {
  const duplicate = await prisma.jobTitle.findFirst({
    where: {
      tenantId,
      id: jobTitleId ? { not: jobTitleId } : undefined,
      title: {
        equals: title,
        mode: 'insensitive'
      }
    }
  });

  if (duplicate) {
    throw new ConflictError('Job title already exists for this tenant');
  }
};

const withEmployeeCounts = async (
  records: Array<{
    id: string;
    tenantId: string;
    title: string;
    description: string | null;
    status: JobTitleStatus;
    createdAt: Date;
    updatedAt: Date;
  }>
) => {
  if (!records.length) {
    return [];
  }

  const tenantId = records[0].tenantId;
  const employees = await prisma.employee.findMany({
    where: {
      tenantId,
      OR: [
        {
          jobTitleId: {
            in: records.map((record) => record.id)
          }
        },
        {
          designation: {
            in: records.map((record) => record.title)
          }
        }
      ]
    },
    select: {
      jobTitleId: true,
      designation: true
    }
  });

  const countsByJobTitleId = new Map<string, number>();
  const countsByTitle = new Map<string, number>();
  for (const employee of employees) {
    if (employee.jobTitleId) {
      countsByJobTitleId.set(
        employee.jobTitleId,
        (countsByJobTitleId.get(employee.jobTitleId) ?? 0) + 1
      );
    } else {
      const key = employee.designation?.toLowerCase();
      if (!key) {
        continue;
      }

      countsByTitle.set(key, (countsByTitle.get(key) ?? 0) + 1);
    }
  }

  return records.map((record) => ({
    id: record.id,
    tenantId: record.tenantId,
    title: record.title,
    description: record.description,
    status: record.status,
    employeeCount:
      countsByJobTitleId.get(record.id) ?? countsByTitle.get(record.title.toLowerCase()) ?? 0,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  }));
};

export const listJobTitles = async (tenantId: string, ctx: JobTitleContext) => {
  ensureJobTitleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const jobTitles = await prisma.jobTitle.findMany({
    where: {
      tenantId
    },
    orderBy: [{ status: 'asc' }, { title: 'asc' }]
  });

  return withEmployeeCounts(jobTitles);
};

export const getJobTitleById = async (
  jobTitleId: string,
  tenantId: string,
  ctx: JobTitleContext
) => {
  ensureJobTitleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const jobTitle = await prisma.jobTitle.findFirst({
    where: {
      id: jobTitleId,
      tenantId
    }
  });

  if (!jobTitle) {
    throw new NotFoundError('Job title', jobTitleId);
  }

  const [formatted] = await withEmployeeCounts([jobTitle]);
  return formatted;
};

export const createJobTitle = async (
  input: z.input<typeof createJobTitleSchema>,
  ctx: JobTitleContext
) => {
  ensureJobTitleAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createJobTitleSchema.parse(input);
  const normalizedTitle = normalizeTitle(parsedInput.title);
  await ensureUniqueJobTitle(parsedInput.tenantId, normalizedTitle);

  const jobTitle = await prisma.jobTitle.create({
    data: {
      tenantId: parsedInput.tenantId,
      title: normalizedTitle,
      description: normalizeOptionalString(parsedInput.description),
      status: parsedInput.status ?? 'active'
    }
  });

  logAuditEvent('Job title created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    jobTitleId: jobTitle.id
  });

  const [formatted] = await withEmployeeCounts([jobTitle]);
  return formatted;
};

export const updateJobTitle = async (
  input: z.input<typeof updateJobTitleSchema>,
  ctx: JobTitleContext
) => {
  ensureJobTitleAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateJobTitleSchema.parse(input);
  const existing = await prisma.jobTitle.findFirst({
    where: {
      id: parsedInput.jobTitleId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Job title', parsedInput.jobTitleId);
  }

  const nextTitle =
    parsedInput.title === undefined ? existing.title : normalizeTitle(parsedInput.title);
  await ensureUniqueJobTitle(parsedInput.tenantId, nextTitle, existing.id);

  const jobTitle = await prisma.$transaction(async (tx) => {
    const updatedJobTitle = await tx.jobTitle.update({
      where: {
        id: existing.id
      },
      data: {
        title: nextTitle,
        description:
          parsedInput.description === undefined
            ? existing.description
            : normalizeOptionalString(parsedInput.description),
        status: parsedInput.status ?? existing.status
      }
    });

    if (nextTitle !== existing.title) {
      await tx.employee.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          jobTitleId: existing.id
        },
        data: {
          designation: nextTitle
        }
      });
    }

    return updatedJobTitle;
  });

  logAuditEvent('Job title updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    jobTitleId: existing.id
  });

  const [formatted] = await withEmployeeCounts([jobTitle]);
  return formatted;
};

export const archiveJobTitle = async (
  jobTitleId: string,
  tenantId: string,
  ctx: JobTitleContext
) => {
  ensureJobTitleAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const existing = await prisma.jobTitle.findFirst({
    where: {
      id: jobTitleId,
      tenantId
    }
  });

  if (!existing) {
    throw new NotFoundError('Job title', jobTitleId);
  }

  const jobTitle = await prisma.jobTitle.update({
    where: {
      id: existing.id
    },
    data: {
      status: 'archived'
    }
  });

  logAuditEvent('Job title archived', {
    actorUserId: ctx.userId,
    tenantId,
    jobTitleId: existing.id
  });

  const [formatted] = await withEmployeeCounts([jobTitle]);
  return formatted;
};

export const jobTitleUtils = {
  normalizeTitle,
  normalizeOptionalString,
  formatJobTitle
};
