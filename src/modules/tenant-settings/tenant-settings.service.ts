import { z } from 'zod';
import { cache } from 'react';
import { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { syncInternalOrgClientFromTenantSettings } from '@/modules/hire/hire-clients.service';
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
const DEFAULT_DATE_FORMAT = 'dd-mm-yyyy';
const DEFAULT_TIME_FORMAT = '12h';
const DISPLAY_DATE_FORMATS = ['dd-mm-yyyy', 'mm-dd-yyyy'] as const;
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
  timeLogEditRestrictionEnabled: boolean;
  timeLogEditWindowDays: number;
  hireNotificationSettings: unknown;
  onboardingCompleted: boolean;
};

export type HireNotificationSettings = {
  firstSubmissionSlaDays: number;
  firstSubmissionEscalationDays: number;
  offerExpiryReminderDays: number[];
  joiningReminderDays: number[];
  contractEndReminderDays: number[];
  conversionWindowReminderDays: number[];
  invoiceOverdueEscalationDays: number;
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
  timeFormat: z.enum(DISPLAY_TIME_FORMATS).default(DEFAULT_TIME_FORMAT),
  timeLogEditRestrictionEnabled: z.boolean().optional(),
  timeLogEditWindowDays: z.number().int().min(0).max(365).optional()
});

const reminderDaysSchema = z
  .array(z.number().int().min(1).max(365))
  .min(1, 'At least one reminder day is required')
  .max(6, 'Keep reminder series focused to 6 checkpoints or fewer');

const hireNotificationSettingsSchema = z
  .object({
    firstSubmissionSlaDays: z.number().int().min(1).max(60),
    firstSubmissionEscalationDays: z.number().int().min(1).max(90),
    offerExpiryReminderDays: reminderDaysSchema,
    joiningReminderDays: reminderDaysSchema,
    contractEndReminderDays: reminderDaysSchema,
    conversionWindowReminderDays: reminderDaysSchema,
    invoiceOverdueEscalationDays: z.number().int().min(1).max(120)
  })
  .superRefine((value, ctx) => {
    if (value.firstSubmissionEscalationDays <= value.firstSubmissionSlaDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['firstSubmissionEscalationDays'],
        message: 'Escalation days must be greater than the first-submission SLA days'
      });
    }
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
  timeLogEditRestrictionEnabled: true,
  timeLogEditWindowDays: 1,
  hireNotificationSettings: null,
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
  | 'timeLogEditRestrictionEnabled'
  | 'timeLogEditWindowDays'
  | 'hireNotificationSettings'
  | 'onboardingCompleted'
>;

export const hireNotificationSettingsDefaults: HireNotificationSettings = {
  firstSubmissionSlaDays: 4,
  firstSubmissionEscalationDays: 8,
  offerExpiryReminderDays: [7, 3, 1],
  joiningReminderDays: [7, 3, 1],
  contractEndReminderDays: [45, 15],
  conversionWindowReminderDays: [30],
  invoiceOverdueEscalationDays: 30
};

const normalizeReminderDays = (values: number[]) =>
  Array.from(new Set(values.map((value) => Math.trunc(value)).filter((value) => value > 0))).sort(
    (left, right) => right - left
  );

const normalizeHireNotificationSettings = (
  value: unknown
): HireNotificationSettings => {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  return hireNotificationSettingsSchema.parse({
    firstSubmissionSlaDays:
      typeof record.firstSubmissionSlaDays === 'number'
        ? record.firstSubmissionSlaDays
        : hireNotificationSettingsDefaults.firstSubmissionSlaDays,
    firstSubmissionEscalationDays:
      typeof record.firstSubmissionEscalationDays === 'number'
        ? record.firstSubmissionEscalationDays
        : hireNotificationSettingsDefaults.firstSubmissionEscalationDays,
    offerExpiryReminderDays: normalizeReminderDays(
      Array.isArray(record.offerExpiryReminderDays)
        ? record.offerExpiryReminderDays.map((entry) => Number(entry))
        : hireNotificationSettingsDefaults.offerExpiryReminderDays
    ),
    joiningReminderDays: normalizeReminderDays(
      Array.isArray(record.joiningReminderDays)
        ? record.joiningReminderDays.map((entry) => Number(entry))
        : hireNotificationSettingsDefaults.joiningReminderDays
    ),
    contractEndReminderDays: normalizeReminderDays(
      Array.isArray(record.contractEndReminderDays)
        ? record.contractEndReminderDays.map((entry) => Number(entry))
        : hireNotificationSettingsDefaults.contractEndReminderDays
    ),
    conversionWindowReminderDays: normalizeReminderDays(
      Array.isArray(record.conversionWindowReminderDays)
        ? record.conversionWindowReminderDays.map((entry) => Number(entry))
        : hireNotificationSettingsDefaults.conversionWindowReminderDays
    ),
    invoiceOverdueEscalationDays:
      typeof record.invoiceOverdueEscalationDays === 'number'
        ? record.invoiceOverdueEscalationDays
        : hireNotificationSettingsDefaults.invoiceOverdueEscalationDays
  });
};

const serializeHireNotificationSettings = (
  value: HireNotificationSettings
): Prisma.InputJsonObject => ({
  firstSubmissionSlaDays: value.firstSubmissionSlaDays,
  firstSubmissionEscalationDays: value.firstSubmissionEscalationDays,
  offerExpiryReminderDays: value.offerExpiryReminderDays,
  joiningReminderDays: value.joiningReminderDays,
  contractEndReminderDays: value.contractEndReminderDays,
  conversionWindowReminderDays: value.conversionWindowReminderDays,
  invoiceOverdueEscalationDays: value.invoiceOverdueEscalationDays
});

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

const loadRawHireNotificationSettings = async (tenantId: string) => {
  const rows = await prisma.$queryRaw<Array<{ hire_notification_settings: Prisma.JsonValue | null }>>(
    Prisma.sql`SELECT hire_notification_settings FROM tenant_settings WHERE tenant_id = ${tenantId} LIMIT 1`
  );

  return rows[0]?.hire_notification_settings ?? null;
};

const resolveEffectiveSettings = cache(async (tenantId: string) => {
  const [tenant, rawHireNotificationSettings] = await Promise.all([
    prisma.tenant.findUnique({
      where: {
        id: tenantId
      },
      include: {
        settings: true
      }
    }),
    loadRawHireNotificationSettings(tenantId)
  ]);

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
    timeLogEditRestrictionEnabled: settings?.timeLogEditRestrictionEnabled ?? settingsDefaults.timeLogEditRestrictionEnabled,
    timeLogEditWindowDays: settings?.timeLogEditWindowDays ?? settingsDefaults.timeLogEditWindowDays,
    hireNotificationSettings: normalizeHireNotificationSettings(
      rawHireNotificationSettings ?? settingsDefaults.hireNotificationSettings
    ),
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

const workManagementSettingsSchema = z.object({
  tenantId: z.string().min(1),
  timeLogEditRestrictionEnabled: z.boolean(),
  timeLogEditWindowDays: z.number().int().min(0).max(365)
});

export const updateWorkManagementSettings = async (
  input: z.input<typeof workManagementSettingsSchema>,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = workManagementSettingsSchema.parse(input);

  const settings = await prisma.tenantSettings.upsert({
    where: { tenantId: parsedInput.tenantId },
    update: {
      timeLogEditRestrictionEnabled: parsedInput.timeLogEditRestrictionEnabled,
      timeLogEditWindowDays: parsedInput.timeLogEditWindowDays,
    },
    create: {
      tenantId: parsedInput.tenantId,
      timeLogEditRestrictionEnabled: parsedInput.timeLogEditRestrictionEnabled,
      timeLogEditWindowDays: parsedInput.timeLogEditWindowDays,
    }
  });

  logAuditEvent('Tenant Work Management settings updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    timeLogEditRestrictionEnabled: settings.timeLogEditRestrictionEnabled,
    timeLogEditWindowDays: settings.timeLogEditWindowDays
  });

  return {
    tenantId: settings.tenantId,
    timeLogEditRestrictionEnabled: settings.timeLogEditRestrictionEnabled,
    timeLogEditWindowDays: settings.timeLogEditWindowDays
  };
};

export const getTenantHireNotificationSettings = async (
  tenantId: string,
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantScope(tenantId, ctx);
  ensureTenantAdmin(ctx);

  const settings = await resolveEffectiveSettings(tenantId);
  return settings.hireNotificationSettings;
};

export const resolveHireNotificationSettingsForTenant = async (tenantId: string) => {
  const settings = await resolveEffectiveSettings(tenantId);
  return settings.hireNotificationSettings;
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

export const upsertTenantHireNotificationSettings = async (
  input: {
    tenantId: string;
    hireNotificationSettings: HireNotificationSettings;
  },
  ctx: TenantScopedSession | PlatformAdminSession
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedSettings = hireNotificationSettingsSchema.parse({
    ...input.hireNotificationSettings,
    offerExpiryReminderDays: normalizeReminderDays(input.hireNotificationSettings.offerExpiryReminderDays),
    joiningReminderDays: normalizeReminderDays(input.hireNotificationSettings.joiningReminderDays),
    contractEndReminderDays: normalizeReminderDays(input.hireNotificationSettings.contractEndReminderDays),
    conversionWindowReminderDays: normalizeReminderDays(
      input.hireNotificationSettings.conversionWindowReminderDays
    )
  });

  await prisma.$executeRaw(
    Prisma.sql`
      INSERT INTO tenant_settings (
        tenant_id,
        hire_notification_settings,
        created_at,
        updated_at
      )
      VALUES (
        ${input.tenantId},
        ${JSON.stringify(serializeHireNotificationSettings(parsedSettings))}::jsonb,
        NOW(),
        NOW()
      )
      ON CONFLICT (tenant_id)
      DO UPDATE SET
        hire_notification_settings = ${JSON.stringify(serializeHireNotificationSettings(parsedSettings))}::jsonb,
        updated_at = NOW()
    `
  );

  logAuditEvent('Tenant hire notification settings updated', {
    actorUserId: ctx.userId,
    tenantId: input.tenantId,
    hireNotificationSettings: parsedSettings
  });

  return parsedSettings;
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
      timeFormat: parsedInput.timeFormat,
      ...(parsedInput.timeLogEditRestrictionEnabled === undefined ? {} : { timeLogEditRestrictionEnabled: parsedInput.timeLogEditRestrictionEnabled }),
      ...(parsedInput.timeLogEditWindowDays === undefined ? {} : { timeLogEditWindowDays: parsedInput.timeLogEditWindowDays })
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
      timeFormat: parsedInput.timeFormat,
      timeLogEditRestrictionEnabled: parsedInput.timeLogEditRestrictionEnabled ?? settingsDefaults.timeLogEditRestrictionEnabled,
      timeLogEditWindowDays: parsedInput.timeLogEditWindowDays ?? settingsDefaults.timeLogEditWindowDays
    }
  });

  logAuditEvent('Tenant settings updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  const savedSettings = settings as unknown as TenantSettingsLike;

  await syncInternalOrgClientFromTenantSettings({
    tenantId: parsedInput.tenantId,
    tenantName: tenant.name,
    legalCompanyName: savedSettings.legalCompanyName,
    brandingName: savedSettings.brandingName,
    officeAddress: {
      officeAddressStreetName: savedSettings.officeAddressStreetName,
      officeAddressLandmark: savedSettings.officeAddressLandmark,
      officeAddressCity: savedSettings.officeAddressCity,
      officeAddressState: savedSettings.officeAddressState,
      officeAddressPostalCode: savedSettings.officeAddressPostalCode,
      officeAddressCountry: savedSettings.officeAddressCountry
    }
  });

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
    timeLogEditRestrictionEnabled: savedSettings.timeLogEditRestrictionEnabled,
    timeLogEditWindowDays: savedSettings.timeLogEditWindowDays,
    hireNotificationSettings: normalizeHireNotificationSettings(savedSettings.hireNotificationSettings),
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

  const savedSettings = settings as unknown as TenantSettingsLike;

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

  const savedSettings = settings as unknown as TenantSettingsLike;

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
  areRequiredOnboardingFieldsComplete,
  hireNotificationSettingsDefaults,
  normalizeHireNotificationSettings
};
