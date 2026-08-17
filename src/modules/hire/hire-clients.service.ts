import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  assertHireCapability,
  resolveHireCapabilities
} from '@/modules/hire/hire-authorization.service';
import {
  ensureHireTenantScope,
  recordHireActivity,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';
import { formatStructuredAddressText, normalizeStructuredAddress } from '@/shared/structured-address';

type HireContext = TenantScopedSession | PlatformAdminSession;

const statusSchema = z.enum(['active', 'inactive', 'archived']).default('active');
const childStatusSchema = z.enum(['active', 'inactive']).default('active');
const nullableString = (max = 240) => z.string().trim().max(max).optional().nullable();
const requiredString = (max = 240) => z.string().trim().min(1).max(max);
const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(15)
  .optional()
  .nullable()
  .transform((value) => value || null)
  .refine(
    (value) => value === null || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value),
    'GSTIN must be a valid 15-character GSTIN'
  );

const clientInputSchema = z.object({
  name: requiredString(180),
  code: requiredString(40).transform((value) => value.toUpperCase()),
  status: statusSchema,
  gstin: gstinSchema,
  accountOwnerMembershipId: nullableString(64),
  isInternalOrg: z.boolean().default(false)
});

const clientUpdateSchema = clientInputSchema.partial().extend({
  isInternalOrg: z.boolean().optional()
});

const locationInputSchema = z.object({
  label: requiredString(120),
  address: nullableString(1000),
  cityId: nullableString(64),
  status: childStatusSchema
});

const contactInputSchema = z.object({
  name: requiredString(160),
  roleTitle: nullableString(120),
  email: z.string().trim().email().optional().nullable(),
  phone: nullableString(40),
  isPrimary: z.boolean().default(false),
  status: childStatusSchema
});

const billingConfigInputSchema = z.object({
  defaultCommercialModel: z
    .enum([
      'none',
      'commission_placement',
      'contract_margin',
      'contract_plus_conversion',
      'management_fee'
    ])
    .default('commission_placement'),
  defaultRateBasis: nullableString(80),
  defaultRateValue: z.coerce.number().min(0).optional().nullable(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  conversionDefaultEligible: z.boolean().default(false),
  conversionDefaultWindowBasis: nullableString(80),
  conversionDefaultWindowDays: z.coerce.number().int().min(0).max(3650).optional().nullable(),
  conversionDefaultFeeBasis: nullableString(80),
  conversionDefaultFeeValue: z.coerce.number().min(0).optional().nullable(),
  replacementGuaranteeDays: z.coerce.number().int().min(0).max(3650).default(90),
  overheadPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  gstin: gstinSchema
});

const commercialModelBillingRules: Record<
  z.infer<typeof billingConfigInputSchema>['defaultCommercialModel'],
  {
    rateBasisValues: string[];
    showRate: boolean;
    showReplacement: boolean;
    showOverhead: boolean;
    showConversion: boolean;
  }
> = {
  none: {
    rateBasisValues: [],
    showRate: false,
    showReplacement: false,
    showOverhead: false,
    showConversion: false
  },
  commission_placement: {
    rateBasisValues: ['percent_annual_ctc', 'flat'],
    showRate: true,
    showReplacement: true,
    showOverhead: false,
    showConversion: false
  },
  contract_margin: {
    rateBasisValues: ['monthly_margin', 'fixed_per_resource'],
    showRate: true,
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  },
  contract_plus_conversion: {
    rateBasisValues: ['monthly_margin', 'fixed_per_resource'],
    showRate: true,
    showReplacement: true,
    showOverhead: true,
    showConversion: true
  },
  management_fee: {
    rateBasisValues: ['flat', 'fixed_per_resource'],
    showRate: true,
    showReplacement: false,
    showOverhead: true,
    showConversion: false
  }
};

const normalizeBillingConfigPayload = (
  payload: z.infer<typeof billingConfigInputSchema>
): z.infer<typeof billingConfigInputSchema> => {
  const rules = commercialModelBillingRules[payload.defaultCommercialModel];

  if (rules.showRate) {
    if (!payload.defaultRateBasis || !rules.rateBasisValues.includes(payload.defaultRateBasis)) {
      throw new ValidationError('Rate basis is not valid for the selected commercial model');
    }
  } else {
    payload.defaultRateBasis = null;
    payload.defaultRateValue = null;
  }

  if (!rules.showReplacement) {
    payload.replacementGuaranteeDays = 0;
  }

  if (!rules.showOverhead) {
    payload.overheadPercent = null;
  }

  if (!rules.showConversion) {
    payload.conversionDefaultEligible = false;
    payload.conversionDefaultWindowBasis = null;
    payload.conversionDefaultWindowDays = null;
    payload.conversionDefaultFeeBasis = null;
    payload.conversionDefaultFeeValue = null;
  } else if (payload.conversionDefaultEligible) {
    if (!payload.conversionDefaultWindowBasis || !payload.conversionDefaultWindowDays) {
      throw new ValidationError('Conversion window basis and days are required when conversion fee is eligible');
    }
    if (!payload.conversionDefaultFeeBasis || payload.conversionDefaultFeeValue === null || payload.conversionDefaultFeeValue === undefined) {
      throw new ValidationError('Conversion fee basis and value are required when conversion fee is eligible');
    }
  }

  return payload;
};

const roundEntrySchema = z.object({
  roundTypeId: z.string().trim().min(1),
  conductor: z.enum(['internal', 'client']),
  isCustom: z.boolean().default(false),
  customLabel: nullableString(120)
});

const roundConfigInputSchema = z.object({
  roleFamilyId: nullableString(64),
  orderedRounds: z.array(roundEntrySchema).default([]),
  status: childStatusSchema
});

const toDecimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

const toJsonValue = (item: unknown): Prisma.InputJsonValue | null => {
  if (item === null || item === undefined) {
    return null;
  }

  if (item instanceof Prisma.Decimal) {
    return item.toNumber();
  }

  if (item instanceof Date) {
    return item.toISOString();
  }

  if (
    typeof item === 'string' ||
    typeof item === 'boolean' ||
    (typeof item === 'number' && Number.isFinite(item))
  ) {
    return item;
  }

  if (Array.isArray(item)) {
    return item.map(toJsonValue) as Prisma.InputJsonArray;
  }

  if (typeof item === 'object') {
    return Object.fromEntries(
      Object.entries(item).map(([key, value]) => [key, toJsonValue(value)])
    ) as Prisma.InputJsonObject;
  }

  return String(item as string | number | boolean | symbol);
};

const formatRecord = <T extends Record<string, unknown>>(record: T) =>
  Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, toJsonValue(value)])
  ) as Prisma.InputJsonObject;

const ensureClientAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireClients');
};

const assertMembershipBelongsToTenant = async (
  tenantId: string,
  membershipId: string | null | undefined
) => {
  if (!membershipId) {
    return;
  }

  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      tenantId,
      status: 'active'
    },
    select: { id: true }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }
};

const assertCityBelongsToTenant = async (tenantId: string, cityId: string | null | undefined) => {
  if (!cityId) {
    return;
  }

  const city = await prisma.hireCity.findFirst({
    where: {
      id: cityId,
      tenantId,
      status: 'active'
    },
    select: { id: true }
  });

  if (!city) {
    throw new NotFoundError('Hire city', cityId);
  }
};

const assertRoleFamilyBelongsToTenant = async (
  tenantId: string,
  roleFamilyId: string | null | undefined
) => {
  if (!roleFamilyId) {
    return;
  }

  const roleFamily = await prisma.hireDesignation.findFirst({
    where: {
      id: roleFamilyId,
      tenantId,
      status: 'active'
    },
    select: { id: true }
  });

  if (!roleFamily) {
    throw new NotFoundError('Hire designation', roleFamilyId);
  }
};

const assertRoundTypesBelongToTenant = async (
  tenantId: string,
  orderedRounds: z.infer<typeof roundEntrySchema>[]
) => {
  const roundTypeIds = [...new Set(orderedRounds.map((round) => round.roundTypeId))];

  if (roundTypeIds.length === 0) {
    return;
  }

  const roundTypes = await prisma.hireRoundType.findMany({
    where: {
      id: { in: roundTypeIds },
      tenantId,
      status: 'active'
    },
    select: { id: true }
  });

  if (roundTypes.length !== roundTypeIds.length) {
    throw new ValidationError('Round config contains an invalid round type');
  }
};

const findClientOrThrow = async (tenantId: string, clientId: string) => {
  const client = await prisma.hireClient.findFirst({
    where: {
      id: clientId,
      tenantId
    },
    include: {
      accountOwner: {
        select: {
          id: true,
          user: { select: { email: true, displayName: true } }
        }
      },
      locations: { orderBy: { createdAt: 'asc' } },
      contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
      billingConfig: true,
      roundConfigs: { orderBy: { createdAt: 'asc' } }
    }
  });

  if (!client) {
    throw new NotFoundError('Hire client', clientId);
  }

  return client;
};

const normalizeCreateClientData = async (
  tenantId: string,
  input: Record<string, unknown>
) => {
  const payload = clientInputSchema.parse(input);
  await assertMembershipBelongsToTenant(tenantId, payload.accountOwnerMembershipId);

  return {
    ...payload,
    internalOrgKey: payload.isInternalOrg ? 'internal' : null
  };
};

const normalizeUpdateClientData = async (
  tenantId: string,
  input: Record<string, unknown>
) => {
  const payload = clientUpdateSchema.parse(input);
  await assertMembershipBelongsToTenant(tenantId, payload.accountOwnerMembershipId);

  return {
    ...payload,
    internalOrgKey: payload.isInternalOrg ? 'internal' : null
  };
};

export const listHireClients = async (
  tenantId: string,
  ctx: HireContext,
  filters: { includeArchived?: boolean; search?: string } = {}
) => {
  await ensureClientAccess(tenantId, ctx);
  const where: Prisma.HireClientWhereInput = {
    tenantId
  };

  if (!filters.includeArchived) {
    where.status = { not: 'archived' };
  }

  if (filters.search?.trim()) {
    const term = filters.search.trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { code: { contains: term, mode: 'insensitive' } }
    ];
  }

  const clients = await prisma.hireClient.findMany({
    where,
    include: {
      accountOwner: {
        select: {
          id: true,
          user: { select: { email: true, displayName: true } }
        }
      },
      billingConfig: true,
      _count: {
        select: {
          locations: true,
          contacts: true,
          roundConfigs: true
        }
      }
    },
    orderBy: [{ isInternalOrg: 'desc' }, { name: 'asc' }]
  });

  return { clients };
};

export const listHireClientReferenceData = async (tenantId: string, ctx: HireContext) => {
  await ensureClientAccess(tenantId, ctx);
  const [roundTypes, roleFamilies, memberships] = await Promise.all([
    prisma.hireRoundType.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    }),
    prisma.hireDesignation.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, code: true, roleFamily: true },
      orderBy: { roleFamily: 'asc' }
    }),
    prisma.membership.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, user: { select: { displayName: true, email: true } } },
      orderBy: { user: { displayName: 'asc' } }
    })
  ]);

  return { roundTypes, roleFamilies, memberships };
};

export const listClientRoundConfigs = async (
  tenantId: string,
  clientId: string,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  await findClientOrThrow(tenantId, clientId);
  const roundConfigs = await prisma.hireClientRoundConfig.findMany({
    where: { tenantId, clientId },
    orderBy: { createdAt: 'asc' }
  });

  return { roundConfigs };
};

export const getHireClient = async (tenantId: string, clientId: string, ctx: HireContext) => {
  await ensureClientAccess(tenantId, ctx);
  return { client: await findClientOrThrow(tenantId, clientId) };
};

export const createHireClient = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  const payload = await normalizeCreateClientData(tenantId, input);

  if (payload.isInternalOrg) {
    const existing = await prisma.hireClient.findFirst({
      where: { tenantId, isInternalOrg: true },
      select: { id: true }
    });

    if (existing) {
      throw new ConflictError('Internal organization client already exists');
    }
  }

  const client = await prisma.hireClient.create({
    data: {
      ...payload,
      tenantId
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_client',
      entityId: client.id,
      eventType: 'hire_client_created',
      metadata: formatRecord(client)
    },
    ctx
  );

  return { client };
};

export const updateHireClient = async (
  tenantId: string,
  clientId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  const existing = await findClientOrThrow(tenantId, clientId);
  const payload = await normalizeUpdateClientData(
    tenantId,
    { ...existing, ...input }
  );

  if (existing.isInternalOrg && payload.isInternalOrg === false) {
    throw new ValidationError('Internal organization client cannot be converted to external');
  }

  const client = await prisma.hireClient.update({
    where: { id: clientId },
    data: payload
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_client_updated',
      entityType: 'hire_client',
      entityId: clientId,
      before: formatRecord(existing),
      after: formatRecord(client)
    },
    ctx
  );

  return { client };
};

export const archiveHireClient = async (
  tenantId: string,
  clientId: string,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  const existing = await findClientOrThrow(tenantId, clientId);

  if (existing.isInternalOrg) {
    throw new ValidationError('Internal organization client cannot be archived');
  }

  const client = await prisma.hireClient.update({
    where: { id: clientId },
    data: { status: 'archived' }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_client',
      entityId: clientId,
      eventType: 'hire_client_archived',
      metadata: { beforeStatus: existing.status, afterStatus: client.status }
    },
    ctx
  );

  return { client };
};

export const ensureInternalOrgClient = async (tenantId: string, ctx: HireContext) => {
  await ensureClientAccess(tenantId, ctx);
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      name: true,
      settings: {
        select: {
          legalCompanyName: true,
          brandingName: true,
          officeAddressStreetName: true,
          officeAddressLandmark: true,
          officeAddressCity: true,
          officeAddressState: true,
          officeAddressPostalCode: true,
          officeAddressCountry: true
        }
      }
    }
  });
  const result = await syncInternalOrgClientFromTenantSettings({
    tenantId,
    tenantName: tenant?.name ?? 'Internal Organization',
    legalCompanyName: tenant?.settings?.legalCompanyName ?? null,
    brandingName: tenant?.settings?.brandingName ?? null,
    officeAddress: tenant?.settings ?? null
  });

  return { client: result.client, created: result.created };
};

type InternalOrgOfficeAddress = {
  officeAddressStreetName: string | null;
  officeAddressLandmark: string | null;
  officeAddressCity: string | null;
  officeAddressState: string | null;
  officeAddressPostalCode: string | null;
  officeAddressCountry: string | null;
};

type InternalHeadOfficeLocationStore = {
  upsert: (input: {
    where: {
      tenantId_clientId_systemKey: {
        tenantId: string;
        clientId: string;
        systemKey: string;
      };
    };
    update: { label: string; address: string | null; status: 'active' };
    create: {
      tenantId: string;
      clientId: string;
      systemKey: string;
      label: string;
      address: string | null;
      status: 'active';
    };
  }) => Promise<unknown>;
};

export const syncInternalOrgClientFromTenantSettings = async ({
  tenantId,
  tenantName,
  legalCompanyName,
  brandingName,
  officeAddress
}: {
  tenantId: string;
  tenantName: string;
  legalCompanyName: string | null;
  brandingName: string | null;
  officeAddress: InternalOrgOfficeAddress | null;
}) => {
  const name = legalCompanyName?.trim() || brandingName?.trim() || tenantName;
  const address = officeAddress
    ? formatStructuredAddressText(
        normalizeStructuredAddress({
          streetName: officeAddress.officeAddressStreetName,
          landmark: officeAddress.officeAddressLandmark,
          city: officeAddress.officeAddressCity,
          state: officeAddress.officeAddressState,
          postalCode: officeAddress.officeAddressPostalCode,
          country: officeAddress.officeAddressCountry
        })
      )
    : null;
  const existing = await prisma.hireClient.findFirst({
    where: { tenantId, isInternalOrg: true }
  });
  const client = existing
    ? await prisma.hireClient.update({ where: { id: existing.id }, data: { name } })
    : await prisma.hireClient.create({
        data: {
          tenantId,
          name,
          code: 'INTERNAL',
          status: 'active',
          isInternalOrg: true,
          internalOrgKey: 'internal'
        }
      });

  // The generated Prisma client gains `systemKey` when the accompanying migration is applied.
  const internalHeadOfficeLocations = prisma.hireClientLocation as unknown as InternalHeadOfficeLocationStore;
  await internalHeadOfficeLocations.upsert({
    where: {
      tenantId_clientId_systemKey: {
        tenantId,
        clientId: client.id,
        systemKey: 'internal_head_office'
      }
    },
    update: { label: 'Head Office', address, status: 'active' },
    create: {
      tenantId,
      clientId: client.id,
      systemKey: 'internal_head_office',
      label: 'Head Office',
      address,
      status: 'active'
    }
  });

  return { client, created: !existing };
};

export const addClientLocation = async (
  tenantId: string,
  clientId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  await findClientOrThrow(tenantId, clientId);
  const payload = locationInputSchema.parse(input);
  await assertCityBelongsToTenant(tenantId, payload.cityId);

  const location = await prisma.hireClientLocation.create({
    data: {
      ...payload,
      tenantId,
      clientId
    }
  });

  return { location };
};

export const updateClientLocation = async (
  tenantId: string,
  clientId: string,
  locationId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  const existing = await prisma.hireClientLocation.findFirst({
    where: { id: locationId, tenantId, clientId }
  });

  if (!existing) {
    throw new NotFoundError('Hire client location', locationId);
  }

  const payload = locationInputSchema.partial().parse(input);
  await assertCityBelongsToTenant(tenantId, payload.cityId);

  const location = await prisma.hireClientLocation.update({
    where: { id: locationId },
    data: payload
  });

  return { location };
};

export const addClientContact = async (
  tenantId: string,
  clientId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  await findClientOrThrow(tenantId, clientId);
  const payload = contactInputSchema.parse(input);

  const contact = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.hireClientContact.updateMany({
        where: { tenantId, clientId },
        data: { isPrimary: false }
      });
    }

    return tx.hireClientContact.create({
      data: {
        ...payload,
        tenantId,
        clientId
      }
    });
  });

  return { contact };
};

export const updateClientContact = async (
  tenantId: string,
  clientId: string,
  contactId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  const existing = await prisma.hireClientContact.findFirst({
    where: { id: contactId, tenantId, clientId }
  });

  if (!existing) {
    throw new NotFoundError('Hire client contact', contactId);
  }

  const payload = contactInputSchema.partial().parse(input);
  const contact = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.hireClientContact.updateMany({
        where: { tenantId, clientId, id: { not: contactId } },
        data: { isPrimary: false }
      });
    }

    return tx.hireClientContact.update({
      where: { id: contactId },
      data: payload
    });
  });

  return { contact };
};

export const upsertClientBillingConfig = async (
  tenantId: string,
  clientId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  await findClientOrThrow(tenantId, clientId);
  const payload = normalizeBillingConfigPayload(billingConfigInputSchema.parse(input));

  const data = {
    ...payload,
    defaultRateValue: toDecimalOrNull(payload.defaultRateValue),
    conversionDefaultFeeValue: toDecimalOrNull(payload.conversionDefaultFeeValue),
    overheadPercent: toDecimalOrNull(payload.overheadPercent)
  };
  const billingConfig = await prisma.hireClientBillingConfig.upsert({
    where: { tenantId_clientId: { tenantId, clientId } },
    update: data,
    create: {
      ...data,
      tenantId,
      clientId
    }
  });

  return { billingConfig };
};

export const upsertClientRoundConfig = async (
  tenantId: string,
  clientId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureClientAccess(tenantId, ctx);
  await findClientOrThrow(tenantId, clientId);
  const payload = roundConfigInputSchema.parse(input);
  await assertRoleFamilyBelongsToTenant(tenantId, payload.roleFamilyId);
  await assertRoundTypesBelongToTenant(tenantId, payload.orderedRounds);

  const existing = await prisma.hireClientRoundConfig.findFirst({
    where: {
      tenantId,
      clientId,
      roleFamilyId: payload.roleFamilyId ?? null
    }
  });
  const data = {
    roleFamilyId: payload.roleFamilyId,
    orderedRounds: payload.orderedRounds as Prisma.InputJsonValue,
    status: payload.status
  };
  const roundConfig = existing
    ? await prisma.hireClientRoundConfig.update({
        where: { id: existing.id },
        data
      })
    : await prisma.hireClientRoundConfig.create({
        data: {
          ...data,
          tenantId,
          clientId
        }
      });

  return { roundConfig };
};

export const hireClientsUtils = {
  clientInputSchema,
  billingConfigInputSchema,
  roundConfigInputSchema,
  formatRecord
};
