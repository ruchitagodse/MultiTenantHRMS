import { z } from 'zod';
import { cache } from 'react';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  formatStructuredAddressText,
  normalizeStructuredAddress,
  parseLegacyAddressText,
  type StructuredAddressForm,
  type StructuredAddressValue
} from '@/shared/structured-address';

const DEFAULT_TIMEZONE = 'Asia/Calcutta';
const DEFAULT_DATE_FORMAT = 'dd-mmm-yyyy';
const DEFAULT_TIME_FORMAT = '12h';
const DISPLAY_DATE_FORMATS = ['dd-mmm-yyyy', 'dd-mm-yyyy', 'mm-dd-yyyy', 'yyyy-mm-dd'] as const;
const DISPLAY_TIME_FORMATS = ['12h', '24h'] as const;

type TenantSettingsLike = {
  tenantId: string;
  legalCompanyName: string | null;
  industryType: string | null;
  companySize: string | null;
  registeredAddress: string | null;
  officeAddressStreetName: string | null;
  officeAddressLandmark: string | null;
  officeAddressCity: string | null;
  officeAddressState: string | null;
  officeAddressPostalCode: string | null;
  officeAddressCountry: string | null;
  commuteAddressStreetName: string | null;
  commuteAddressLandmark: string | null;
  commuteAddressCity: string | null;
  commuteAddressState: string | null;
  commuteAddressPostalCode: string | null;
  commuteAddressCountry: string | null;
  commuteAddressSameAsOffice: boolean;
  adminMobileNumber: string | null;
  brandingName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  panNumber: string | null;
  gstNumber: string | null;
  defaultTimezone: string;
  dateFormat: string;
  timeFormat: string;
  onboardingCompleted: boolean;
};

const colorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, {
    message: 'Color must be a hex value like #0b6e69'
  })
  .optional()
  .nullable();

const panNumberSchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, {
    message: 'PAN must be in format AAAAA9999A'
  });

const gstNumberSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, {
    message: 'GST must be a valid 15-character GSTIN'
  });

const upsertTenantSettingsSchema = z.object({
  tenantId: z.string().min(1),
  legalCompanyName: z.string().trim().min(2, 'Legal company name must be at least 2 characters').max(160, 'Legal company name must be 160 characters or fewer').optional(),
  industryType: z.string().trim().min(2, 'Industry type must be at least 2 characters').max(120, 'Industry type must be 120 characters or fewer').optional(),
  companySize: z.string().trim().min(1, 'Company size is required when provided').max(64, 'Company size must be 64 characters or fewer').optional(),
  registeredAddress: z.string().trim().min(5, 'Registered address must be at least 5 characters').max(300, 'Registered address must be 300 characters or fewer').optional(),
  officeAddressStreetName: z.string().trim().max(120).optional().nullable(),
  officeAddressLandmark: z.string().trim().max(120).optional().nullable(),
  officeAddressCity: z.string().trim().max(120).optional().nullable(),
  officeAddressState: z.string().trim().max(120).optional().nullable(),
  officeAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  officeAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressStreetName: z.string().trim().max(120).optional().nullable(),
  commuteAddressLandmark: z.string().trim().max(120).optional().nullable(),
  commuteAddressCity: z.string().trim().max(120).optional().nullable(),
  commuteAddressState: z.string().trim().max(120).optional().nullable(),
  commuteAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  commuteAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressSameAsOffice: z.boolean().default(true),
  adminMobileNumber: z.string().trim().min(7, 'Admin mobile number must be at least 7 characters').max(32, 'Admin mobile number must be 32 characters or fewer').optional(),
  brandingName: z.string().trim().min(2, 'Branding name must be at least 2 characters').max(120, 'Branding name must be 120 characters or fewer').optional(),
  logoUrl: z.string().url('Logo URL must be a valid URL').optional().nullable(),
  primaryColor: colorSchema,
  secondaryColor: colorSchema,
  panNumber: panNumberSchema.optional().nullable(),
  gstNumber: gstNumberSchema.optional().nullable(),
  defaultTimezone: z.string().trim().min(3, 'Business timezone is required').max(64, 'Business timezone must be 64 characters or fewer'),
  dateFormat: z.enum(DISPLAY_DATE_FORMATS).default(DEFAULT_DATE_FORMAT),
  timeFormat: z.enum(DISPLAY_TIME_FORMATS).default(DEFAULT_TIME_FORMAT)
});

const settingsDefaults = {
  legalCompanyName: null,
  industryType: null,
  companySize: null,
  registeredAddress: null,
  officeAddressStreetName: null,
  officeAddressLandmark: null,
  officeAddressCity: null,
  officeAddressState: null,
  officeAddressPostalCode: null,
  officeAddressCountry: null,
  commuteAddressStreetName: null,
  commuteAddressLandmark: null,
  commuteAddressCity: null,
  commuteAddressState: null,
  commuteAddressPostalCode: null,
  commuteAddressCountry: null,
  commuteAddressSameAsOffice: true,
  adminMobileNumber: null,
  brandingName: null,
  logoUrl: null,
  primaryColor: null,
  secondaryColor: null,
  panNumber: null,
  gstNumber: null,
  defaultTimezone: DEFAULT_TIMEZONE,
  dateFormat: DEFAULT_DATE_FORMAT,
  timeFormat: DEFAULT_TIME_FORMAT,
  onboardingCompleted: false
} satisfies Pick<
  TenantSettingsLike,
  | 'legalCompanyName'
  | 'industryType'
  | 'companySize'
  | 'registeredAddress'
  | 'officeAddressStreetName'
  | 'officeAddressLandmark'
  | 'officeAddressCity'
  | 'officeAddressState'
  | 'officeAddressPostalCode'
  | 'officeAddressCountry'
  | 'commuteAddressStreetName'
  | 'commuteAddressLandmark'
  | 'commuteAddressCity'
  | 'commuteAddressState'
  | 'commuteAddressPostalCode'
  | 'commuteAddressCountry'
  | 'commuteAddressSameAsOffice'
  | 'adminMobileNumber'
  | 'brandingName'
  | 'logoUrl'
  | 'primaryColor'
  | 'secondaryColor'
  | 'panNumber'
  | 'gstNumber'
  | 'defaultTimezone'
  | 'dateFormat'
  | 'timeFormat'
  | 'onboardingCompleted'
>;

const ensureTenantScope = (
  tenantId: string,
  session: TenantScopedSession | PlatformAdminSession
) => {
  if (session.scope === 'platform') {
    return;
  }

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant settings', tenantId);
  }
};

const ensureTenantAdmin = (
  session: TenantScopedSession | PlatformAdminSession
) => {
  if (session.scope === 'platform') {
    return;
  }

  if (session.role !== 'tenant_admin') {
    throw new NotFoundError('Tenant settings');
  }
};

const assertValidTimezone = (timezone: string) => {
  try {
    Intl.DateTimeFormat(undefined, {
      timeZone: timezone
    });
  } catch {
    throw new ValidationError('Invalid timezone value');
  }
};

const formatAddress = (value: StructuredAddressValue | null | undefined) =>
  formatStructuredAddressText(value);

const hasAddressValue = (value: StructuredAddressForm) =>
  Boolean(
    value.streetName ||
      value.landmark ||
      value.city ||
      value.state ||
      value.postalCode ||
      value.country
  );

const resolveOfficeAddress = (settings: {
  officeAddressStreetName: string | null;
  officeAddressLandmark: string | null;
  officeAddressCity: string | null;
  officeAddressState: string | null;
  officeAddressPostalCode: string | null;
  officeAddressCountry: string | null;
  registeredAddress: string | null;
}) => {
  const structuredOffice = normalizeStructuredAddress({
    streetName: settings.officeAddressStreetName,
    landmark: settings.officeAddressLandmark,
    city: settings.officeAddressCity,
    state: settings.officeAddressState,
    postalCode: settings.officeAddressPostalCode,
    country: settings.officeAddressCountry
  });

  return hasAddressValue(structuredOffice)
    ? structuredOffice
    : parseLegacyAddressText(settings.registeredAddress);
};

const resolveCommuteAddress = (settings: {
  commuteAddressStreetName: string | null;
  commuteAddressLandmark: string | null;
  commuteAddressCity: string | null;
  commuteAddressState: string | null;
  commuteAddressPostalCode: string | null;
  commuteAddressCountry: string | null;
  commuteAddressSameAsOffice: boolean | null;
  officeAddress: StructuredAddressForm;
}) => {
  if (settings.commuteAddressSameAsOffice ?? true) {
    return { ...settings.officeAddress };
  }

  return normalizeStructuredAddress({
    streetName: settings.commuteAddressStreetName,
    landmark: settings.commuteAddressLandmark,
    city: settings.commuteAddressCity,
    state: settings.commuteAddressState,
    postalCode: settings.commuteAddressPostalCode,
    country: settings.commuteAddressCountry
  });
};

const resolveEffectiveSettings = cache(async (tenantId: string) => {
  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    },
    include: {
      settings: true
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', tenantId);
  }

  const settings = tenant.settings as TenantSettingsLike | null;

  return {
    tenantId: tenant.id,
    legalCompanyName: settings?.legalCompanyName ?? settingsDefaults.legalCompanyName,
    industryType: settings?.industryType ?? settingsDefaults.industryType,
    companySize: settings?.companySize ?? settingsDefaults.companySize,
    registeredAddress:
      settings?.registeredAddress ??
      formatAddress(
        resolveOfficeAddress({
          officeAddressStreetName: settings?.officeAddressStreetName ?? null,
          officeAddressLandmark: settings?.officeAddressLandmark ?? null,
          officeAddressCity: settings?.officeAddressCity ?? null,
          officeAddressState: settings?.officeAddressState ?? null,
          officeAddressPostalCode: settings?.officeAddressPostalCode ?? null,
          officeAddressCountry: settings?.officeAddressCountry ?? null,
          registeredAddress: settings?.registeredAddress ?? null
        })
      ),
    officeAddress: resolveOfficeAddress({
      officeAddressStreetName: settings?.officeAddressStreetName ?? null,
      officeAddressLandmark: settings?.officeAddressLandmark ?? null,
      officeAddressCity: settings?.officeAddressCity ?? null,
      officeAddressState: settings?.officeAddressState ?? null,
      officeAddressPostalCode: settings?.officeAddressPostalCode ?? null,
      officeAddressCountry: settings?.officeAddressCountry ?? null,
      registeredAddress: settings?.registeredAddress ?? null
    }),
    commuteAddress: resolveCommuteAddress({
      commuteAddressStreetName: settings?.commuteAddressStreetName ?? null,
      commuteAddressLandmark: settings?.commuteAddressLandmark ?? null,
      commuteAddressCity: settings?.commuteAddressCity ?? null,
      commuteAddressState: settings?.commuteAddressState ?? null,
      commuteAddressPostalCode: settings?.commuteAddressPostalCode ?? null,
      commuteAddressCountry: settings?.commuteAddressCountry ?? null,
      commuteAddressSameAsOffice: settings?.commuteAddressSameAsOffice ?? true,
      officeAddress: resolveOfficeAddress({
        officeAddressStreetName: settings?.officeAddressStreetName ?? null,
        officeAddressLandmark: settings?.officeAddressLandmark ?? null,
        officeAddressCity: settings?.officeAddressCity ?? null,
        officeAddressState: settings?.officeAddressState ?? null,
        officeAddressPostalCode: settings?.officeAddressPostalCode ?? null,
        officeAddressCountry: settings?.officeAddressCountry ?? null,
        registeredAddress: settings?.registeredAddress ?? null
      })
    }),
    commuteAddressSameAsOffice: settings?.commuteAddressSameAsOffice ?? settingsDefaults.commuteAddressSameAsOffice,
    adminMobileNumber: settings?.adminMobileNumber ?? settingsDefaults.adminMobileNumber,
    brandingName: settings?.brandingName ?? tenant.name,
    logoUrl: settings?.logoUrl ?? settingsDefaults.logoUrl,
    primaryColor: settings?.primaryColor ?? settingsDefaults.primaryColor,
    secondaryColor: settings?.secondaryColor ?? settingsDefaults.secondaryColor,
    panNumber: settings?.panNumber ?? settingsDefaults.panNumber,
    gstNumber: settings?.gstNumber ?? settingsDefaults.gstNumber,
    defaultTimezone: settings?.defaultTimezone ?? settingsDefaults.defaultTimezone,
    dateFormat: settings?.dateFormat ?? settingsDefaults.dateFormat,
    timeFormat: settings?.timeFormat ?? settingsDefaults.timeFormat,
    onboardingCompleted: settings?.onboardingCompleted ?? settingsDefaults.onboardingCompleted
  };
});

const areRequiredOnboardingFieldsComplete = ({
  legalCompanyName,
  industryType,
  companySize,
  officeAddress,
  adminMobileNumber,
  defaultTimezone,
  dateFormat,
  timeFormat
}: {
  legalCompanyName: string | null;
  industryType: string | null;
  companySize: string | null;
  officeAddress: StructuredAddressForm;
  adminMobileNumber: string | null;
  defaultTimezone: string;
  dateFormat: string;
  timeFormat: string;
}) =>
  Boolean(
    legalCompanyName &&
      industryType &&
      companySize &&
      hasAddressValue(officeAddress) &&
      adminMobileNumber &&
      defaultTimezone &&
      dateFormat &&
      timeFormat
  );

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'tenant-settings',
    auditEvent: true,
    message,
    ...payload
  });
};

export const getTenantSettings = async (
  tenantId: string,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantScope(tenantId, ctx);

  return resolveEffectiveSettings(tenantId);
};

export const getBrandingForTenant = async (tenantId: string) => {
  const settings = await resolveEffectiveSettings(tenantId);

  return {
    tenantId: settings.tenantId,
    brandingName: settings.brandingName,
    logoUrl: settings.logoUrl,
    primaryColor: settings.primaryColor,
    secondaryColor: settings.secondaryColor
  };
};

export const upsertTenantSettings = async (
  input: z.input<typeof upsertTenantSettingsSchema>,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = upsertTenantSettingsSchema.parse(input);
  assertValidTimezone(parsedInput.defaultTimezone);

  const tenant = await prisma.tenant.findUnique({
    where: {
      id: parsedInput.tenantId
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', parsedInput.tenantId);
  }

  const settings = await prisma.tenantSettings.upsert({
    where: {
      tenantId: parsedInput.tenantId
    },
    update: {
      legalCompanyName: parsedInput.legalCompanyName ?? null,
      industryType: parsedInput.industryType ?? null,
      companySize: parsedInput.companySize ?? null,
      registeredAddress:
        formatAddress({
          streetName: parsedInput.officeAddressStreetName ?? null,
          landmark: parsedInput.officeAddressLandmark ?? null,
          city: parsedInput.officeAddressCity ?? null,
          state: parsedInput.officeAddressState ?? null,
          postalCode: parsedInput.officeAddressPostalCode ?? null,
          country: parsedInput.officeAddressCountry ?? null
        }) ?? parsedInput.registeredAddress ?? null,
      officeAddressStreetName: parsedInput.officeAddressStreetName ?? null,
      officeAddressLandmark: parsedInput.officeAddressLandmark ?? null,
      officeAddressCity: parsedInput.officeAddressCity ?? null,
      officeAddressState: parsedInput.officeAddressState ?? null,
      officeAddressPostalCode: parsedInput.officeAddressPostalCode ?? null,
      officeAddressCountry: parsedInput.officeAddressCountry ?? null,
      commuteAddressStreetName: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressStreetName ?? null
        : parsedInput.commuteAddressStreetName ?? null,
      commuteAddressLandmark: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressLandmark ?? null
        : parsedInput.commuteAddressLandmark ?? null,
      commuteAddressCity: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressCity ?? null
        : parsedInput.commuteAddressCity ?? null,
      commuteAddressState: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressState ?? null
        : parsedInput.commuteAddressState ?? null,
      commuteAddressPostalCode: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressPostalCode ?? null
        : parsedInput.commuteAddressPostalCode ?? null,
      commuteAddressCountry: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressCountry ?? null
        : parsedInput.commuteAddressCountry ?? null,
      commuteAddressSameAsOffice: parsedInput.commuteAddressSameAsOffice,
      adminMobileNumber: parsedInput.adminMobileNumber ?? null,
      brandingName: parsedInput.brandingName ?? null,
      logoUrl: parsedInput.logoUrl ?? null,
      primaryColor: parsedInput.primaryColor ?? null,
      secondaryColor: parsedInput.secondaryColor ?? null,
      panNumber: parsedInput.panNumber ?? null,
      gstNumber: parsedInput.gstNumber ?? null,
      defaultTimezone: parsedInput.defaultTimezone,
      dateFormat: parsedInput.dateFormat,
      timeFormat: parsedInput.timeFormat
    },
    create: {
      tenantId: parsedInput.tenantId,
      legalCompanyName: parsedInput.legalCompanyName ?? null,
      industryType: parsedInput.industryType ?? null,
      companySize: parsedInput.companySize ?? null,
      registeredAddress:
        formatAddress({
          streetName: parsedInput.officeAddressStreetName ?? null,
          landmark: parsedInput.officeAddressLandmark ?? null,
          city: parsedInput.officeAddressCity ?? null,
          state: parsedInput.officeAddressState ?? null,
          postalCode: parsedInput.officeAddressPostalCode ?? null,
          country: parsedInput.officeAddressCountry ?? null
        }) ?? parsedInput.registeredAddress ?? null,
      officeAddressStreetName: parsedInput.officeAddressStreetName ?? null,
      officeAddressLandmark: parsedInput.officeAddressLandmark ?? null,
      officeAddressCity: parsedInput.officeAddressCity ?? null,
      officeAddressState: parsedInput.officeAddressState ?? null,
      officeAddressPostalCode: parsedInput.officeAddressPostalCode ?? null,
      officeAddressCountry: parsedInput.officeAddressCountry ?? null,
      commuteAddressStreetName: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressStreetName ?? null
        : parsedInput.commuteAddressStreetName ?? null,
      commuteAddressLandmark: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressLandmark ?? null
        : parsedInput.commuteAddressLandmark ?? null,
      commuteAddressCity: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressCity ?? null
        : parsedInput.commuteAddressCity ?? null,
      commuteAddressState: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressState ?? null
        : parsedInput.commuteAddressState ?? null,
      commuteAddressPostalCode: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressPostalCode ?? null
        : parsedInput.commuteAddressPostalCode ?? null,
      commuteAddressCountry: parsedInput.commuteAddressSameAsOffice
        ? parsedInput.officeAddressCountry ?? null
        : parsedInput.commuteAddressCountry ?? null,
      commuteAddressSameAsOffice: parsedInput.commuteAddressSameAsOffice,
      adminMobileNumber: parsedInput.adminMobileNumber ?? null,
      brandingName: parsedInput.brandingName ?? null,
      logoUrl: parsedInput.logoUrl ?? null,
      primaryColor: parsedInput.primaryColor ?? null,
      secondaryColor: parsedInput.secondaryColor ?? null,
      panNumber: parsedInput.panNumber ?? null,
      gstNumber: parsedInput.gstNumber ?? null,
      defaultTimezone: parsedInput.defaultTimezone,
      dateFormat: parsedInput.dateFormat,
      timeFormat: parsedInput.timeFormat
    }
  });

  logAuditEvent('Tenant settings updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  const savedSettings = settings as TenantSettingsLike;

  return {
    tenantId: savedSettings.tenantId,
    legalCompanyName: savedSettings.legalCompanyName,
    industryType: savedSettings.industryType,
    companySize: savedSettings.companySize,
    registeredAddress: savedSettings.registeredAddress,
    adminMobileNumber: savedSettings.adminMobileNumber,
    brandingName: savedSettings.brandingName ?? tenant.name,
    logoUrl: savedSettings.logoUrl,
    primaryColor: savedSettings.primaryColor,
    secondaryColor: savedSettings.secondaryColor,
    panNumber: savedSettings.panNumber,
    gstNumber: savedSettings.gstNumber,
    defaultTimezone: savedSettings.defaultTimezone,
    dateFormat: savedSettings.dateFormat,
    timeFormat: savedSettings.timeFormat,
    onboardingCompleted: savedSettings.onboardingCompleted
  };
};

export const setTenantLogoUrl = async (
  input: {
    tenantId: string;
    logoUrl: string;
  },
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const tenant = await prisma.tenant.findUnique({
    where: {
      id: input.tenantId
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', input.tenantId);
  }

  const settings = await prisma.tenantSettings.upsert({
    where: {
      tenantId: input.tenantId
    },
    update: {
      logoUrl: input.logoUrl
    },
    create: {
      tenantId: input.tenantId,
      logoUrl: input.logoUrl
    }
  });

  logAuditEvent('Tenant logo uploaded', {
    actorUserId: ctx.userId,
    tenantId: input.tenantId
  });

  const savedSettings = settings as TenantSettingsLike;

  return {
    tenantId: savedSettings.tenantId,
    logoUrl: savedSettings.logoUrl
  };
};

export const clearTenantLogoUrl = async (
  tenantId: string,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const tenant = await prisma.tenant.findUnique({
    where: {
      id: tenantId
    }
  });

  if (!tenant) {
    throw new NotFoundError('Tenant', tenantId);
  }

  const settings = await prisma.tenantSettings.upsert({
    where: {
      tenantId
    },
    update: {
      logoUrl: null
    },
    create: {
      tenantId,
      logoUrl: null
    }
  });

  logAuditEvent('Tenant logo removed', {
    actorUserId: ctx.userId,
    tenantId
  });

  const savedSettings = settings as TenantSettingsLike;

  return {
    tenantId: savedSettings.tenantId,
    logoUrl: savedSettings.logoUrl
  };
};

export const markOnboardingComplete = async (
  tenantId: string,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const effectiveSettings = await resolveEffectiveSettings(tenantId);

  if (
    !areRequiredOnboardingFieldsComplete({
      legalCompanyName: effectiveSettings.legalCompanyName,
      industryType: effectiveSettings.industryType,
      companySize: effectiveSettings.companySize,
      officeAddress: effectiveSettings.officeAddress,
      adminMobileNumber: effectiveSettings.adminMobileNumber,
      defaultTimezone: effectiveSettings.defaultTimezone,
      dateFormat: effectiveSettings.dateFormat,
      timeFormat: effectiveSettings.timeFormat
    })
  ) {
    throw new ValidationError(
      'Legal company name, industry type, company size, office address, admin mobile number, and default timezone are required before onboarding can be completed'
    );
  }

  const settings = await prisma.$transaction(async (transaction) => {
    const updatedSettings = await transaction.tenantSettings.upsert({
      where: {
        tenantId
      },
      update: {
        onboardingCompleted: true
      },
      create: {
        tenantId,
        legalCompanyName: effectiveSettings.legalCompanyName,
        industryType: effectiveSettings.industryType,
        companySize: effectiveSettings.companySize,
        registeredAddress: effectiveSettings.registeredAddress,
        adminMobileNumber: effectiveSettings.adminMobileNumber,
        brandingName: effectiveSettings.brandingName,
        logoUrl: effectiveSettings.logoUrl,
        primaryColor: effectiveSettings.primaryColor,
        secondaryColor: effectiveSettings.secondaryColor,
        panNumber: effectiveSettings.panNumber,
        gstNumber: effectiveSettings.gstNumber,
        defaultTimezone: effectiveSettings.defaultTimezone,
        dateFormat: effectiveSettings.dateFormat,
        timeFormat: effectiveSettings.timeFormat,
        onboardingCompleted: true
      }
    });

    await transaction.tenant.update({
      where: {
        id: tenantId
      },
      data: {
        status: 'active'
      }
    });

    return updatedSettings;
  });

  logAuditEvent('Tenant onboarding marked complete', {
    actorUserId: ctx.userId,
    tenantId
  });

  return settings;
};

export const tenantSettingsUtils = {
  assertValidTimezone,
  settingsDefaults,
  DEFAULT_TIMEZONE,
  areRequiredOnboardingFieldsComplete
};
