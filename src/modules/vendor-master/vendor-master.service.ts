import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const listVendorFiltersSchema = z.object({
  includeArchived: z.boolean().optional(),
  search: z.string().trim().max(200).optional().nullable()
});

const vendorInputSchema = z.object({
  tenantId: z.string().min(1),
  vendorName: z.string().trim().min(2).max(180),
  vendorCode: z.string().trim().min(1).max(80).optional().nullable(),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().email().max(180).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  addressLine1: z.string().trim().max(200).optional().nullable(),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(40).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable()
});

const updateVendorSchema = z.object({
  tenantId: z.string().min(1),
  vendorId: z.string().min(1),
  vendorName: z.string().trim().min(2).max(180).optional(),
  vendorCode: z.string().trim().min(1).max(80).optional().nullable(),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().email().max(180).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  addressLine1: z.string().trim().max(200).optional().nullable(),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(40).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable()
});

const vendorUsageSchema = z.object({
  assetCount: z.number().int().nonnegative()
});

type VendorContext = TenantScopedSession;

const normalizeText = (value: string) => value.trim().replace(/\s+/g, ' ');
const normalizeNullableText = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = normalizeText(value);
  return normalized.length > 0 ? normalized : null;
};
const normalizeVendorName = (value: string) => normalizeText(value);
const normalizeVendorCode = (value: string | null | undefined) =>
  normalizeNullableText(value);
const normalizeEmail = (value: string | null | undefined) => {
  const normalized = normalizeNullableText(value);
  return normalized ? normalized.toLowerCase() : null;
};

const ensureTenantAdmin = (tenantId: string, session: VendorContext) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for vendor management');
  }

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Vendor');
  }
};

const findDuplicateVendor = async (
  tenantId: string,
  vendorName: string,
  vendorCode: string | null,
  excludeVendorId?: string
) =>
  prisma.vendor.findFirst({
    where: {
      tenantId,
      ...(excludeVendorId ? { id: { not: excludeVendorId } } : {}),
      OR: [
        { vendorName: { equals: vendorName, mode: 'insensitive' as const } },
        ...(vendorCode
          ? [{ vendorCode: { equals: vendorCode, mode: 'insensitive' as const } }]
          : [])
      ]
    },
    select: {
      id: true,
      vendorName: true,
      vendorCode: true
    }
  });

const formatVendor = (
  vendor: {
    id: string;
    tenantId: string;
    vendorName: string;
    vendorCode: string | null;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    taxId: string | null;
    website: string | null;
    notes: string | null;
    isActive: boolean;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  usageCount = 0
) => ({
  id: vendor.id,
  tenantId: vendor.tenantId,
  vendorName: vendor.vendorName,
  vendorCode: vendor.vendorCode,
  contactPerson: vendor.contactPerson,
  email: vendor.email,
  phone: vendor.phone,
  addressLine1: vendor.addressLine1,
  addressLine2: vendor.addressLine2,
  city: vendor.city,
  state: vendor.state,
  postalCode: vendor.postalCode,
  country: vendor.country,
  taxId: vendor.taxId,
  website: vendor.website,
  notes: vendor.notes,
  isActive: vendor.isActive,
  archivedAt: vendor.archivedAt?.toISOString() ?? null,
  createdAt: vendor.createdAt.toISOString(),
  updatedAt: vendor.updatedAt.toISOString(),
  usageCount
});

const addUsageCounts = async (
  tenantId: string,
  vendors: Array<{
    id: string;
    tenantId: string;
    vendorName: string;
    vendorCode: string | null;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    taxId: string | null;
    website: string | null;
    notes: string | null;
    isActive: boolean;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>
) => {
  if (vendors.length === 0) {
    return [];
  }

  const counts = await prisma.asset.groupBy({
    by: ['vendorId'],
    where: {
      tenantId,
      vendorId: {
        in: vendors.map((vendor) => vendor.id)
      }
    },
    _count: {
      _all: true
    }
  });

  const usageByVendorId = new Map(
    counts
      .filter((item) => item.vendorId)
      .map((item) => [item.vendorId as string, item._count._all])
  );

  return vendors.map((vendor) => formatVendor(vendor, usageByVendorId.get(vendor.id) ?? 0));
};

export const listVendors = async (
  tenantId: string,
  session: VendorContext,
  filters?: z.input<typeof listVendorFiltersSchema>
) => {
  ensureTenantAdmin(tenantId, session);
  const parsed = listVendorFiltersSchema.parse(filters ?? {});
  const search = parsed.search?.trim();

  const vendors = await prisma.vendor.findMany({
    where: {
      tenantId,
      ...(parsed.includeArchived
        ? {}
        : {
            isActive: true,
            archivedAt: null
          }),
      ...(search
        ? {
            OR: [
              { vendorName: { contains: search, mode: 'insensitive' as const } },
              { vendorCode: { contains: search, mode: 'insensitive' as const } },
              { contactPerson: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
              { city: { contains: search, mode: 'insensitive' as const } },
              { state: { contains: search, mode: 'insensitive' as const } },
              { country: { contains: search, mode: 'insensitive' as const } }
            ]
          }
        : {})
    },
    orderBy: [{ isActive: 'desc' }, { vendorName: 'asc' }, { updatedAt: 'desc' }]
  });

  return addUsageCounts(tenantId, vendors);
};

export const getVendorById = async (
  vendorId: string,
  tenantId: string,
  session: VendorContext
) => {
  ensureTenantAdmin(tenantId, session);

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  const assetCount = await prisma.asset.count({
    where: {
      tenantId,
      vendorId
    }
  });

  return formatVendor(vendor, assetCount);
};

export const createVendor = async (
  input: z.input<typeof vendorInputSchema>,
  session: VendorContext
) => {
  const parsed = vendorInputSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const vendorName = normalizeVendorName(parsed.vendorName);
  const vendorCode = normalizeVendorCode(parsed.vendorCode);

  const duplicate = await findDuplicateVendor(parsed.tenantId, vendorName, vendorCode);
  if (duplicate) {
    if (duplicate.vendorName.toLowerCase() === vendorName.toLowerCase()) {
      throw new ConflictError('Vendor name already exists for this tenant');
    }
    if (vendorCode && duplicate.vendorCode?.toLowerCase() === vendorCode.toLowerCase()) {
      throw new ConflictError('Vendor code already exists for this tenant');
    }
  }

  const vendor = await prisma.vendor.create({
    data: {
      tenantId: parsed.tenantId,
      vendorName,
      vendorCode,
      contactPerson: normalizeNullableText(parsed.contactPerson),
      email: normalizeEmail(parsed.email),
      phone: normalizeNullableText(parsed.phone),
      addressLine1: normalizeNullableText(parsed.addressLine1),
      addressLine2: normalizeNullableText(parsed.addressLine2),
      city: normalizeNullableText(parsed.city),
      state: normalizeNullableText(parsed.state),
      postalCode: normalizeNullableText(parsed.postalCode),
      country: normalizeNullableText(parsed.country),
      taxId: normalizeNullableText(parsed.taxId),
      website: normalizeNullableText(parsed.website),
      notes: normalizeNullableText(parsed.notes)
    }
  });

  logger.info({
    service: 'vendor-master',
    auditEvent: true,
    message: 'Vendor created',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    vendorId: vendor.id
  });

  return formatVendor(vendor, 0);
};

export const updateVendor = async (
  input: z.input<typeof updateVendorSchema>,
  session: VendorContext
) => {
  const parsed = updateVendorSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: parsed.vendorId,
      tenantId: parsed.tenantId
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', parsed.vendorId);
  }

  if (vendor.archivedAt || !vendor.isActive) {
    throw new ValidationError('Archived vendors are read-only; restore before editing');
  }

  const nextVendorName =
    parsed.vendorName === undefined ? vendor.vendorName : normalizeVendorName(parsed.vendorName);
  const nextVendorCode =
    parsed.vendorCode === undefined
      ? vendor.vendorCode
      : normalizeVendorCode(parsed.vendorCode);

  const duplicate = await findDuplicateVendor(
    parsed.tenantId,
    nextVendorName,
    nextVendorCode,
    vendor.id
  );

  if (duplicate) {
    if (duplicate.vendorName.toLowerCase() === nextVendorName.toLowerCase()) {
      throw new ConflictError('Vendor name already exists for this tenant');
    }
    if (nextVendorCode && duplicate.vendorCode?.toLowerCase() === nextVendorCode.toLowerCase()) {
      throw new ConflictError('Vendor code already exists for this tenant');
    }
  }

  const updated = await prisma.vendor.update({
    where: { id: vendor.id },
    data: {
      vendorName: nextVendorName,
      vendorCode: nextVendorCode,
      contactPerson:
        parsed.contactPerson === undefined
          ? vendor.contactPerson
          : normalizeNullableText(parsed.contactPerson),
      email: parsed.email === undefined ? vendor.email : normalizeEmail(parsed.email),
      phone:
        parsed.phone === undefined ? vendor.phone : normalizeNullableText(parsed.phone),
      addressLine1:
        parsed.addressLine1 === undefined
          ? vendor.addressLine1
          : normalizeNullableText(parsed.addressLine1),
      addressLine2:
        parsed.addressLine2 === undefined
          ? vendor.addressLine2
          : normalizeNullableText(parsed.addressLine2),
      city: parsed.city === undefined ? vendor.city : normalizeNullableText(parsed.city),
      state: parsed.state === undefined ? vendor.state : normalizeNullableText(parsed.state),
      postalCode:
        parsed.postalCode === undefined
          ? vendor.postalCode
          : normalizeNullableText(parsed.postalCode),
      country: parsed.country === undefined ? vendor.country : normalizeNullableText(parsed.country),
      taxId: parsed.taxId === undefined ? vendor.taxId : normalizeNullableText(parsed.taxId),
      website: parsed.website === undefined ? vendor.website : normalizeNullableText(parsed.website),
      notes: parsed.notes === undefined ? vendor.notes : normalizeNullableText(parsed.notes)
    }
  });

  logger.info({
    service: 'vendor-master',
    auditEvent: true,
    message: 'Vendor updated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    vendorId: vendor.id
  });

  return formatVendor(updated, await prisma.asset.count({ where: { tenantId: parsed.tenantId, vendorId: vendor.id } }));
};

export const archiveVendor = async (
  vendorId: string,
  tenantId: string,
  session: VendorContext
) => {
  ensureTenantAdmin(tenantId, session);

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  if (vendor.archivedAt || !vendor.isActive) {
    throw new ValidationError('Vendor is already archived');
  }

  const archived = await prisma.vendor.update({
    where: { id: vendor.id },
    data: {
      isActive: false,
      archivedAt: new Date()
    }
  });

  logger.info({
    service: 'vendor-master',
    auditEvent: true,
    message: 'Vendor archived',
    tenantId,
    actorUserId: session.userId,
    vendorId
  });

  return formatVendor(archived, await prisma.asset.count({ where: { tenantId, vendorId } }));
};

export const restoreVendor = async (
  vendorId: string,
  tenantId: string,
  session: VendorContext
) => {
  ensureTenantAdmin(tenantId, session);

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  if (!vendor.archivedAt && vendor.isActive) {
    throw new ValidationError('Vendor is already active');
  }

  const restored = await prisma.vendor.update({
    where: { id: vendor.id },
    data: {
      isActive: true,
      archivedAt: null
    }
  });

  logger.info({
    service: 'vendor-master',
    auditEvent: true,
    message: 'Vendor restored',
    tenantId,
    actorUserId: session.userId,
    vendorId
  });

  return formatVendor(restored, await prisma.asset.count({ where: { tenantId, vendorId } }));
};

export const listVendorUsage = async (
  vendorId: string,
  tenantId: string,
  session: VendorContext
) => {
  ensureTenantAdmin(tenantId, session);

  const vendor = await prisma.vendor.findFirst({
    where: {
      id: vendorId,
      tenantId
    }
  });

  if (!vendor) {
    throw new NotFoundError('Vendor', vendorId);
  }

  const usage = vendorUsageSchema.parse({
    assetCount: await prisma.asset.count({
      where: {
        tenantId,
        vendorId
      }
    })
  });

  return usage;
};

export const vendorMasterUtils = {
  listVendorFiltersSchema,
  vendorInputSchema,
  updateVendorSchema,
  normalizeVendorName,
  normalizeVendorCode,
  normalizeNullableText,
  normalizeEmail
};
