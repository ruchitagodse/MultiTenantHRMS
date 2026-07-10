import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const currentYear = new Date().getFullYear();

const listVendorFiltersSchema = z.object({
  includeArchived: z.boolean().optional(),
  search: z.string().trim().max(200).optional().nullable()
});

const vendorTextSchema = z.string().trim().max(180).optional().nullable();
const vendorShortTextSchema = z.string().trim().max(80).optional().nullable();
const vendorPhoneSchema = z.string().trim().max(40).optional().nullable();
const vendorLongTextSchema = z.string().trim().max(1000).optional().nullable();
const vendorRatingSchema = z.number().int().min(1).max(5).optional().nullable();
const vendorYearSchema = z.number().int().min(1900).max(currentYear + 1).optional().nullable();
const vendorPercentSchema = z.number().min(0).max(100).optional().nullable();

const vendorInputSchema = z.object({
  tenantId: z.string().min(1),
  vendorName: z.string().trim().min(2).max(180),
  vendorCode: z.string().trim().min(1).max(80),
  serviceCategory: vendorTextSchema,
  subCategory: vendorTextSchema,
  ownerName: vendorTextSchema,
  ownerNumber: vendorPhoneSchema,
  contactPerson: vendorTextSchema,
  email: z.string().trim().email().max(180).optional().nullable(),
  phone: vendorPhoneSchema,
  pocPhoneNumber: vendorPhoneSchema,
  gstNumber: vendorShortTextSchema,
  pan: vendorShortTextSchema,
  bankAccountNo: vendorShortTextSchema,
  accountName: vendorTextSchema,
  ifscCode: vendorShortTextSchema,
  paymentTerms: vendorTextSchema,
  rateCardReference: vendorTextSchema,
  tdsPercentageApplicable: vendorPercentSchema,
  billingAddress: vendorLongTextSchema,
  currentCity: vendorTextSchema,
  serviceLocation: vendorTextSchema,
  establishedYear: vendorYearSchema,
  vendorRating: vendorRatingSchema,
  introducedBy: vendorTextSchema,
  addressLine1: z.string().trim().max(200).optional().nullable(),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(40).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  notes: vendorLongTextSchema,
  remarks: vendorLongTextSchema
});

const updateVendorSchema = z.object({
  tenantId: z.string().min(1),
  vendorId: z.string().min(1),
  vendorName: z.string().trim().min(2).max(180).optional(),
  vendorCode: z.string().trim().min(1).max(80).optional().nullable(),
  serviceCategory: vendorTextSchema,
  subCategory: vendorTextSchema,
  ownerName: vendorTextSchema,
  ownerNumber: vendorPhoneSchema,
  contactPerson: vendorTextSchema,
  email: z.string().trim().email().max(180).optional().nullable(),
  phone: vendorPhoneSchema,
  pocPhoneNumber: vendorPhoneSchema,
  gstNumber: vendorShortTextSchema,
  pan: vendorShortTextSchema,
  bankAccountNo: vendorShortTextSchema,
  accountName: vendorTextSchema,
  ifscCode: vendorShortTextSchema,
  paymentTerms: vendorTextSchema,
  rateCardReference: vendorTextSchema,
  tdsPercentageApplicable: vendorPercentSchema,
  billingAddress: vendorLongTextSchema,
  currentCity: vendorTextSchema,
  serviceLocation: vendorTextSchema,
  establishedYear: vendorYearSchema,
  vendorRating: vendorRatingSchema,
  introducedBy: vendorTextSchema,
  addressLine1: z.string().trim().max(200).optional().nullable(),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(40).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  notes: vendorLongTextSchema,
  remarks: vendorLongTextSchema
});

const vendorUsageSchema = z.object({
  assetCount: z.number().int().nonnegative()
});

type VendorContext = TenantScopedSession;

type VendorRecord = {
  id: string;
  tenantId: string;
  vendorName: string;
  vendorCode: string | null;
  serviceCategory: string | null;
  subCategory: string | null;
  ownerName: string | null;
  ownerNumber: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  pocPhoneNumber: string | null;
  gstNumber: string | null;
  pan: string | null;
  bankAccountNo: string | null;
  accountName: string | null;
  ifscCode: string | null;
  paymentTerms: string | null;
  rateCardReference: string | null;
  tdsPercentageApplicable: Prisma.Decimal | null;
  billingAddress: string | null;
  currentCity: string | null;
  serviceLocation: string | null;
  establishedYear: number | null;
  vendorRating: number | null;
  introducedBy: string | null;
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
};

const normalizeText = (value: string) => value.trim().replace(/\s+/g, ' ');
const normalizeNullableText = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = normalizeText(value);
  return normalized.length > 0 ? normalized : null;
};
const normalizeVendorName = (value: string) => normalizeText(value);
const normalizeVendorCode = (value: string | null | undefined) => normalizeNullableText(value);
const normalizeEmail = (value: string | null | undefined) => {
  const normalized = normalizeNullableText(value);
  return normalized ? normalized.toLowerCase() : null;
};
const normalizeDecimal = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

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

const joinAddress = (line1: string | null, line2: string | null) => {
  const parts = [line1, line2].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(', ') : null;
};

const formatVendor = (vendor: VendorRecord, usageCount = 0) => ({
  id: vendor.id,
  tenantId: vendor.tenantId,
  vendorName: vendor.vendorName,
  vendorCode: vendor.vendorCode,
  serviceCategory: vendor.serviceCategory,
  subCategory: vendor.subCategory,
  ownerName: vendor.ownerName,
  ownerNumber: vendor.ownerNumber,
  contactPerson: vendor.contactPerson,
  email: vendor.email,
  phone: vendor.phone,
  pocPhoneNumber: vendor.pocPhoneNumber ?? vendor.phone,
  gstNumber: vendor.gstNumber,
  pan: vendor.pan,
  bankAccountNo: vendor.bankAccountNo,
  accountName: vendor.accountName,
  ifscCode: vendor.ifscCode,
  paymentTerms: vendor.paymentTerms,
  rateCardReference: vendor.rateCardReference,
  tdsPercentageApplicable: vendor.tdsPercentageApplicable?.toNumber() ?? null,
  billingAddress: vendor.billingAddress ?? joinAddress(vendor.addressLine1, vendor.addressLine2),
  currentCity: vendor.currentCity ?? vendor.city,
  serviceLocation: vendor.serviceLocation,
  establishedYear: vendor.establishedYear,
  vendorRating: vendor.vendorRating,
  introducedBy: vendor.introducedBy,
  addressLine1: vendor.addressLine1,
  addressLine2: vendor.addressLine2,
  city: vendor.city,
  state: vendor.state,
  postalCode: vendor.postalCode,
  country: vendor.country,
  taxId: vendor.taxId,
  website: vendor.website,
  notes: vendor.notes,
  remarks: vendor.notes,
  isActive: vendor.isActive,
  archivedAt: vendor.archivedAt?.toISOString() ?? null,
  createdAt: vendor.createdAt.toISOString(),
  updatedAt: vendor.updatedAt.toISOString(),
  usageCount
});

const addUsageCounts = async (tenantId: string, vendors: VendorRecord[]) => {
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

const resolveNotes = (
  remarks: string | null | undefined,
  notes: string | null | undefined
) => normalizeNullableText(remarks ?? notes);

function requireVendorCode(vendorCode: string | null): asserts vendorCode is string {
  if (!vendorCode) {
    throw new ValidationError('Vendor ID is required');
  }
}

const createVendorRecord = async (data: {
  tenantId: string;
  vendorName: string;
  vendorCode: string;
  serviceCategory: string | null;
  subCategory: string | null;
  ownerName: string | null;
  ownerNumber: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  pocPhoneNumber: string | null;
  gstNumber: string | null;
  pan: string | null;
  bankAccountNo: string | null;
  accountName: string | null;
  ifscCode: string | null;
  paymentTerms: string | null;
  rateCardReference: string | null;
  tdsPercentageApplicable: Prisma.Decimal | null;
  billingAddress: string | null;
  currentCity: string | null;
  serviceLocation: string | null;
  establishedYear: number | null;
  vendorRating: number | null;
  introducedBy: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  taxId: string | null;
  website: string | null;
  notes: string | null;
}) =>
  prisma.vendor.create({
    data
  });

export const listVendors = async (
  tenantId: string,
  session: VendorContext,
  filters?: z.input<typeof listVendorFiltersSchema>
) => {
  ensureTenantAdmin(tenantId, session);
  const parsed = listVendorFiltersSchema.parse(filters ?? {});
  const search = parsed.search?.trim();
  const numericSearch = search && /^\d+$/.test(search) ? Number(search) : null;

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
              { serviceCategory: { contains: search, mode: 'insensitive' as const } },
              { subCategory: { contains: search, mode: 'insensitive' as const } },
              { ownerName: { contains: search, mode: 'insensitive' as const } },
              { ownerNumber: { contains: search, mode: 'insensitive' as const } },
              { contactPerson: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
              { pocPhoneNumber: { contains: search, mode: 'insensitive' as const } },
              { gstNumber: { contains: search, mode: 'insensitive' as const } },
              { pan: { contains: search, mode: 'insensitive' as const } },
              { bankAccountNo: { contains: search, mode: 'insensitive' as const } },
              { accountName: { contains: search, mode: 'insensitive' as const } },
              { ifscCode: { contains: search, mode: 'insensitive' as const } },
              { paymentTerms: { contains: search, mode: 'insensitive' as const } },
              { rateCardReference: { contains: search, mode: 'insensitive' as const } },
              { billingAddress: { contains: search, mode: 'insensitive' as const } },
              { currentCity: { contains: search, mode: 'insensitive' as const } },
              { serviceLocation: { contains: search, mode: 'insensitive' as const } },
              { city: { contains: search, mode: 'insensitive' as const } },
              { state: { contains: search, mode: 'insensitive' as const } },
              { country: { contains: search, mode: 'insensitive' as const } },
              { introducedBy: { contains: search, mode: 'insensitive' as const } },
              { taxId: { contains: search, mode: 'insensitive' as const } },
              ...(numericSearch !== null
                ? [{ establishedYear: numericSearch }, { vendorRating: numericSearch }]
                : [])
            ]
          }
        : {})
    },
    orderBy: [{ isActive: 'desc' }, { vendorName: 'asc' }, { updatedAt: 'desc' }]
  });

  return addUsageCounts(tenantId, vendors);
};

export const getVendorById = async (vendorId: string, tenantId: string, session: VendorContext) => {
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

export const createVendor = async (input: z.input<typeof vendorInputSchema>, session: VendorContext) => {
  const parsed = vendorInputSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const vendorName = normalizeVendorName(parsed.vendorName);
  const vendorCode = normalizeVendorCode(parsed.vendorCode);
  requireVendorCode(vendorCode);

  const duplicate = await findDuplicateVendor(parsed.tenantId, vendorName, vendorCode);
  if (duplicate) {
    if (duplicate.vendorName.toLowerCase() === vendorName.toLowerCase()) {
      throw new ConflictError('Vendor name already exists for this tenant');
    }
    if (vendorCode && duplicate.vendorCode?.toLowerCase() === vendorCode.toLowerCase()) {
      throw new ConflictError('Vendor code already exists for this tenant');
    }
  }

  const vendor = await createVendorRecord({
    tenantId: parsed.tenantId,
    vendorName,
    vendorCode,
    serviceCategory: normalizeNullableText(parsed.serviceCategory),
    subCategory: normalizeNullableText(parsed.subCategory),
    ownerName: normalizeNullableText(parsed.ownerName),
    ownerNumber: normalizeNullableText(parsed.ownerNumber),
    contactPerson: normalizeNullableText(parsed.contactPerson),
    email: normalizeEmail(parsed.email),
    phone: normalizeNullableText(parsed.phone),
    pocPhoneNumber: normalizeNullableText(parsed.pocPhoneNumber),
    gstNumber: normalizeNullableText(parsed.gstNumber),
    pan: normalizeNullableText(parsed.pan),
    bankAccountNo: normalizeNullableText(parsed.bankAccountNo),
    accountName: normalizeNullableText(parsed.accountName),
    ifscCode: normalizeNullableText(parsed.ifscCode),
    paymentTerms: normalizeNullableText(parsed.paymentTerms),
    rateCardReference: normalizeNullableText(parsed.rateCardReference),
    tdsPercentageApplicable: normalizeDecimal(parsed.tdsPercentageApplicable),
    billingAddress: normalizeNullableText(parsed.billingAddress),
    currentCity: normalizeNullableText(parsed.currentCity),
    serviceLocation: normalizeNullableText(parsed.serviceLocation),
    establishedYear: parsed.establishedYear ?? null,
    vendorRating: parsed.vendorRating ?? null,
    introducedBy: normalizeNullableText(parsed.introducedBy),
    addressLine1: normalizeNullableText(parsed.addressLine1),
    addressLine2: normalizeNullableText(parsed.addressLine2),
    city: normalizeNullableText(parsed.city),
    state: normalizeNullableText(parsed.state),
    postalCode: normalizeNullableText(parsed.postalCode),
    country: normalizeNullableText(parsed.country),
    taxId: normalizeNullableText(parsed.taxId),
    website: normalizeNullableText(parsed.website),
    notes: resolveNotes(parsed.remarks, parsed.notes)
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

export const updateVendor = async (input: z.input<typeof updateVendorSchema>, session: VendorContext) => {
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
    parsed.vendorCode === undefined ? vendor.vendorCode : normalizeVendorCode(parsed.vendorCode);

  if (parsed.vendorCode !== undefined) {
    requireVendorCode(nextVendorCode);
  }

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
      serviceCategory:
        parsed.serviceCategory === undefined
          ? vendor.serviceCategory
          : normalizeNullableText(parsed.serviceCategory),
      subCategory:
        parsed.subCategory === undefined
          ? vendor.subCategory
          : normalizeNullableText(parsed.subCategory),
      ownerName:
        parsed.ownerName === undefined ? vendor.ownerName : normalizeNullableText(parsed.ownerName),
      ownerNumber:
        parsed.ownerNumber === undefined
          ? vendor.ownerNumber
          : normalizeNullableText(parsed.ownerNumber),
      contactPerson:
        parsed.contactPerson === undefined
          ? vendor.contactPerson
          : normalizeNullableText(parsed.contactPerson),
      email: parsed.email === undefined ? vendor.email : normalizeEmail(parsed.email),
      phone: parsed.phone === undefined ? vendor.phone : normalizeNullableText(parsed.phone),
      pocPhoneNumber:
        parsed.pocPhoneNumber === undefined
          ? vendor.pocPhoneNumber
          : normalizeNullableText(parsed.pocPhoneNumber),
      gstNumber:
        parsed.gstNumber === undefined ? vendor.gstNumber : normalizeNullableText(parsed.gstNumber),
      pan: parsed.pan === undefined ? vendor.pan : normalizeNullableText(parsed.pan),
      bankAccountNo:
        parsed.bankAccountNo === undefined
          ? vendor.bankAccountNo
          : normalizeNullableText(parsed.bankAccountNo),
      accountName:
        parsed.accountName === undefined
          ? vendor.accountName
          : normalizeNullableText(parsed.accountName),
      ifscCode:
        parsed.ifscCode === undefined ? vendor.ifscCode : normalizeNullableText(parsed.ifscCode),
      paymentTerms:
        parsed.paymentTerms === undefined
          ? vendor.paymentTerms
          : normalizeNullableText(parsed.paymentTerms),
      rateCardReference:
        parsed.rateCardReference === undefined
          ? vendor.rateCardReference
          : normalizeNullableText(parsed.rateCardReference),
      tdsPercentageApplicable:
        parsed.tdsPercentageApplicable === undefined
          ? vendor.tdsPercentageApplicable
          : normalizeDecimal(parsed.tdsPercentageApplicable),
      billingAddress:
        parsed.billingAddress === undefined
          ? vendor.billingAddress
          : normalizeNullableText(parsed.billingAddress),
      currentCity:
        parsed.currentCity === undefined
          ? vendor.currentCity
          : normalizeNullableText(parsed.currentCity),
      serviceLocation:
        parsed.serviceLocation === undefined
          ? vendor.serviceLocation
          : normalizeNullableText(parsed.serviceLocation),
      establishedYear:
        parsed.establishedYear === undefined ? vendor.establishedYear : parsed.establishedYear,
      vendorRating:
        parsed.vendorRating === undefined ? vendor.vendorRating : parsed.vendorRating,
      introducedBy:
        parsed.introducedBy === undefined
          ? vendor.introducedBy
          : normalizeNullableText(parsed.introducedBy),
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
      notes:
        parsed.remarks === undefined && parsed.notes === undefined
          ? vendor.notes
          : resolveNotes(parsed.remarks, parsed.notes)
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

  return formatVendor(
    updated,
    await prisma.asset.count({
      where: { tenantId: parsed.tenantId, vendorId: vendor.id }
    })
  );
};

export const archiveVendor = async (vendorId: string, tenantId: string, session: VendorContext) => {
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

  return formatVendor(
    archived,
    await prisma.asset.count({ where: { tenantId, vendorId } })
  );
};

export const restoreVendor = async (vendorId: string, tenantId: string, session: VendorContext) => {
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

  return formatVendor(
    restored,
    await prisma.asset.count({ where: { tenantId, vendorId } })
  );
};

export const listVendorUsage = async (vendorId: string, tenantId: string, session: VendorContext) => {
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
  normalizeEmail,
  normalizeDecimal
};
