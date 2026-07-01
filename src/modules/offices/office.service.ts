import { OfficeStatus } from '@prisma/client';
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

const createOfficeSchema = z.object({
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Office name must be at least 2 characters')
    .max(120, 'Office name must be 120 characters or fewer'),
  country: z
    .string()
    .trim()
    .min(2, 'Country must be at least 2 characters')
    .max(120, 'Country must be 120 characters or fewer'),
  timezone: z
    .string()
    .trim()
    .min(3, 'Timezone is required')
    .max(64, 'Timezone must be 64 characters or fewer'),
  contactNumber: z
    .string()
    .trim()
    .min(7, 'Contact number must be at least 7 characters')
    .max(32, 'Contact number must be 32 characters or fewer')
    .optional()
    .nullable(),
  contactEmail: z.string().trim().email('Contact email must be valid').optional().nullable(),
  isHq: z.boolean().optional()
});

const updateOfficeSchema = z.object({
  officeId: z.string().min(1),
  tenantId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, 'Office name must be at least 2 characters')
    .max(120, 'Office name must be 120 characters or fewer')
    .optional(),
  country: z
    .string()
    .trim()
    .min(2, 'Country must be at least 2 characters')
    .max(120, 'Country must be 120 characters or fewer')
    .optional(),
  timezone: z
    .string()
    .trim()
    .min(3, 'Timezone is required')
    .max(64, 'Timezone must be 64 characters or fewer')
    .optional(),
  contactNumber: z
    .string()
    .trim()
    .min(7, 'Contact number must be at least 7 characters')
    .max(32, 'Contact number must be 32 characters or fewer')
    .optional()
    .nullable(),
  contactEmail: z.string().trim().email('Contact email must be valid').optional().nullable(),
  isHq: z.boolean().optional()
});

type OfficeContext = TenantScopedSession | PlatformAdminSession;

const ensureTenantScope = (tenantId: string, ctx: OfficeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Office');
  }
};

const ensureOfficeAdmin = (ctx: OfficeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for office management');
  }
};

const normalizeOptionalString = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeName = (value: string) => value.trim();
const normalizeCountry = (value: string) => value.trim();

const assertValidTimezone = (timezone: string) => {
  try {
    Intl.DateTimeFormat(undefined, {
      timeZone: timezone
    });
  } catch {
    throw new ValidationError('Invalid timezone value');
  }
};

const formatOffice = (office: {
  id: string;
  tenantId: string;
  name: string;
  country: string;
  timezone: string;
  contactNumber: string | null;
  contactEmail: string | null;
  isHq: boolean;
  status: OfficeStatus;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: office.id,
  tenantId: office.tenantId,
  name: office.name,
  country: office.country,
  timezone: office.timezone,
  contactNumber: office.contactNumber,
  contactEmail: office.contactEmail,
  isHq: office.isHq,
  status: office.status,
  createdAt: office.createdAt,
  updatedAt: office.updatedAt
});

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'offices',
    auditEvent: true,
    message,
    ...payload
  });
};

const ensureUniqueOfficeName = async (
  tenantId: string,
  name: string,
  officeId?: string
) => {
  const duplicateOffice = await prisma.office.findFirst({
    where: {
      tenantId,
      id: officeId ? { not: officeId } : undefined,
      name: {
        equals: name,
        mode: 'insensitive'
      }
    }
  });

  if (duplicateOffice) {
    throw new ConflictError('Office name already exists for this tenant');
  }
};

export const listOffices = async (tenantId: string, ctx: OfficeContext) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const offices = await prisma.office.findMany({
    where: {
      tenantId
    },
    orderBy: [{ isHq: 'desc' }, { status: 'asc' }, { name: 'asc' }]
  });

  return offices.map(formatOffice);
};

export const getOfficeById = async (
  officeId: string,
  tenantId: string,
  ctx: OfficeContext
) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const office = await prisma.office.findFirst({
    where: {
      id: officeId,
      tenantId
    }
  });

  if (!office) {
    throw new NotFoundError('Office', officeId);
  }

  return formatOffice(office);
};

export const createOffice = async (
  input: z.input<typeof createOfficeSchema>,
  ctx: OfficeContext
) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createOfficeSchema.parse(input);
  const normalizedName = normalizeName(parsedInput.name);
  const normalizedCountry = normalizeCountry(parsedInput.country);
  const timezone = parsedInput.timezone.trim();
  assertValidTimezone(timezone);
  await ensureUniqueOfficeName(parsedInput.tenantId, normalizedName);

  const office = await prisma.$transaction(async (transaction) => {
    if (parsedInput.isHq) {
      await transaction.office.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          isHq: true
        },
        data: {
          isHq: false
        }
      });
    }

    return transaction.office.create({
      data: {
        tenantId: parsedInput.tenantId,
        name: normalizedName,
        country: normalizedCountry,
        timezone,
        contactNumber: normalizeOptionalString(parsedInput.contactNumber),
        contactEmail: normalizeOptionalString(parsedInput.contactEmail),
        isHq: parsedInput.isHq ?? false
      }
    });
  });

  logAuditEvent('Office created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    officeId: office.id
  });

  return formatOffice(office);
};

export const updateOffice = async (
  input: z.input<typeof updateOfficeSchema>,
  ctx: OfficeContext
) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateOfficeSchema.parse(input);
  const office = await prisma.office.findFirst({
    where: {
      id: parsedInput.officeId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!office) {
    throw new NotFoundError('Office', parsedInput.officeId);
  }

  const normalizedName = parsedInput.name
    ? normalizeName(parsedInput.name)
    : office.name;
  const normalizedCountry = parsedInput.country
    ? normalizeCountry(parsedInput.country)
    : office.country;
  const timezone = parsedInput.timezone?.trim() ?? office.timezone;
  assertValidTimezone(timezone);
  await ensureUniqueOfficeName(parsedInput.tenantId, normalizedName, office.id);

  const updatedOffice = await prisma.$transaction(async (transaction) => {
    if (parsedInput.isHq) {
      await transaction.office.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          id: {
            not: office.id
          },
          isHq: true
        },
        data: {
          isHq: false
        }
      });
    }

    const nextOffice = await transaction.office.update({
      where: {
        id: office.id
      },
      data: {
        name: normalizedName,
        country: normalizedCountry,
        timezone,
        contactNumber:
          parsedInput.contactNumber === undefined
            ? office.contactNumber
            : normalizeOptionalString(parsedInput.contactNumber),
        contactEmail:
          parsedInput.contactEmail === undefined
            ? office.contactEmail
            : normalizeOptionalString(parsedInput.contactEmail),
        isHq: parsedInput.isHq ?? office.isHq
      }
    });

    if (normalizedName !== office.name) {
      await transaction.employee.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          officeId: office.id
        },
        data: {
          office: normalizedName
        }
      });
    }

    return nextOffice;
  });

  logAuditEvent('Office updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    officeId: office.id
  });

  return formatOffice(updatedOffice);
};

export const archiveOffice = async (
  officeId: string,
  tenantId: string,
  ctx: OfficeContext
) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const office = await prisma.office.findFirst({
    where: {
      id: officeId,
      tenantId
    }
  });

  if (!office) {
    throw new NotFoundError('Office', officeId);
  }

  const linkedEmployeeCount = await prisma.employee.count({
    where: {
      tenantId,
      OR: [
        {
          officeId: office.id
        },
        {
          office: office.name
        }
      ]
    }
  });

  if (linkedEmployeeCount > 0) {
    throw new ConflictError(
      'Cannot archive "' +
        office.name +
        '" while ' +
        String(linkedEmployeeCount) +
        ' employee' +
        (linkedEmployeeCount === 1 ? '' : 's') +
        ' ' +
        (linkedEmployeeCount === 1 ? 'is' : 'are') +
        ' assigned to this office. Reassign them to another office first.'
    );
  }

  const archivedOffice = await prisma.office.update({
    where: {
      id: office.id
    },
    data: {
      status: 'archived',
      isHq: false
    }
  });

  logAuditEvent('Office archived', {
    actorUserId: ctx.userId,
    tenantId,
    officeId: office.id
  });

  return formatOffice(archivedOffice);
};

export const restoreOffice = async (
  officeId: string,
  tenantId: string,
  ctx: OfficeContext
) => {
  ensureOfficeAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const office = await prisma.office.findFirst({
    where: {
      id: officeId,
      tenantId
    }
  });

  if (!office) {
    throw new NotFoundError('Office', officeId);
  }

  const restoredOffice = await prisma.office.update({
    where: {
      id: office.id
    },
    data: {
      status: 'active'
    }
  });

  logAuditEvent('Office restored', {
    actorUserId: ctx.userId,
    tenantId,
    officeId: office.id
  });

  return formatOffice(restoredOffice);
};

export const officeUtils = {
  assertValidTimezone,
  normalizeOptionalString,
  normalizeName,
  normalizeCountry
};
