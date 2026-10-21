import { z } from 'zod';
import type {
  BirthdayVisibilityMode,
  CelebrationAssetType,
  CelebrationEventAudienceScope,
  CelebrationEventType,
  CelebrationType,
  EmploymentStatus,
  EmployeeProfileStatus,
  Prisma
} from '@prisma/client';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { notifyEvent } from '@/modules/notifications';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type BirthdayContext = TenantScopedSession | PlatformAdminSession;

const ACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = ['active'];
const ACTIVE_EMPLOYEE_STATUSES: EmployeeProfileStatus[] = [
  'active',
  'onboarding',
  'probation'
];

const DEFAULT_TIMEZONE = 'Asia/Calcutta';
const DEFAULT_UPCOMING_DAYS = 30;
const MAX_UPCOMING_DAYS = 120;
const MAX_CELEBRATION_CARD_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CELEBRATION_CARD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const birthdaySettingsSchema = z.object({
  tenantId: z.string().min(1),
  birthdayFeatureEnabled: z.boolean().default(true),
  birthdayEmployeeVisibility: z
    .enum(['hidden', 'name_day_month', 'name_day_month_department_office'])
    .default('name_day_month_department_office'),
  birthdayHrVisibilityEnabled: z.boolean().default(true),
  birthdayUpcomingDays: z.coerce.number().int().min(1).max(MAX_UPCOMING_DAYS).default(DEFAULT_UPCOMING_DAYS),
  birthdayInAppNotificationsEnabled: z.boolean().default(false),
  birthdayEmailGreetingsEnabled: z.boolean().default(false)
});

const listTenantBirthdaysSchema = z.object({
  tenantId: z.string().min(1),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  departmentId: z.string().min(1).optional(),
  office: z.string().trim().min(1).optional(),
  jobTitle: z.string().trim().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), {
    message: 'Page size must be 10, 25, or 50'
  }).default(10)
});

const sendBirthdayWishSchema = z.object({
  tenantId: z.string().min(1),
  recipientEmployeeId: z.string().min(1),
  celebrationType: z.enum(['birthday', 'work_anniversary']).default('birthday'),
  message: z
    .string()
    .trim()
    .min(2, 'Celebration wish must be at least 2 characters')
    .max(300, 'Celebration wish must be 300 characters or fewer')
});

const celebrationEventSchema = z.object({
  tenantId: z.string().min(1),
  title: z.string().trim().min(2).max(140),
  eventType: z.enum(['town_hall', 'festival', 'team_celebration', 'awards', 'offsite', 'other']),
  description: z.string().trim().max(2000).nullable().optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  audienceScope: z.enum(['company', 'office', 'department']),
  departmentId: z.string().min(1).nullable().optional(),
  officeId: z.string().min(1).nullable().optional()
});

type BirthdaySettings = {
  tenantId: string;
  birthdayFeatureEnabled: boolean;
  birthdayEmployeeVisibility: BirthdayVisibilityMode;
  birthdayHrVisibilityEnabled: boolean;
  birthdayUpcomingDays: number;
  birthdayInAppNotificationsEnabled: boolean;
  birthdayEmailGreetingsEnabled: boolean;
  timezone: string;
};

type BirthdayEmployee = {
  id: string;
  displayName: string;
  profilePhotoUrl: string | null;
  employeeCode: string | null;
  dateOfBirth: Date | null;
  joinDate: Date | null;
  designation: string | null;
  office: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  membershipId: string | null;
  celebrationAssets?: Array<{
    id: string;
    assetType: CelebrationAssetType;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    updatedAt: Date;
  }>;
};

export type BirthdayRecord = {
  employeeId: string;
  displayName: string;
  profilePhotoUrl?: string | null;
  employeeCode?: string | null;
  day: number;
  month: number;
  birthdayLabel: string;
  nextBirthdayDate: string;
  daysUntil: number;
  isToday: boolean;
  department?: {
    id: string;
    name: string;
  } | null;
  office?: string | null;
  jobTitle?: string | null;
  hasWished?: boolean;
  celebrationType?: CelebrationType;
  yearsCompleted?: number | null;
};

export type CelebrationAssetRecord = {
  id: string;
  assetType: CelebrationAssetType;
  fileName: string;
  fileUrl: string;
  updatedAt: string;
};

export type CelebrationReadinessRecord = {
  employeeId: string;
  displayName: string;
  employeeCode?: string | null;
  profilePhotoUrl?: string | null;
  department?: {
    id: string;
    name: string;
  } | null;
  office?: string | null;
  jobTitle?: string | null;
  hasProfilePhoto: boolean;
  hasBirthday: boolean;
  hasJoinDate: boolean;
  birthdayCard: CelebrationAssetRecord | null;
  anniversaryCard: CelebrationAssetRecord | null;
};

export type BirthdayWishRecord = {
  id: string;
  message: string;
  celebrationDate: string;
  createdAt: string;
  sender: {
    employeeId: string;
    displayName: string;
    departmentName: string | null;
    office: string | null;
  };
};

export type CelebrationEventRecord = {
  id: string;
  title: string;
  eventType: CelebrationEventType;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  audienceScope: CelebrationEventAudienceScope;
  department: { id: string; name: string } | null;
  office: { id: string; name: string } | null;
};

export type BirthdaySummary = {
  settings: {
    enabled: boolean;
    employeeVisibility: BirthdayVisibilityMode;
    hrVisibilityEnabled: boolean;
    upcomingDays: number;
    inAppNotificationsEnabled: boolean;
    emailGreetingsEnabled: boolean;
    timezone: string;
  };
  today: BirthdayRecord[];
  upcoming: BirthdayRecord[];
  anniversariesToday: BirthdayRecord[];
  anniversariesUpcoming: BirthdayRecord[];
  eventsToday: CelebrationEventRecord[];
  eventsUpcoming: CelebrationEventRecord[];
  currentEmployeeBirthday: BirthdayRecord | null;
  currentEmployeeAnniversary: BirthdayRecord | null;
  receivedWishes: BirthdayWishRecord[];
  receivedAnniversaryWishes: BirthdayWishRecord[];
};

const ensureTenantScope = (tenantId: string, ctx: BirthdayContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Birthday settings');
  }
};

const ensureTenantAdmin = (ctx: BirthdayContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for birthday settings');
  }
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'birthdays',
    auditEvent: true,
    message,
    ...payload
  });
};

const getTenantToday = (timezone: string, now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);

  const value = (type: string) => parts.find((part) => part.type === type)?.value;

  return new Date(Date.UTC(
    Number(value('year')),
    Number(value('month')) - 1,
    Number(value('day'))
  ));
};

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const daysBetween = (from: Date, to: Date) =>
  Math.round((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) -
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86400000);

const birthdayDateForYear = (dateOfBirth: Date, year: number) => {
  const month = dateOfBirth.getUTCMonth();
  const day = dateOfBirth.getUTCDate();

  if (month === 1 && day === 29 && !isLeapYear(year)) {
    return new Date(Date.UTC(year, 1, 28));
  }

  return new Date(Date.UTC(year, month, day));
};

const nextBirthdayFrom = (dateOfBirth: Date, today: Date) => {
  const currentYearBirthday = birthdayDateForYear(dateOfBirth, today.getUTCFullYear());
  return currentYearBirthday < today
    ? birthdayDateForYear(dateOfBirth, today.getUTCFullYear() + 1)
    : currentYearBirthday;
};

const formatBirthdayLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short'
  }).format(date);

const getSessionEmployee = async (tenantId: string, ctx: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId,
      membershipId: ctx.membershipId
    },
    select: {
      id: true,
      displayName: true,
      profilePhotoUrl: true,
      joinDate: true,
      departmentId: true,
      officeId: true,
      personalDetails: {
        select: {
          dateOfBirth: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

const getSettingsDefaults = (tenantId: string, timezone: string): BirthdaySettings => ({
  tenantId,
  birthdayFeatureEnabled: true,
  birthdayEmployeeVisibility: 'name_day_month_department_office',
  birthdayHrVisibilityEnabled: true,
  birthdayUpcomingDays: DEFAULT_UPCOMING_DAYS,
  birthdayInAppNotificationsEnabled: false,
  birthdayEmailGreetingsEnabled: false,
  timezone
});

export const getBirthdaySettings = async (
  tenantId: string,
  ctx?: BirthdayContext
): Promise<BirthdaySettings> => {
  if (ctx) {
    ensureTenantScope(tenantId, ctx);
  }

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

  const defaults = getSettingsDefaults(
    tenantId,
    tenant.settings?.defaultTimezone ?? DEFAULT_TIMEZONE
  );

  return {
    ...defaults,
    birthdayFeatureEnabled:
      tenant.settings?.birthdayFeatureEnabled ?? defaults.birthdayFeatureEnabled,
    birthdayEmployeeVisibility:
      tenant.settings?.birthdayEmployeeVisibility ?? defaults.birthdayEmployeeVisibility,
    birthdayHrVisibilityEnabled:
      tenant.settings?.birthdayHrVisibilityEnabled ?? defaults.birthdayHrVisibilityEnabled,
    birthdayUpcomingDays:
      tenant.settings?.birthdayUpcomingDays ?? defaults.birthdayUpcomingDays,
    birthdayInAppNotificationsEnabled:
      tenant.settings?.birthdayInAppNotificationsEnabled ??
      defaults.birthdayInAppNotificationsEnabled,
    birthdayEmailGreetingsEnabled:
      tenant.settings?.birthdayEmailGreetingsEnabled ??
      defaults.birthdayEmailGreetingsEnabled
  };
};

export const updateBirthdaySettings = async (
  input: z.input<typeof birthdaySettingsSchema>,
  ctx: BirthdayContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = birthdaySettingsSchema.parse(input);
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
      birthdayFeatureEnabled: parsedInput.birthdayFeatureEnabled,
      birthdayEmployeeVisibility: parsedInput.birthdayEmployeeVisibility,
      birthdayHrVisibilityEnabled: parsedInput.birthdayHrVisibilityEnabled,
      birthdayUpcomingDays: parsedInput.birthdayUpcomingDays,
      birthdayInAppNotificationsEnabled: parsedInput.birthdayInAppNotificationsEnabled,
      birthdayEmailGreetingsEnabled: parsedInput.birthdayEmailGreetingsEnabled
    },
    create: {
      tenantId: parsedInput.tenantId,
      birthdayFeatureEnabled: parsedInput.birthdayFeatureEnabled,
      birthdayEmployeeVisibility: parsedInput.birthdayEmployeeVisibility,
      birthdayHrVisibilityEnabled: parsedInput.birthdayHrVisibilityEnabled,
      birthdayUpcomingDays: parsedInput.birthdayUpcomingDays,
      birthdayInAppNotificationsEnabled: parsedInput.birthdayInAppNotificationsEnabled,
      birthdayEmailGreetingsEnabled: parsedInput.birthdayEmailGreetingsEnabled
    }
  });

  logAuditEvent('Birthday settings updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  return getBirthdaySettings(settings.tenantId, ctx);
};

const employeeWhere = (tenantId: string): Prisma.EmployeeWhereInput => ({
  tenantId,
  archivedAt: null,
  employmentStatus: {
    in: ACTIVE_EMPLOYMENT_STATUSES
  },
  employeeStatus: {
    in: ACTIVE_EMPLOYEE_STATUSES
  }
});

const listBirthdayEmployees = async (
  tenantId: string,
  filters?: {
    departmentId?: string;
    office?: string;
    jobTitle?: string;
    search?: string;
    skip?: number;
    take?: number;
  }
) => {
  const search = filters?.search?.trim();
  const employees = await prisma.employee.findMany({
    where: {
      ...employeeWhere(tenantId),
      departmentId: filters?.departmentId,
      office: filters?.office ? { equals: filters.office, mode: 'insensitive' } : undefined,
      designation: filters?.jobTitle
        ? { equals: filters.jobTitle, mode: 'insensitive' }
        : undefined,
      ...(search
        ? {
            OR: [
              { displayName: { contains: search, mode: 'insensitive' } },
              { employeeCode: { contains: search, mode: 'insensitive' } },
              { designation: { contains: search, mode: 'insensitive' } },
              { office: { contains: search, mode: 'insensitive' } },
              { department: { name: { contains: search, mode: 'insensitive' } } }
            ]
          }
        : {}),
    },
    skip: filters?.skip,
    take: filters?.take,
    orderBy: [
      { displayName: 'asc' },
      { id: 'asc' }
    ],
    select: {
      id: true,
      displayName: true,
      profilePhotoUrl: true,
      employeeCode: true,
      joinDate: true,
      designation: true,
      office: true,
      membershipId: true,
      personalDetails: {
        select: {
          dateOfBirth: true
        }
      },
      department: {
        select: {
          id: true,
          name: true
        }
      },
      celebrationAssets: {
        select: {
          id: true,
          assetType: true,
          fileName: true,
          fileUrl: true,
          storagePath: true,
          updatedAt: true
        }
      }
    }
  });

  return employees.map((employee) => ({
    ...employee,
    dateOfBirth: employee.personalDetails?.dateOfBirth ?? null
  }));
};

const toCelebrationAssetRecord = (
  employee: BirthdayEmployee,
  assetType: CelebrationAssetType
): CelebrationAssetRecord | null => {
  const asset = employee.celebrationAssets?.find((item) => item.assetType === assetType);

  if (!asset) {
    return null;
  }

  return {
    id: asset.id,
    assetType: asset.assetType,
    fileName: asset.fileName,
    fileUrl: asset.fileUrl,
    updatedAt: asset.updatedAt.toISOString()
  };
};

const toCelebrationReadinessRecord = (
  employee: BirthdayEmployee
): CelebrationReadinessRecord => ({
  employeeId: employee.id,
  displayName: employee.displayName,
  profilePhotoUrl: employee.profilePhotoUrl,
  employeeCode: employee.employeeCode,
  department: employee.department,
  office: employee.office,
  jobTitle: employee.designation,
  hasProfilePhoto: Boolean(employee.profilePhotoUrl),
  hasBirthday: Boolean(employee.dateOfBirth),
  hasJoinDate: Boolean(employee.joinDate),
  birthdayCard: toCelebrationAssetRecord(employee, 'birthday_card'),
  anniversaryCard: toCelebrationAssetRecord(employee, 'work_anniversary_card')
});

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9_.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

const deleteCelebrationAssetStoragePath = async (storagePath: string | null | undefined) => {
  if (!storagePath) {
    return;
  }

  await getFirebaseAdminStorage()
    .bucket()
    .file(storagePath)
    .delete({
      ignoreNotFound: true
    });
};

const getCelebrationAssetEmployee = async (
  tenantId: string,
  employeeId: string
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      ...employeeWhere(tenantId),
      id: employeeId
    },
    select: {
      id: true,
      displayName: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const toBirthdayRecord = (
  employee: BirthdayEmployee,
  today: Date,
  options: {
    includeEmployeeCode: boolean;
    includeWorkContext: boolean;
  }
): BirthdayRecord | null => {
  if (!employee.dateOfBirth) {
    return null;
  }

  const nextBirthdayDate = nextBirthdayFrom(employee.dateOfBirth, today);
  const daysUntil = daysBetween(today, nextBirthdayDate);

  return {
    employeeId: employee.id,
    displayName: employee.displayName,
    profilePhotoUrl: employee.profilePhotoUrl,
    employeeCode: options.includeEmployeeCode ? employee.employeeCode : undefined,
    day: employee.dateOfBirth.getUTCDate(),
    month: employee.dateOfBirth.getUTCMonth() + 1,
    birthdayLabel: formatBirthdayLabel(nextBirthdayDate),
    nextBirthdayDate: toDateKey(nextBirthdayDate),
    daysUntil,
    isToday: daysUntil === 0,
    department: options.includeWorkContext ? employee.department : undefined,
    office: options.includeWorkContext ? employee.office : undefined,
    jobTitle: options.includeWorkContext ? employee.designation : undefined
  };
};

const toAnniversaryRecord = (
  employee: BirthdayEmployee,
  today: Date,
  options: {
    includeEmployeeCode: boolean;
    includeWorkContext: boolean;
  }
): BirthdayRecord | null => {
  if (!employee.joinDate) {
    return null;
  }

  const nextAnniversaryDate = nextBirthdayFrom(employee.joinDate, today);
  const daysUntil = daysBetween(today, nextAnniversaryDate);
  const yearsCompleted = nextAnniversaryDate.getUTCFullYear() - employee.joinDate.getUTCFullYear();

  if (yearsCompleted <= 0) {
    return null;
  }

  return {
    employeeId: employee.id,
    displayName: employee.displayName,
    profilePhotoUrl: employee.profilePhotoUrl,
    employeeCode: options.includeEmployeeCode ? employee.employeeCode : undefined,
    day: employee.joinDate.getUTCDate(),
    month: employee.joinDate.getUTCMonth() + 1,
    birthdayLabel: formatBirthdayLabel(nextAnniversaryDate),
    nextBirthdayDate: toDateKey(nextAnniversaryDate),
    daysUntil,
    isToday: daysUntil === 0,
    department: options.includeWorkContext ? employee.department : undefined,
    office: options.includeWorkContext ? employee.office : undefined,
    jobTitle: options.includeWorkContext ? employee.designation : undefined,
    celebrationType: 'work_anniversary',
    yearsCompleted
  };
};

const toCelebrationEventRecord = (event: {
  id: string;
  title: string;
  eventType: CelebrationEventType;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  audienceScope: CelebrationEventAudienceScope;
  department: { id: string; name: string } | null;
  office: { id: string; name: string } | null;
}): CelebrationEventRecord => ({
  id: event.id,
  title: event.title,
  eventType: event.eventType,
  description: event.description,
  startsAt: event.startsAt.toISOString(),
  endsAt: event.endsAt?.toISOString() ?? null,
  audienceScope: event.audienceScope,
  department: event.department,
  office: event.office
});

const celebrationEventInclude = {
  department: { select: { id: true, name: true } },
  office: { select: { id: true, name: true } }
} satisfies Prisma.CelebrationEventInclude;

const listCelebrationEventsInWindow = async ({
  tenantId,
  today,
  upcomingDays,
  timezone,
  employeeDepartmentId,
  employeeOfficeId,
  restrictAudience = false
}: {
  tenantId: string;
  today: Date;
  upcomingDays: number;
  timezone: string;
  employeeDepartmentId?: string | null;
  employeeOfficeId?: string | null;
  restrictAudience?: boolean;
}) => {
  const queryStart = new Date(today);
  queryStart.setUTCDate(queryStart.getUTCDate() - 1);
  const queryEnd = new Date(today);
  queryEnd.setUTCDate(queryEnd.getUTCDate() + upcomingDays + 2);
  const audience = restrictAudience
    ? [
        { audienceScope: 'company' as CelebrationEventAudienceScope },
        ...(employeeDepartmentId ? [{ audienceScope: 'department' as CelebrationEventAudienceScope, departmentId: employeeDepartmentId }] : []),
        ...(employeeOfficeId ? [{ audienceScope: 'office' as CelebrationEventAudienceScope, officeId: employeeOfficeId }] : [])
      ]
    : undefined;
  const events = await prisma.celebrationEvent.findMany({
    where: {
      tenantId,
      startsAt: { gte: queryStart, lt: queryEnd },
      ...(audience ? { OR: audience } : {})
    },
    include: celebrationEventInclude,
    orderBy: [{ startsAt: 'asc' }, { title: 'asc' }]
  });
  return events
    .filter((event) => {
      const eventDay = getTenantToday(timezone, event.startsAt);
      const daysUntil = daysBetween(today, eventDay);
      return daysUntil >= 0 && daysUntil <= upcomingDays;
    })
    .map(toCelebrationEventRecord);
};

const shapeSummary = (
  settings: BirthdaySettings,
  employees: BirthdayEmployee[],
  options: {
    includeEmployeeCode: boolean;
    includeWorkContext: boolean;
    today?: Date;
    upcomingDays?: number;
    currentEmployeeId?: string | null;
    wishedEmployeeIds?: Set<string>;
    wishedAnniversaryEmployeeIds?: Set<string>;
    receivedWishes?: BirthdayWishRecord[];
    receivedAnniversaryWishes?: BirthdayWishRecord[];
    events?: CelebrationEventRecord[];
  }
): BirthdaySummary => {
  const today = options.today ?? getTenantToday(settings.timezone);
  const upcomingDays = options.upcomingDays ?? settings.birthdayUpcomingDays;
  const records = employees
    .map((employee) => toBirthdayRecord(employee, today, options))
    .filter((record): record is BirthdayRecord => Boolean(record))
    .filter((record) => record.daysUntil >= 0 && record.daysUntil <= upcomingDays)
    .map((record) => ({
      ...record,
      hasWished: options.wishedEmployeeIds?.has(record.employeeId) ?? false
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.displayName.localeCompare(b.displayName));
  const anniversaryRecords = employees
    .map((employee) => toAnniversaryRecord(employee, today, options))
    .filter((record): record is BirthdayRecord => Boolean(record))
    .filter((record) => record.daysUntil >= 0 && record.daysUntil <= upcomingDays)
    .map((record) => ({
      ...record,
      hasWished: options.wishedAnniversaryEmployeeIds?.has(record.employeeId) ?? false
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.displayName.localeCompare(b.displayName));
  const currentEmployeeBirthday =
    records.find((record) => record.employeeId === options.currentEmployeeId && record.isToday) ?? null;
  const currentEmployeeAnniversary =
    anniversaryRecords.find((record) => record.employeeId === options.currentEmployeeId && record.isToday) ?? null;

  return {
    settings: {
      enabled: settings.birthdayFeatureEnabled,
      employeeVisibility: settings.birthdayEmployeeVisibility,
      hrVisibilityEnabled: settings.birthdayHrVisibilityEnabled,
      upcomingDays: settings.birthdayUpcomingDays,
      inAppNotificationsEnabled: settings.birthdayInAppNotificationsEnabled,
      emailGreetingsEnabled: settings.birthdayEmailGreetingsEnabled,
      timezone: settings.timezone
    },
    today: records.filter((record) => record.isToday),
    upcoming: records.filter((record) => !record.isToday),
    anniversariesToday: anniversaryRecords.filter((record) => record.isToday),
    anniversariesUpcoming: anniversaryRecords.filter((record) => !record.isToday),
    eventsToday: (options.events ?? []).filter((event) => toDateKey(getTenantToday(settings.timezone, new Date(event.startsAt))) === toDateKey(today)),
    eventsUpcoming: (options.events ?? []).filter((event) => toDateKey(getTenantToday(settings.timezone, new Date(event.startsAt))) !== toDateKey(today)),
    currentEmployeeBirthday,
    currentEmployeeAnniversary,
    receivedWishes: options.receivedWishes ?? [],
    receivedAnniversaryWishes: options.receivedAnniversaryWishes ?? []
  };
};

const listReceivedBirthdayWishes = async (
  tenantId: string,
  employeeId: string,
  celebrationDate: Date,
  celebrationType: CelebrationType = 'birthday'
): Promise<BirthdayWishRecord[]> => {
  const wishes = await prisma.birthdayWish.findMany({
    where: {
      tenantId,
      celebrationType,
      recipientEmployeeId: employeeId,
      celebrationDate
    },
    include: {
      senderEmployee: {
        select: {
          id: true,
          displayName: true,
          office: true,
          department: {
            select: {
              name: true
            }
          }
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  return wishes.map((wish) => ({
    id: wish.id,
    message: wish.message,
    celebrationDate: toDateKey(wish.celebrationDate),
    createdAt: wish.createdAt.toISOString(),
    sender: {
      employeeId: wish.senderEmployee.id,
      displayName: wish.senderEmployee.displayName,
      departmentName: wish.senderEmployee.department?.name ?? null,
      office: wish.senderEmployee.office
    }
  }));
};

export const getEssBirthdaySummary = async (
  tenantId: string,
  ctx: TenantScopedSession
): Promise<BirthdaySummary> => {
  ensureTenantScope(tenantId, ctx);
  const settings = await getBirthdaySettings(tenantId, ctx);
  const currentEmployee = await getSessionEmployee(tenantId, ctx);
  const today = getTenantToday(settings.timezone);
  const events = await listCelebrationEventsInWindow({
    tenantId,
    today,
    upcomingDays: settings.birthdayUpcomingDays,
    timezone: settings.timezone,
    employeeDepartmentId: currentEmployee.departmentId,
    employeeOfficeId: currentEmployee.officeId,
    restrictAudience: true
  });

  if (!settings.birthdayFeatureEnabled || settings.birthdayEmployeeVisibility === 'hidden') {
    return shapeSummary(settings, [], {
      includeEmployeeCode: false,
      includeWorkContext: false,
      currentEmployeeId: currentEmployee.id,
      events
    });
  }

  const employees = await listBirthdayEmployees(tenantId);
  const todayRecords = shapeSummary(settings, employees, {
    includeEmployeeCode: false,
    includeWorkContext: false,
    today,
    upcomingDays: 0,
    currentEmployeeId: currentEmployee.id
  }).today;
  const todayEmployeeIds = todayRecords.map((record) => record.employeeId);
  const todayAnniversaryRecords = shapeSummary(settings, employees, {
    includeEmployeeCode: false,
    includeWorkContext: false,
    today,
    upcomingDays: 0,
    currentEmployeeId: currentEmployee.id
  }).anniversariesToday;
  const todayAnniversaryEmployeeIds = todayAnniversaryRecords.map((record) => record.employeeId);
  const sentWishes = todayEmployeeIds.length
    ? await prisma.birthdayWish.findMany({
        where: {
          tenantId,
          celebrationType: 'birthday',
          celebrationDate: today,
          senderMembershipId: ctx.membershipId,
          recipientEmployeeId: {
            in: todayEmployeeIds
          }
        },
        select: {
          recipientEmployeeId: true
        }
      })
    : [];
  const sentAnniversaryWishes = todayAnniversaryEmployeeIds.length
    ? await prisma.birthdayWish.findMany({
        where: {
          tenantId,
          celebrationType: 'work_anniversary',
          celebrationDate: today,
          senderMembershipId: ctx.membershipId,
          recipientEmployeeId: {
            in: todayAnniversaryEmployeeIds
          }
        },
        select: {
          recipientEmployeeId: true
        }
      })
    : [];
  const receivedWishes = todayRecords.some((record) => record.employeeId === currentEmployee.id)
    ? await listReceivedBirthdayWishes(tenantId, currentEmployee.id, today, 'birthday')
    : [];
  const receivedAnniversaryWishes = todayAnniversaryRecords.some((record) => record.employeeId === currentEmployee.id)
    ? await listReceivedBirthdayWishes(tenantId, currentEmployee.id, today, 'work_anniversary')
    : [];
  const includeWorkContext =
    settings.birthdayEmployeeVisibility === 'name_day_month_department_office';

  return shapeSummary(settings, employees, {
    includeEmployeeCode: false,
    includeWorkContext,
    today,
    currentEmployeeId: currentEmployee.id,
    wishedEmployeeIds: new Set(sentWishes.map((wish) => wish.recipientEmployeeId)),
    wishedAnniversaryEmployeeIds: new Set(sentAnniversaryWishes.map((wish) => wish.recipientEmployeeId)),
    receivedWishes,
    receivedAnniversaryWishes,
    events
  });
};

export const listTenantBirthdays = async (
  input: z.input<typeof listTenantBirthdaysSchema>,
  ctx: BirthdayContext
): Promise<BirthdaySummary> => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = listTenantBirthdaysSchema.parse(input);
  const settings = await getBirthdaySettings(parsedInput.tenantId, ctx);

  if (!settings.birthdayFeatureEnabled || !settings.birthdayHrVisibilityEnabled) {
    return shapeSummary(settings, [], {
    includeEmployeeCode: true,
    includeWorkContext: true,
    currentEmployeeId: null
    });
  }

  const today = parsedInput.from
    ? new Date(`${parsedInput.from}T00:00:00.000Z`)
    : getTenantToday(settings.timezone);
  const upcomingDays = parsedInput.to
    ? Math.max(0, daysBetween(today, new Date(`${parsedInput.to}T00:00:00.000Z`)))
    : settings.birthdayUpcomingDays;

  if (upcomingDays > MAX_UPCOMING_DAYS) {
    throw new ValidationError(`Birthday date range cannot exceed ${String(MAX_UPCOMING_DAYS)} days`);
  }

  const [employees, events] = await Promise.all([
    listBirthdayEmployees(parsedInput.tenantId, {
      departmentId: parsedInput.departmentId,
      office: parsedInput.office,
      jobTitle: parsedInput.jobTitle,
      search: parsedInput.search
    }),
    listCelebrationEventsInWindow({
      tenantId: parsedInput.tenantId,
      today,
      upcomingDays: MAX_UPCOMING_DAYS,
      timezone: settings.timezone
    })
  ]);

  return shapeSummary(settings, employees, {
    includeEmployeeCode: true,
    includeWorkContext: true,
    today,
    upcomingDays,
    currentEmployeeId: null,
    events
  });
};

const celebrationEventUpdateSchema = celebrationEventSchema
  .omit({ tenantId: true })
  .partial()
  .extend({ tenantId: z.string().min(1), eventId: z.string().min(1) });

const resolveCelebrationEventAudience = async ({
  tenantId,
  audienceScope,
  departmentId,
  officeId
}: Pick<z.infer<typeof celebrationEventSchema>, 'tenantId' | 'audienceScope' | 'departmentId' | 'officeId'>) => {
  if (audienceScope === 'company') {
    return { departmentId: null, officeId: null };
  }

  if (audienceScope === 'department') {
    if (!departmentId) throw new ValidationError('A department is required for a department event');
    const department = await prisma.department.findFirst({ where: { id: departmentId, tenantId }, select: { id: true } });
    if (!department) throw new NotFoundError('Department', departmentId);
    return { departmentId, officeId: null };
  }

  if (!officeId) throw new ValidationError('An office is required for an office event');
  const office = await prisma.office.findFirst({ where: { id: officeId, tenantId }, select: { id: true } });
  if (!office) throw new NotFoundError('Office', officeId);
  return { departmentId: null, officeId };
};

const validateCelebrationEventDates = (startsAt: Date, endsAt: Date | null | undefined) => {
  if (endsAt && endsAt < startsAt) {
    throw new ValidationError('Event end time must be after its start time');
  }
};

export const createTenantCelebrationEvent = async (
  input: unknown,
  ctx: BirthdayContext
): Promise<CelebrationEventRecord> => {
  const parsed = celebrationEventSchema.parse(input);
  ensureTenantAdmin(ctx);
  ensureTenantScope(parsed.tenantId, ctx);
  validateCelebrationEventDates(parsed.startsAt, parsed.endsAt);
  const audience = await resolveCelebrationEventAudience(parsed);
  const event = await prisma.celebrationEvent.create({
    data: {
      tenantId: parsed.tenantId,
      title: parsed.title,
      eventType: parsed.eventType,
      description: parsed.description || null,
      startsAt: parsed.startsAt,
      endsAt: parsed.endsAt ?? null,
      audienceScope: parsed.audienceScope,
      ...audience,
      createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
    },
    include: celebrationEventInclude
  });
  return toCelebrationEventRecord(event);
};

export const updateTenantCelebrationEvent = async (
  input: unknown,
  ctx: BirthdayContext
): Promise<CelebrationEventRecord> => {
  const parsed = celebrationEventUpdateSchema.parse(input);
  ensureTenantAdmin(ctx);
  ensureTenantScope(parsed.tenantId, ctx);
  const existing = await prisma.celebrationEvent.findFirst({ where: { id: parsed.eventId, tenantId: parsed.tenantId } });
  if (!existing) throw new NotFoundError('Celebration event', parsed.eventId);
  const next = celebrationEventSchema.parse({
    tenantId: parsed.tenantId,
    title: parsed.title ?? existing.title,
    eventType: parsed.eventType ?? existing.eventType,
    description: parsed.description === undefined ? existing.description : parsed.description,
    startsAt: parsed.startsAt ?? existing.startsAt,
    endsAt: parsed.endsAt === undefined ? existing.endsAt : parsed.endsAt,
    audienceScope: parsed.audienceScope ?? existing.audienceScope,
    departmentId: parsed.departmentId === undefined ? existing.departmentId : parsed.departmentId,
    officeId: parsed.officeId === undefined ? existing.officeId : parsed.officeId
  });
  validateCelebrationEventDates(next.startsAt, next.endsAt);
  const audience = await resolveCelebrationEventAudience(next);
  const event = await prisma.celebrationEvent.update({
    where: { id: existing.id },
    data: { ...next, ...audience, description: next.description || null, endsAt: next.endsAt ?? null },
    include: celebrationEventInclude
  });
  return toCelebrationEventRecord(event);
};

export const removeTenantCelebrationEvent = async (
  input: { tenantId: string; eventId: string },
  ctx: BirthdayContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const existing = await prisma.celebrationEvent.findFirst({ where: { id: input.eventId, tenantId: input.tenantId }, select: { id: true } });
  if (!existing) throw new NotFoundError('Celebration event', input.eventId);
  await prisma.celebrationEvent.delete({ where: { id: existing.id } });
};

export const listTenantCelebrationReadiness = async (
  input: z.input<typeof listTenantBirthdaysSchema>,
  ctx: BirthdayContext
): Promise<CelebrationReadinessRecord[]> => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = listTenantBirthdaysSchema.parse(input);
  const employees = await listBirthdayEmployees(parsedInput.tenantId, {
    departmentId: parsedInput.departmentId,
    office: parsedInput.office,
    jobTitle: parsedInput.jobTitle,
    search: parsedInput.search
  });

  return employees
    .map(toCelebrationReadinessRecord)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
};

export type BirthdayPagination = {
  page: number;
  pageSize: 10 | 25 | 50;
  totalCount: number;
  totalPages: number;
};

export const listTenantCelebrationReadinessPage = async (
  input: z.input<typeof listTenantBirthdaysSchema>,
  ctx: BirthdayContext
): Promise<{ rows: CelebrationReadinessRecord[]; pagination: BirthdayPagination }> => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = listTenantBirthdaysSchema.parse(input);
  const where = {
    ...employeeWhere(parsedInput.tenantId),
    departmentId: parsedInput.departmentId,
    office: parsedInput.office
      ? { equals: parsedInput.office, mode: 'insensitive' as const }
      : undefined,
    designation: parsedInput.jobTitle
      ? { equals: parsedInput.jobTitle, mode: 'insensitive' as const }
      : undefined,
    ...(parsedInput.search
      ? {
          OR: [
            { displayName: { contains: parsedInput.search, mode: 'insensitive' as const } },
            { employeeCode: { contains: parsedInput.search, mode: 'insensitive' as const } },
            { designation: { contains: parsedInput.search, mode: 'insensitive' as const } },
            { office: { contains: parsedInput.search, mode: 'insensitive' as const } },
            { department: { name: { contains: parsedInput.search, mode: 'insensitive' as const } } }
          ]
        }
      : {})
  } satisfies Prisma.EmployeeWhereInput;
  const totalCount = await prisma.employee.count({ where });
  const totalPages = Math.max(1, Math.ceil(totalCount / parsedInput.pageSize));
  const page = Math.min(parsedInput.page, totalPages);
  const employees = await listBirthdayEmployees(parsedInput.tenantId, {
    departmentId: parsedInput.departmentId,
    office: parsedInput.office,
    jobTitle: parsedInput.jobTitle,
    search: parsedInput.search,
    skip: (page - 1) * parsedInput.pageSize,
    take: parsedInput.pageSize
  });

  return {
    rows: employees
      .map(toCelebrationReadinessRecord)
      .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    pagination: {
      page,
      pageSize: parsedInput.pageSize as 10 | 25 | 50,
      totalCount,
      totalPages
    }
  };
};

export const uploadTenantCelebrationAsset = async (
  input: {
    tenantId: string;
    employeeId: string;
    assetType: CelebrationAssetType;
    file: File;
  },
  ctx: BirthdayContext
): Promise<CelebrationReadinessRecord> => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  if (!(input.file instanceof File)) {
    throw new ValidationError('Celebration card image is required');
  }

  if (input.file.size <= 0) {
    throw new ValidationError('Uploaded celebration card image is empty');
  }

  if (input.file.size > MAX_CELEBRATION_CARD_SIZE_BYTES) {
    throw new ValidationError('Celebration card image size exceeds 10 MB limit');
  }

  if (!ALLOWED_CELEBRATION_CARD_MIME_TYPES.has(input.file.type)) {
    throw new ValidationError('Celebration card image must be JPEG, PNG, or WebP');
  }

  const employee = await getCelebrationAssetEmployee(input.tenantId, input.employeeId);
  const existingAsset = await prisma.employeeCelebrationAsset.findUnique({
    where: {
      tenantId_employeeId_assetType: {
        tenantId: input.tenantId,
        employeeId: employee.id,
        assetType: input.assetType
      }
    },
    select: {
      storagePath: true
    }
  });
  const originalName = input.file.name || 'celebration-card';
  const safeName = sanitizeFileName(originalName) || 'celebration-card';
  const storagePath = `tenants/${input.tenantId}/employees/${employee.id}/celebration-cards/${input.assetType}/${String(Date.now())}-${safeName}`;
  const buffer = Buffer.from(await input.file.arrayBuffer());
  const bucket = getFirebaseAdminStorage().bucket();
  const storageFile = bucket.file(storagePath);

  await storageFile.save(buffer, {
    resumable: false,
    metadata: {
      contentType: input.file.type || 'application/octet-stream'
    }
  });

  const [fileUrl] = await storageFile.getSignedUrl({
    action: 'read',
    expires: '03-01-2500'
  });

  await prisma.employeeCelebrationAsset.upsert({
    where: {
      tenantId_employeeId_assetType: {
        tenantId: input.tenantId,
        employeeId: employee.id,
        assetType: input.assetType
      }
    },
    update: {
      fileName: originalName,
      mimeType: input.file.type || 'application/octet-stream',
      fileSize: input.file.size,
      fileUrl,
      storagePath,
      uploadedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
    },
    create: {
      tenantId: input.tenantId,
      employeeId: employee.id,
      assetType: input.assetType,
      fileName: originalName,
      mimeType: input.file.type || 'application/octet-stream',
      fileSize: input.file.size,
      fileUrl,
      storagePath,
      uploadedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
    }
  });

  await deleteCelebrationAssetStoragePath(existingAsset?.storagePath).catch(() => undefined);

  const [readiness] = await listTenantCelebrationReadiness(
    {
      tenantId: input.tenantId
    },
    ctx
  ).then((rows) => rows.filter((row) => row.employeeId === employee.id));

  return readiness;
};

export const removeTenantCelebrationAsset = async (
  input: {
    tenantId: string;
    employeeId: string;
    assetType: CelebrationAssetType;
  },
  ctx: BirthdayContext
): Promise<CelebrationReadinessRecord> => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const employee = await getCelebrationAssetEmployee(input.tenantId, input.employeeId);
  const asset = await prisma.employeeCelebrationAsset.findUnique({
    where: {
      tenantId_employeeId_assetType: {
        tenantId: input.tenantId,
        employeeId: employee.id,
        assetType: input.assetType
      }
    },
    select: {
      id: true,
      storagePath: true
    }
  });

  if (asset) {
    await prisma.employeeCelebrationAsset.delete({
      where: {
        id: asset.id
      }
    });
    await deleteCelebrationAssetStoragePath(asset.storagePath).catch(() => undefined);
  }

  const [readiness] = await listTenantCelebrationReadiness(
    {
      tenantId: input.tenantId
    },
    ctx
  ).then((rows) => rows.filter((row) => row.employeeId === employee.id));

  return readiness;
};

export const sendBirthdayWish = async (
  input: z.input<typeof sendBirthdayWishSchema>,
  ctx: TenantScopedSession
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = sendBirthdayWishSchema.parse(input);
  const settings = await getBirthdaySettings(parsedInput.tenantId, ctx);

  if (!settings.birthdayFeatureEnabled || settings.birthdayEmployeeVisibility === 'hidden') {
    throw new ForbiddenError('Birthday wishes are not enabled for employees');
  }

  const today = getTenantToday(settings.timezone);
  const sender = await getSessionEmployee(parsedInput.tenantId, ctx);

  if (sender.id === parsedInput.recipientEmployeeId) {
    throw new ValidationError('Employees cannot send a birthday wish to themselves');
  }

  const recipient = await prisma.employee.findFirst({
    where: {
      ...employeeWhere(parsedInput.tenantId),
      id: parsedInput.recipientEmployeeId,
      membershipId: {
        not: null
      }
    },
    select: {
      id: true,
      displayName: true,
      joinDate: true,
      personalDetails: {
        select: {
          dateOfBirth: true
        }
      }
    }
  });

  if (!recipient) {
    throw new NotFoundError('Celebration employee');
  }

  const sourceDate =
    parsedInput.celebrationType === 'birthday'
      ? recipient.personalDetails?.dateOfBirth ?? null
      : recipient.joinDate;

  if (!sourceDate) {
    throw new NotFoundError('Celebration employee');
  }

  const recipientCelebrationDate = nextBirthdayFrom(sourceDate, today);
  const anniversaryYears =
    parsedInput.celebrationType === 'work_anniversary'
      ? recipientCelebrationDate.getUTCFullYear() - sourceDate.getUTCFullYear()
      : null;

  if (
    daysBetween(today, recipientCelebrationDate) !== 0 ||
    (parsedInput.celebrationType === 'work_anniversary' && (!anniversaryYears || anniversaryYears <= 0))
  ) {
    throw new ValidationError('Wishes can only be sent for employees celebrating today');
  }

  const wish = await prisma.birthdayWish.upsert({
    where: {
      tenantId_celebrationType_recipientEmployeeId_senderMembershipId_celebrationDate: {
        tenantId: parsedInput.tenantId,
        celebrationType: parsedInput.celebrationType,
        recipientEmployeeId: recipient.id,
        senderMembershipId: ctx.membershipId,
        celebrationDate: today
      }
    },
    update: {
      message: parsedInput.message.trim(),
      senderEmployeeId: sender.id
    },
    create: {
      tenantId: parsedInput.tenantId,
      celebrationType: parsedInput.celebrationType,
      recipientEmployeeId: recipient.id,
      senderEmployeeId: sender.id,
      senderMembershipId: ctx.membershipId,
      celebrationDate: today,
      message: parsedInput.message.trim()
    }
  });

  await notifyEvent({
    tenantId: parsedInput.tenantId,
    eventType:
      parsedInput.celebrationType === 'birthday'
        ? 'birthday.wish_received'
        : 'work_anniversary.wish_received',
    recipientEmployeeIds: [recipient.id],
    entityType: 'celebration_wish',
    entityId: wish.id,
    title:
      parsedInput.celebrationType === 'birthday'
        ? 'New birthday wish'
        : 'New work anniversary wish',
    message: `${sender.displayName} sent you a ${
      parsedInput.celebrationType === 'birthday' ? 'birthday' : 'work anniversary'
    } wish.`,
    actionUrl: '/ess',
    metadata: {
      celebrationDate: toDateKey(today),
      celebrationType: parsedInput.celebrationType,
      senderEmployeeId: sender.id,
      channel: 'in_app'
    }
  });

  logAuditEvent('Celebration wish sent', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    celebrationType: parsedInput.celebrationType,
    recipientEmployeeId: recipient.id,
    senderEmployeeId: sender.id
  });

  return {
    id: wish.id,
    recipientEmployeeId: recipient.id,
    celebrationType: wish.celebrationType,
    celebrationDate: toDateKey(wish.celebrationDate),
    message: wish.message
  };
};

export const runBirthdayNotificationJob = async (now = new Date()) => {
  const tenants = await prisma.tenant.findMany({
    where: {
      status: 'active'
    },
    select: {
      id: true
    }
  });

  const results = [];

  for (const tenant of tenants) {
    const settings = await getBirthdaySettings(tenant.id);
    if (!settings.birthdayFeatureEnabled || !settings.birthdayInAppNotificationsEnabled) {
      results.push({ tenantId: tenant.id, created: 0, skipped: true });
      continue;
    }

    const today = getTenantToday(settings.timezone, now);
    const todayKey = toDateKey(today);
    const employees = await listBirthdayEmployees(tenant.id);
    const todayBirthdays = shapeSummary(settings, employees, {
      includeEmployeeCode: true,
      includeWorkContext: true,
      today,
      upcomingDays: 0
    }).today;

    let created = 0;

    for (const birthday of todayBirthdays) {
      const existing = await prisma.notification.findFirst({
        where: {
          tenantId: tenant.id,
          type: 'birthday.today',
          entityType: 'employee',
          entityId: birthday.employeeId,
          channelRecord: {
            path: ['metadata', 'birthdayDate'],
            equals: todayKey
          }
        },
        select: {
          id: true
        }
      });

      if (existing) {
        continue;
      }

      const notification = await notifyEvent({
        tenantId: tenant.id,
        eventType: 'birthday.today',
        recipientEmployeeIds: [birthday.employeeId],
        entityType: 'employee',
        entityId: birthday.employeeId,
        title: 'Happy birthday',
        message: `Happy birthday, ${birthday.displayName}! Wishing you a wonderful day.`,
        actionUrl: '/ess',
        metadata: {
          birthdayDate: todayKey,
          channel: 'in_app'
        }
      });

      if (notification) {
        created += 1;
      }
    }

    results.push({
      tenantId: tenant.id,
      created,
      skipped: false
    });
  }

  return {
    processedTenants: results.length,
    results
  };
};
