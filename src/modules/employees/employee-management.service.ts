import {
  MembershipRole,
  MembershipStatus,
  ExitCaseStatus,
  Prisma
} from '@prisma/client';
import { z } from 'zod';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { getEffectiveLeavePolicy } from '@/modules/leave-settings/leave-settings.service';
import {
  getStoredEmployeeLeaveLedgerView,
  type LeaveLedgerView
} from '@/modules/leave-balance/leave-balance.service';
import { disableMembership, provisionTenantAccess } from '@/modules/memberships-users';
import {
  assignEmployeeBand,
  getCurrentEmployeeBand,
  listEmployeeBandHistory
} from '@/modules/employee-bands';
import { resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type EmployeeContext = TenantScopedSession | PlatformAdminSession;

const professionalReferenceSchema = z.object({
  name: z.string().trim().max(120).optional().nullable(),
  contactNumber: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().email().max(160).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
  organizationName: z.string().trim().max(160).optional().nullable()
});

const professionalReferencesSchema = z.array(professionalReferenceSchema).max(10);

type ProfessionalReference = z.infer<typeof professionalReferenceSchema>;

const MAX_PROFILE_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_PROFILE_PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const employeeStatusSchema = z.enum([
  'active',
  'onboarding',
  'probation',
  'on_leave',
  'inactive',
  'resigned',
  'terminated',
  'absconding'
]);
const employeeGenderSchema = z.enum([
  'male',
  'female',
  'transgender',
  'prefer_not_to_say'
]);
const employeeNamePrefixSchema = z.enum(['mr', 'ms', 'mrs', 'mx', 'dr', 'prof', 'master', 'miss']);
const employeeWorkModeSchema = z.enum(['wfo', 'wfh', 'hybrid']);
const employmentStatusSchema = z.enum([
  'active',
  'inactive',
  'resigned',
  'terminated',
  'absconding'
]);
const employmentTypeSchema = z.enum([
  'full_time',
  'part_time',
  'temporary',
  'contractual',
  'inter'
]);
const coreEmployeeStatusValues = ['active', 'onboarding', 'probation'] as const;
const membershipRoleSchema = z.enum(['tenant_admin', 'employee']);
const exitEmployeeStatusValues = new Set<z.infer<typeof employmentStatusSchema>>([
  'inactive',
  'resigned',
  'terminated',
  'absconding'
]);

const createEmployeeSchema = z.object({
  tenantId: z.string().min(1),
  professionalReferences: professionalReferencesSchema.optional().nullable(),
  namePrefix: employeeNamePrefixSchema.optional().nullable(),
  firstName: z
    .string()
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(80, 'First name must be 80 characters or fewer'),
  lastName: z
    .string()
    .trim()
    .min(1, 'Last name must be at least 1 character')
    .max(80, 'Last name must be 80 characters or fewer'),
  email: z.string().email(),
  dateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  gender: employeeGenderSchema.optional().nullable(),
  joinDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  joiningCompanyName: z.string().trim().max(160).optional().nullable(),
  departmentId: z.string().min(1).optional().nullable(),
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(32, 'Employee code must be 32 characters or fewer')
    .optional()
    .nullable(),
  designation: z
    .string()
    .trim()
    .min(2, 'Job title must be at least 2 characters')
    .max(120, 'Job title must be 120 characters or fewer')
    .optional()
    .nullable(),
  employeeBandId: z.string().min(1).optional().nullable(),
  bandEffectiveFrom: z.string().datetime().or(z.string().date()).optional().nullable(),
  bandChangeReason: z.string().trim().max(240).optional().nullable(),
  office: z
    .string()
    .trim()
    .min(2, 'Office must be at least 2 characters')
    .max(120, 'Office must be 120 characters or fewer')
    .optional()
    .nullable(),
  managerEmployeeId: z.string().min(1).optional().nullable(),
  lineManagerName: z
    .string()
    .trim()
    .min(2, 'Line manager must be at least 2 characters')
    .max(120, 'Line manager must be 120 characters or fewer')
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .max(32, 'Phone must be 32 characters or fewer')
    .optional()
    .nullable(),
  workMode: employeeWorkModeSchema.optional().nullable(),
  standardWorkingDays: z.coerce.number().int().min(0).max(31).optional().nullable(),
  plannedConfirmationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  actualConfirmationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  oneYearCompletionDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  oneYearSalaryRevisionDate: z
    .string()
    .datetime()
    .or(z.string().date())
    .optional()
    .nullable(),
  timezone: z.string().trim().min(2).max(64).optional().nullable(),
  currentAddressStreetName: z.string().trim().max(120).optional().nullable(),
  currentAddressLandmark: z.string().trim().max(120).optional().nullable(),
  currentAddressCity: z.string().trim().max(120).optional().nullable(),
  currentAddressDistrict: z.string().trim().max(120).optional().nullable(),
  currentAddressState: z.string().trim().max(120).optional().nullable(),
  currentAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  currentAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressStreetName: z.string().trim().max(120).optional().nullable(),
  commuteAddressLandmark: z.string().trim().max(120).optional().nullable(),
  commuteAddressCity: z.string().trim().max(120).optional().nullable(),
  commuteAddressDistrict: z.string().trim().max(120).optional().nullable(),
  commuteAddressState: z.string().trim().max(120).optional().nullable(),
  commuteAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  commuteAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressSameAsCurrent: z.boolean().default(true),
  parentGuardianName: z.string().trim().max(120).optional().nullable(),
  parentGuardianPhone: z.string().trim().max(32).optional().nullable(),
  parentGuardianDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  secondParentGuardianName: z.string().trim().max(120).optional().nullable(),
  secondParentGuardianPhone: z.string().trim().max(32).optional().nullable(),
  secondParentGuardianDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  maritalStatus: z.string().trim().max(32).optional().nullable(),
  spouseName: z.string().trim().max(120).optional().nullable(),
  spouseContactNumber: z.string().trim().max(32).optional().nullable(),
  spouseDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  marriageAnniversaryDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  bloodGroup: z.string().trim().max(12).optional().nullable(),
  medicalContactPersonName: z.string().trim().max(120).optional().nullable(),
  emergencyMedicalContactNumber: z.string().trim().max(32).optional().nullable(),
  medicalConditions: z.string().trim().max(500).optional().nullable(),
  allergies: z.string().trim().max(500).optional().nullable(),
  currentMedicationsOrSupplements: z.string().trim().max(1000).optional().nullable(),
  pastSurgeriesOrProcedures: z.string().trim().max(1000).optional().nullable(),
  mentalHealthHistory: z.string().trim().max(1000).optional().nullable(),
  immunizationStatus: z.string().trim().max(1000).optional().nullable(),
  tobaccoUse: z.string().trim().max(32).optional().nullable(),
  tobaccoFrequencyType: z.string().trim().max(120).optional().nullable(),
  alcoholUse: z.string().trim().max(32).optional().nullable(),
  alcoholFrequencyQuantity: z.string().trim().max(120).optional().nullable(),
  exerciseFrequency: z.string().trim().max(64).optional().nullable(),
  exerciseRoutineDetails: z.string().trim().max(1000).optional().nullable(),
  wakeUpTime: z.string().trim().max(16).optional().nullable(),
  sleepTime: z.string().trim().max(16).optional().nullable(),
  medicalNotes: z.string().trim().max(1000).optional().nullable(),
  panNumber: z.string().trim().max(32).optional().nullable(),
  aadhaarNumber: z.string().trim().max(32).optional().nullable(),
  uanNumber: z.string().trim().max(32).optional().nullable(),
  esicNumber: z.string().trim().max(32).optional().nullable(),
  epsAccountNumber: z.string().trim().max(32).optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankIfscCode: z.string().trim().max(32).optional().nullable(),
  bankAccountNumber: z.string().trim().max(64).optional().nullable(),
  accountHolderName: z.string().trim().max(120).optional().nullable(),
  bankBranch: z.string().trim().max(120).optional().nullable(),
  resignationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  lastWorkingDay: z.string().datetime().or(z.string().date()).optional().nullable(),
  fullAndFinalSettlementDate: z
    .string()
    .datetime()
    .or(z.string().date())
    .optional()
    .nullable(),
  experienceLetterSerialNumber: z.string().trim().max(64).optional().nullable(),
  relievingLetterSerialNumber: z.string().trim().max(64).optional().nullable(),
  employeeStatus: employeeStatusSchema.default('active'),
  employmentStatus: employmentStatusSchema.default('active'),
  employmentType: employmentTypeSchema.default('full_time'),
  loginAccessEnabled: z.boolean().default(false),
  loginEmail: z.string().email().optional().nullable(),
  loginRole: membershipRoleSchema.optional(),
  allowPasswordLogin: z.boolean().optional(),
  allowGoogleLogin: z.boolean().optional(),
  allowMicrosoftLogin: z.boolean().optional(),
  loginPassword: z
    .string()
    .min(8, 'Temporary password must be at least 8 characters')
    .optional()
});

const updateEmployeeSchema = z.object({
  employeeId: z.string().min(1),
  tenantId: z.string().min(1),
  professionalReferences: professionalReferencesSchema.optional().nullable(),
  namePrefix: employeeNamePrefixSchema.optional().nullable(),
  firstName: z
    .string()
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(80, 'First name must be 80 characters or fewer')
    .optional(),
  lastName: z
    .string()
    .trim()
    .min(1, 'Last name must be at least 1 character')
    .max(80, 'Last name must be 80 characters or fewer')
    .optional(),
  email: z.string().email().optional(),
  personalEmail: z.string().trim().email().max(160).optional().nullable(),
  dateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  gender: employeeGenderSchema.optional().nullable(),
  joinDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  joiningCompanyName: z.string().trim().max(160).optional().nullable(),
  departmentId: z.string().min(1).optional().nullable(),
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(32, 'Employee code must be 32 characters or fewer')
    .optional()
    .nullable(),
  designation: z
    .string()
    .trim()
    .min(2, 'Job title must be at least 2 characters')
    .max(120, 'Job title must be 120 characters or fewer')
    .optional()
    .nullable(),
  employeeBandId: z.string().min(1).optional().nullable(),
  bandEffectiveFrom: z.string().datetime().or(z.string().date()).optional().nullable(),
  bandChangeReason: z.string().trim().max(240).optional().nullable(),
  office: z
    .string()
    .trim()
    .min(2, 'Office must be at least 2 characters')
    .max(120, 'Office must be 120 characters or fewer')
    .optional()
    .nullable(),
  managerEmployeeId: z.string().min(1).optional().nullable(),
  lineManagerName: z
    .string()
    .trim()
    .min(2, 'Line manager must be at least 2 characters')
    .max(120, 'Line manager must be 120 characters or fewer')
    .optional()
    .nullable(),
  phone: z
    .string()
    .trim()
    .max(32, 'Phone must be 32 characters or fewer')
    .optional()
    .nullable(),
  workMode: employeeWorkModeSchema.optional().nullable(),
  standardWorkingDays: z.coerce.number().int().min(0).max(31).optional().nullable(),
  plannedConfirmationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  actualConfirmationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  oneYearCompletionDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  oneYearSalaryRevisionDate: z
    .string()
    .datetime()
    .or(z.string().date())
    .optional()
    .nullable(),
  timezone: z.string().trim().min(2).max(64).optional().nullable(),
  currentAddressStreetName: z.string().trim().max(120).optional().nullable(),
  currentAddressLandmark: z.string().trim().max(120).optional().nullable(),
  currentAddressCity: z.string().trim().max(120).optional().nullable(),
  currentAddressDistrict: z.string().trim().max(120).optional().nullable(),
  currentAddressState: z.string().trim().max(120).optional().nullable(),
  currentAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  currentAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressStreetName: z.string().trim().max(120).optional().nullable(),
  commuteAddressLandmark: z.string().trim().max(120).optional().nullable(),
  commuteAddressCity: z.string().trim().max(120).optional().nullable(),
  commuteAddressDistrict: z.string().trim().max(120).optional().nullable(),
  commuteAddressState: z.string().trim().max(120).optional().nullable(),
  commuteAddressPostalCode: z.string().trim().max(32).optional().nullable(),
  commuteAddressCountry: z.string().trim().max(120).optional().nullable(),
  commuteAddressSameAsCurrent: z.boolean().optional(),
  parentGuardianName: z.string().trim().max(120).optional().nullable(),
  parentGuardianPhone: z.string().trim().max(32).optional().nullable(),
  parentGuardianDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  secondParentGuardianName: z.string().trim().max(120).optional().nullable(),
  secondParentGuardianPhone: z.string().trim().max(32).optional().nullable(),
  secondParentGuardianDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  maritalStatus: z.string().trim().max(32).optional().nullable(),
  spouseName: z.string().trim().max(120).optional().nullable(),
  spouseContactNumber: z.string().trim().max(32).optional().nullable(),
  spouseDateOfBirth: z.string().datetime().or(z.string().date()).optional().nullable(),
  marriageAnniversaryDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  bloodGroup: z.string().trim().max(12).optional().nullable(),
  medicalContactPersonName: z.string().trim().max(120).optional().nullable(),
  emergencyMedicalContactNumber: z.string().trim().max(32).optional().nullable(),
  medicalConditions: z.string().trim().max(500).optional().nullable(),
  allergies: z.string().trim().max(500).optional().nullable(),
  currentMedicationsOrSupplements: z.string().trim().max(1000).optional().nullable(),
  pastSurgeriesOrProcedures: z.string().trim().max(1000).optional().nullable(),
  mentalHealthHistory: z.string().trim().max(1000).optional().nullable(),
  immunizationStatus: z.string().trim().max(1000).optional().nullable(),
  tobaccoUse: z.string().trim().max(32).optional().nullable(),
  tobaccoFrequencyType: z.string().trim().max(120).optional().nullable(),
  alcoholUse: z.string().trim().max(32).optional().nullable(),
  alcoholFrequencyQuantity: z.string().trim().max(120).optional().nullable(),
  exerciseFrequency: z.string().trim().max(64).optional().nullable(),
  exerciseRoutineDetails: z.string().trim().max(1000).optional().nullable(),
  wakeUpTime: z.string().trim().max(16).optional().nullable(),
  sleepTime: z.string().trim().max(16).optional().nullable(),
  medicalNotes: z.string().trim().max(1000).optional().nullable(),
  panNumber: z.string().trim().max(32).optional().nullable(),
  aadhaarNumber: z.string().trim().max(32).optional().nullable(),
  uanNumber: z.string().trim().max(32).optional().nullable(),
  esicNumber: z.string().trim().max(32).optional().nullable(),
  epsAccountNumber: z.string().trim().max(32).optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankIfscCode: z.string().trim().max(32).optional().nullable(),
  bankAccountNumber: z.string().trim().max(64).optional().nullable(),
  accountHolderName: z.string().trim().max(120).optional().nullable(),
  bankBranch: z.string().trim().max(120).optional().nullable(),
  resignationDate: z.string().datetime().or(z.string().date()).optional().nullable(),
  lastWorkingDay: z.string().datetime().or(z.string().date()).optional().nullable(),
  fullAndFinalSettlementDate: z
    .string()
    .datetime()
    .or(z.string().date())
    .optional()
    .nullable(),
  experienceLetterSerialNumber: z.string().trim().max(64).optional().nullable(),
  relievingLetterSerialNumber: z.string().trim().max(64).optional().nullable(),
  employeeStatus: employeeStatusSchema.optional(),
  employmentStatus: employmentStatusSchema.optional(),
  employmentType: employmentTypeSchema.optional().nullable(),
  loginAccessEnabled: z.boolean().optional(),
  loginEmail: z.string().email().optional().nullable(),
  loginRole: membershipRoleSchema.optional(),
  allowPasswordLogin: z.boolean().optional(),
  allowGoogleLogin: z.boolean().optional(),
  allowMicrosoftLogin: z.boolean().optional(),
  loginPassword: z
    .string()
    .min(8, 'Temporary password must be at least 8 characters')
    .optional()
});

const listEmployeesFiltersSchema = z.object({
  tenantId: z.string().min(1),
  search: z.string().trim().optional(),
  office: z.string().trim().optional(),
  jobTitle: z.string().trim().optional(),
  employeeStatus: z.union([employeeStatusSchema, z.literal('present')]).optional(),
  accountState: z.enum(['activated', 'need_invitation', 'disabled']).optional(),
  includeOtherStatuses: z.boolean().optional().default(false),
  includeArchived: z.boolean().optional().default(false),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), {
    message: 'Page size must be 10, 25, or 50'
  }).optional().default(10)
});

const ensureTenantScope = (tenantId: string, ctx: EmployeeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Employee');
  }
};

const ensureTenantAdmin = (ctx: EmployeeContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for employee management');
  }
};

const normalizeEmail = (value: string) => value.trim().toLowerCase();

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const deleteEmployeeProfilePhotoStoragePath = async (storagePath: string | null) => {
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

const DEFAULT_PHONE_COUNTRY: CountryCode = 'IN';

const normalizePhoneValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }

  const parsedPhoneNumber = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : parsePhoneNumberFromString(trimmed, DEFAULT_PHONE_COUNTRY);

  if (!parsedPhoneNumber || !parsedPhoneNumber.isValid()) {
    throw new ValidationError('Phone number must include a valid country code and number');
  }

  return parsedPhoneNumber.number;
};

const normalizeEmployeeCode = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toUpperCase() : null;
};

const normalizePersonName = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const PAN_NUMBER_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const AADHAAR_NUMBER_REGEX = /^\d{4} \d{4} \d{4}$/;

const normalizePanNumber = (value: string | null | undefined) => {
  const normalized = value?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return normalized ? normalized : null;
};

const normalizeAadhaarNumber = (value: string | null | undefined) => {
  const digits = value?.replace(/\D/g, '').slice(0, 12);
  return digits ? digits.match(/.{1,4}/g)?.join(' ') ?? digits : null;
};

const validatePanNumber = (value: string | null) => {
  if (value && !PAN_NUMBER_REGEX.test(value)) {
    throw new ValidationError('PAN number must be in format AAAAA9999A');
  }
};

const validateAadhaarNumber = (value: string | null) => {
  if (value && !AADHAAR_NUMBER_REGEX.test(value)) {
    throw new ValidationError('Aadhaar number must be 12 digits in the format 1234 5678 9012');
  }
};

const ALLOWED_CANCELLED_CHEQUE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);
const MAX_CANCELLED_CHEQUE_SIZE_BYTES = 25 * 1024 * 1024;

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const buildDisplayName = ({
  firstName,
  lastName
}: {
  firstName: string | null | undefined;
  lastName: string | null | undefined;
}) => [normalizePersonName(firstName), normalizePersonName(lastName)].filter(Boolean).join(' ');

const toNullableDate = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }

  return new Date(value);
};

const toSentenceCase = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const formatDate = (value: Date | null) => (value ? value.toISOString() : null);

const parseProfessionalReferences = (value: Prisma.JsonValue | null | undefined) => {
  if (!value) {
    return [] as ProfessionalReference[];
  }

  const parsed = professionalReferencesSchema.safeParse(value);
  if (!parsed.success) {
    return [] as ProfessionalReference[];
  }

  return parsed.data.map((reference) => ({
    name: reference.name ?? null,
    contactNumber: reference.contactNumber ?? null,
    email: reference.email ?? null,
    designation: reference.designation ?? null,
    organizationName: reference.organizationName ?? null
  }));
};

const normalizeProfessionalReferences = (
  value: ProfessionalReference[] | null | undefined
): Prisma.JsonArray | null => {
  if (!value) {
    return null;
  }

  const normalized = value
    .map((reference) => {
      const name = normalizeValue(reference.name);
      const contactNumber = normalizePhoneValue(reference.contactNumber);
      const email = reference.email?.trim().toLowerCase() || null;
      const designation = normalizeValue(reference.designation);
      const organizationName = normalizeValue(reference.organizationName);

      const hasAnyValue = Boolean(
        name || contactNumber || email || designation || organizationName
      );

      if (!hasAnyValue) {
        return null;
      }

      if (!name) {
        throw new ValidationError('Professional reference name is required when a reference row is filled.');
      }

      return {
        name,
        contactNumber,
        email,
        designation,
        organizationName
      };
    })
    .filter((reference): reference is NonNullable<typeof reference> => Boolean(reference));

  return normalized.length > 0 ? (normalized as Prisma.JsonArray) : null;
};
const resolveAllowedLoginMethods = ({
  loginAccessEnabled,
  allowPasswordLogin,
  allowGoogleLogin,
  allowMicrosoftLogin
}: {
  loginAccessEnabled: boolean;
  allowPasswordLogin?: boolean;
  allowGoogleLogin?: boolean;
  allowMicrosoftLogin?: boolean;
}) => {
  if (!loginAccessEnabled) {
    return {
      allowPasswordLogin: false,
      allowGoogleLogin: false,
      allowMicrosoftLogin: false
    };
  }

  const resolved = {
    allowPasswordLogin: allowPasswordLogin ?? false,
    allowGoogleLogin: allowGoogleLogin ?? false,
    allowMicrosoftLogin: allowMicrosoftLogin ?? false
  };

  if (
    !resolved.allowPasswordLogin &&
    !resolved.allowGoogleLogin &&
    !resolved.allowMicrosoftLogin
  ) {
    throw new ValidationError(
      'Select at least one login method when access is enabled'
    );
  }

  return resolved;
};

const hasAnyAllowedLoginMethod = (employee: {
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
}) =>
  employee.allowPasswordLogin ||
  employee.allowGoogleLogin ||
  employee.allowMicrosoftLogin;

const resolveAccountState = ({
  membership,
  allowPasswordLogin,
  allowGoogleLogin,
  allowMicrosoftLogin
}: {
  membership:
    | {
        status: MembershipStatus;
      }
    | null;
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
}) => {
  if (
    !membership &&
    !allowPasswordLogin &&
    !allowGoogleLogin &&
    !allowMicrosoftLogin
  ) {
    return 'need_invitation' as const;
  }

  if (
    membership?.status === 'disabled' ||
    membership?.status === 'archived'
  ) {
    return 'disabled' as const;
  }

  return 'activated' as const;
};

type AccountState = ReturnType<typeof resolveAccountState>;

const formatAccountStateLabel = (value: AccountState) =>
  value === 'need_invitation'
    ? 'No Login Access'
    : value === 'activated'
      ? 'Access Granted'
      : 'Access Disabled';

const formatEmployeeStatusLabel = (value: z.infer<typeof employeeStatusSchema>) =>
  toSentenceCase(value);

const formatEmploymentTypeLabel = (value: z.infer<typeof employmentTypeSchema>) => {
  switch (value) {
    case 'full_time':
      return 'Full-Time';
    case 'part_time':
      return 'Part-Time';
    case 'temporary':
      return 'Temporary';
    case 'contractual':
      return 'Contractual';
    case 'inter':
      return 'Inter';
  }

  return value;
};

const resolveEmployeeStatusForDisplay = (
  employeeStatus: string | null | undefined,
  employmentStatus: string | null | undefined
): z.infer<typeof employeeStatusSchema> => {
  if (employmentStatus && employmentStatus !== 'active') {
    return employmentStatus as z.infer<typeof employeeStatusSchema>;
  }

  if (employeeStatus === 'active' || employeeStatus === 'probation') {
    return employeeStatus;
  }

  if (employeeStatus === 'on_leave') {
    return employeeStatus;
  }

  return 'active';
};

const isExitEmployeeStatus = (
  value: string | null | undefined
): value is z.infer<typeof employmentStatusSchema> =>
  value ? exitEmployeeStatusValues.has(value as z.infer<typeof employmentStatusSchema>) : false;

const formatMembershipRoleLabel = (role: MembershipRole | null) => {
  if (!role) {
    return null;
  }

  return role === 'tenant_admin' ? 'Tenant Admin' : 'Employee';
};

const calculateTenure = (joinDate: Date | null) => {
  if (!joinDate) {
    return null;
  }

  const now = new Date();
  let years = now.getUTCFullYear() - joinDate.getUTCFullYear();
  let months = now.getUTCMonth() - joinDate.getUTCMonth();

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years <= 0) {
    return `${String(months || 1)} month${months === 1 ? '' : 's'}`;
  }

  return `${String(years)} year${years === 1 ? '' : 's'}${
    months ? ` ${String(months)} month${months === 1 ? '' : 's'}` : ''
  }`;
};

const formatAddressSection = (
  fields: {
    streetName: string | null;
    landmark: string | null;
    city: string | null;
    district: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
  }
) => ({
  streetName: fields.streetName,
  landmark: fields.landmark,
  city: fields.city,
  district: fields.district,
  state: fields.state,
  postalCode: fields.postalCode,
  country: fields.country
});

const employeeDetailSelect = {
  id: true,
  tenantId: true,
  membershipId: true,
  archivedAt: true,
  departmentId: true,
  officeId: true,
  jobTitleId: true,
  employeeBandId: true,
  employeeCode: true,
  namePrefix: true,
  firstName: true,
  lastName: true,
  displayName: true,
  profilePhotoUrl: true,
  email: true,
  designation: true,
  office: true,
  officeRecord: {
    select: {
      name: true
    }
  },
  lineManagerName: true,
  employeeBandRecord: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true
    }
  },
  employeeStatus: true,
  employmentStatus: true,
  employmentType: true,
  accessRole: true,
  allowPasswordLogin: true,
  allowGoogleLogin: true,
  allowMicrosoftLogin: true,
  joinDate: true,
  joiningCompanyName: true,
  workMode: true,
  standardWorkingDays: true,
  plannedConfirmationDate: true,
  actualConfirmationDate: true,
  oneYearCompletionDate: true,
  oneYearSalaryRevisionDate: true,
  timezone: true,
  membership: {
    select: {
      id: true,
      role: true,
      status: true,
      user: {
        select: {
          id: true,
          email: true,
          displayName: true
        }
      }
    }
  },
  department: true,
  statutoryDetails: true,
  bankDetails: true,
  personalDetails: true,
  healthDetails: true,
  exitDetails: true,
  manager: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  }
} as const;

const employeeSummarySelect = {
  id: true,
  tenantId: true,
  membershipId: true,
  archivedAt: true,
  departmentId: true,
  officeId: true,
  jobTitleId: true,
  employeeBandId: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  displayName: true,
  profilePhotoUrl: true,
  email: true,
  designation: true,
  office: true,
  officeRecord: {
    select: {
      name: true
    }
  },
  lineManagerName: true,
  employeeBandRecord: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true
    }
  },
  employeeStatus: true,
  employmentStatus: true,
  accessRole: true,
  allowPasswordLogin: true,
  allowGoogleLogin: true,
  allowMicrosoftLogin: true,
  joinDate: true,
  membership: {
    select: {
      id: true,
      role: true,
      status: true,
      user: {
        select: {
          id: true,
          email: true,
          displayName: true
        }
      }
    }
  },
  department: {
    select: {
      id: true,
      name: true,
      code: true,
      status: true
    }
  },
  manager: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  }
} as const;

type EmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeDetailSelect;
}>;

type EmployeeSummaryRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeSummarySelect;
}>;

const employeeShellSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true
} as const;

const employeeGeneralSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  email: true,
  namePrefix: true,
  timezone: true,
  firstName: true,
  lastName: true,
  personalDetails: true
} as const;

const employeePersonalSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  personalDetails: true,
  healthDetails: true
} as const;

const employeeEmploymentSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  officeId: true,
  jobTitleId: true,
  employeeBandId: true,
  employeeCode: true,
  joinDate: true,
  joiningCompanyName: true,
  designation: true,
  office: true,
  officeRecord: {
    select: {
      name: true
    }
  },
  employeeBandRecord: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true
    }
  },
  workMode: true,
  standardWorkingDays: true,
  plannedConfirmationDate: true,
  actualConfirmationDate: true,
  oneYearCompletionDate: true,
  oneYearSalaryRevisionDate: true,
  lineManagerName: true,
  employeeStatus: true,
  employmentStatus: true,
  employmentType: true,
  department: {
    select: {
      id: true,
      name: true
    }
  },
  manager: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  }
} as const;

const employeeLeaveSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  joinDate: true,
  plannedConfirmationDate: true,
  actualConfirmationDate: true,
  employeeStatus: true,
  employmentStatus: true
} as const;

const employeeComplianceSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  statutoryDetails: {
    select: {
      panNumber: true,
      aadhaarNumber: true,
      uanNumber: true,
      esicNumber: true,
      epsAccountNumber: true
    }
  }
} as const;

const employeeBankingSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  bankDetails: {
    select: {
      bankName: true,
      bankIfscCode: true,
      bankAccountNumber: true,
      accountHolderName: true,
      bankBranch: true,
      cancelledChequeFileName: true,
      cancelledChequeFileUrl: true,
      cancelledChequeStoragePath: true,
      cancelledChequeMimeType: true,
      cancelledChequeFileSizeBytes: true
    }
  }
} as const;

const employeeExitSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  employmentStatus: true,
  exitDetails: {
    select: {
      resignationDate: true,
      lastWorkingDay: true,
      fullAndFinalSettlementDate: true,
      experienceLetterSerialNumber: true,
      relievingLetterSerialNumber: true
    }
  }
} as const;

const employeeSettingsSelect = {
  id: true,
  displayName: true,
  profilePhotoUrl: true,
  email: true,
  timezone: true,
  accessRole: true,
  allowPasswordLogin: true,
  allowGoogleLogin: true,
  allowMicrosoftLogin: true,
  membership: {
    select: {
      role: true,
      status: true,
      user: {
        select: {
          email: true
        }
      }
    }
  },
  employmentStatus: true
} as const;

type EmployeeShellRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeShellSelect;
}>;

type EmployeeGeneralRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeGeneralSelect;
}>;

type EmployeePersonalRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeePersonalSelect;
}>;

type EmployeeEmploymentRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeEmploymentSelect;
}>;

type EmployeeLeaveRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeLeaveSelect;
}>;

type EmployeeComplianceRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeComplianceSelect;
}>;

type EmployeeBankingRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeBankingSelect;
}>;

type EmployeeExitRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeExitSelect;
}>;

type EmployeeSettingsRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeSettingsSelect;
}>;

export type EmployeeDetailTab =
  | 'general'
  | 'personal'
  | 'health'
  | 'employment'
  | 'compliance'
  | 'banking'
  | 'leave'
  | 'exit'
  | 'settings'
  | 'scheduleOverride';

const formatEmployeeSummary = (
  employee: NonNullable<EmployeeRecord | EmployeeSummaryRecord>
) => {
  const resolvedEmployeeStatus = employee.employeeStatus;
  const resolvedOfficeName = employee.officeRecord?.name ?? employee.office;

  const accountState = resolveAccountState({
    membership: employee.membership,
    allowPasswordLogin: employee.allowPasswordLogin,
    allowGoogleLogin: employee.allowGoogleLogin,
    allowMicrosoftLogin: employee.allowMicrosoftLogin
  });

  return {
    id: employee.id,
    tenantId: employee.tenantId,
    membershipId: employee.membershipId,
    departmentId: employee.departmentId,
    officeId: employee.officeId,
    jobTitleId: employee.jobTitleId,
    employeeCode: employee.employeeCode,
    firstName: employee.firstName,
    lastName: employee.lastName,
    displayName: employee.displayName,
    profilePhotoUrl: employee.profilePhotoUrl,
    email: employee.email,
    designation: employee.designation,
    office: resolvedOfficeName,
    lineManagerName: employee.lineManagerName,
    manager: employee.manager
      ? {
          id: employee.manager.id,
          displayName: employee.manager.displayName,
          email: employee.manager.email
    }
      : null,
    employeeStatus: resolvedEmployeeStatus,
    employeeStatusLabel: formatEmployeeStatusLabel(resolvedEmployeeStatus),
    employmentStatus: employee.employmentStatus,
    accountState,
    accountStateLabel: formatAccountStateLabel(accountState),
    isArchived: Boolean(employee.archivedAt),
    archivedAt: formatDate(employee.archivedAt),
    accessRole: employee.accessRole ?? 'employee',
    allowPasswordLogin: employee.allowPasswordLogin,
    allowGoogleLogin: employee.allowGoogleLogin,
    allowMicrosoftLogin: employee.allowMicrosoftLogin,
    joinDate: formatDate(employee.joinDate),
    department: employee.department
      ? {
          id: employee.department.id,
          name: employee.department.name,
          code: employee.department.code,
          status: employee.department.status
        }
      : null,
    membership: employee.membership
      ? {
          id: employee.membership.id,
          role: employee.membership.role,
          roleLabel: formatMembershipRoleLabel(employee.membership.role),
          status: employee.membership.status,
          user: {
            id: employee.membership.user.id,
            email: employee.membership.user.email,
            displayName: employee.membership.user.displayName
          }
        }
      : null
  };
};

const formatEmployeeShell = (employee: EmployeeShellRecord) => ({
  id: employee.id,
  displayName: employee.displayName,
  profilePhotoUrl: employee.profilePhotoUrl
});

const formatEmployeeGeneral = (employee: EmployeeGeneralRecord) => {
  const personal = employee.personalDetails;

  return {
    professionalReferences: parseProfessionalReferences(personal?.professionalReferences),
    namePrefix: employee.namePrefix,
    firstName: employee.firstName,
    lastName: employee.lastName,
    displayName: employee.displayName,
    profilePhotoUrl: employee.profilePhotoUrl,
    workEmail: employee.email,
    personalEmail: personal?.personalEmail ?? null,
    phone: personal?.phone ?? null,
    dateOfBirth: formatDate(personal?.dateOfBirth ?? null),
    gender: personal?.gender ?? null,
    timezone: employee.timezone,
    currentAddress: formatAddressSection({
      streetName: personal?.currentAddressStreetName ?? null,
      landmark: personal?.currentAddressLandmark ?? null,
      city: personal?.currentAddressCity ?? null,
      district: personal?.currentAddressDistrict ?? null,
      state: personal?.currentAddressState ?? null,
      postalCode: personal?.currentAddressPostalCode ?? null,
      country: personal?.currentAddressCountry ?? null
    }),
    commuteAddress: formatAddressSection({
      streetName: personal?.commuteAddressStreetName ?? null,
      landmark: personal?.commuteAddressLandmark ?? null,
      city: personal?.commuteAddressCity ?? null,
      district: personal?.commuteAddressDistrict ?? null,
      state: personal?.commuteAddressState ?? null,
      postalCode: personal?.commuteAddressPostalCode ?? null,
      country: personal?.commuteAddressCountry ?? null
    }),
    commuteSameAsCurrent: personal?.commuteAddressSameAsCurrent ?? true
  };
};

const formatEmployeePersonal = (employee: EmployeePersonalRecord) => {
  const personal = employee.personalDetails;

  return {
    professionalReferences: parseProfessionalReferences(personal?.professionalReferences),
    parentGuardianName: personal?.parentGuardianName ?? null,
    parentGuardianPhone: personal?.parentGuardianPhone ?? null,
    parentGuardianDateOfBirth: formatDate(personal?.parentGuardianDateOfBirth ?? null),
    secondParentGuardianName: personal?.secondParentGuardianName ?? null,
    secondParentGuardianPhone: personal?.secondParentGuardianPhone ?? null,
    secondParentGuardianDateOfBirth: formatDate(
      personal?.secondParentGuardianDateOfBirth ?? null
    ),
    maritalStatus: personal?.maritalStatus ?? null,
    spouseName: personal?.spouseName ?? null,
    spouseContactNumber: personal?.spouseContactNumber ?? null,
    spouseDateOfBirth: formatDate(personal?.spouseDateOfBirth ?? null),
    marriageAnniversaryDate: formatDate(personal?.marriageAnniversaryDate ?? null),
    bloodGroup: personal?.bloodGroup ?? null
  };
};

const formatEmployeeHealth = (employee: EmployeePersonalRecord) => {
  const personal = employee.personalDetails;
  const health = employee.healthDetails;

  return {
    bloodGroup: personal?.bloodGroup ?? null,
    medicalContactPersonName: health?.medicalContactPersonName ?? null,
    emergencyMedicalContactNumber: health?.emergencyMedicalContactNumber ?? null,
    medicalConditions: health?.medicalConditions ?? null,
    allergies: health?.allergies ?? null,
    currentMedicationsOrSupplements: health?.currentMedicationsOrSupplements ?? null,
    pastSurgeriesOrProcedures: health?.pastSurgeriesOrProcedures ?? null,
    mentalHealthHistory: health?.mentalHealthHistory ?? null,
    immunizationStatus: health?.immunizationStatus ?? null,
    tobaccoUse: health?.tobaccoUse ?? null,
    tobaccoFrequencyType: health?.tobaccoFrequencyType ?? null,
    alcoholUse: health?.alcoholUse ?? null,
    alcoholFrequencyQuantity: health?.alcoholFrequencyQuantity ?? null,
    exerciseFrequency: health?.exerciseFrequency ?? null,
    exerciseRoutineDetails: health?.exerciseRoutineDetails ?? null,
    wakeUpTime: health?.wakeUpTime ?? null,
    sleepTime: health?.sleepTime ?? null,
    medicalNotes: health?.medicalNotes ?? null
  };
};

const formatEmployeeEmployment = (employee: EmployeeEmploymentRecord) => ({
  employeeCode: employee.employeeCode,
  joinDate: formatDate(employee.joinDate),
  tenureLabel: calculateTenure(employee.joinDate),
  joiningCompanyName: employee.joiningCompanyName,
  jobTitleId: employee.jobTitleId,
  employeeBandId: employee.employeeBandId,
  employeeBand: employee.employeeBandRecord
    ? {
        id: employee.employeeBandRecord.id,
        code: employee.employeeBandRecord.code,
        name: employee.employeeBandRecord.name,
        status: employee.employeeBandRecord.status
      }
    : null,
  designation: employee.designation,
  officeId: employee.officeId,
  office: employee.officeRecord?.name ?? employee.office,
  workMode: employee.workMode,
  standardWorkingDays: employee.standardWorkingDays,
  plannedConfirmationDate: formatDate(employee.plannedConfirmationDate),
  actualConfirmationDate: formatDate(employee.actualConfirmationDate),
  oneYearCompletionDate: formatDate(employee.oneYearCompletionDate),
  oneYearSalaryRevisionDate: formatDate(employee.oneYearSalaryRevisionDate),
  lineManagerName: employee.lineManagerName,
  department: employee.department
    ? {
        id: employee.department.id,
        name: employee.department.name
      }
    : null,
  employeeStatus: resolveEmployeeStatusForDisplay(
    employee.employeeStatus,
    employee.employmentStatus
  ),
  employmentType: employee.employmentType
});

const formatEmployeeLeave = (
  employee: EmployeeLeaveRecord,
  ledgerView: LeaveLedgerView
) => ({
  employee: {
    id: employee.id,
    displayName: employee.displayName,
    joinDate: formatDate(employee.joinDate),
    plannedConfirmationDate: formatDate(employee.plannedConfirmationDate),
    actualConfirmationDate: formatDate(employee.actualConfirmationDate),
    employeeStatus: resolveEmployeeStatusForDisplay(
      employee.employeeStatus,
      employee.employmentStatus
    )
  },
  balance: ledgerView.snapshot,
  bucketBalances: ledgerView.bucketBalances,
  ledgerEntries: ledgerView.ledgerEntries,
  accrualRuns: ledgerView.accrualRuns
});

const formatEmployeeCompliance = (employee: EmployeeComplianceRecord) => ({
  panNumber: normalizePanNumber(employee.statutoryDetails?.panNumber) ?? null,
  aadhaarNumber: normalizeAadhaarNumber(employee.statutoryDetails?.aadhaarNumber),
  uanNumber: employee.statutoryDetails?.uanNumber ?? null,
  esicNumber: employee.statutoryDetails?.esicNumber ?? null,
  epsAccountNumber: employee.statutoryDetails?.epsAccountNumber ?? null
});

const formatEmployeeBanking = (employee: EmployeeBankingRecord) => ({
  bankName: employee.bankDetails?.bankName ?? null,
  bankIfscCode: employee.bankDetails?.bankIfscCode ?? null,
  bankAccountNumber: employee.bankDetails?.bankAccountNumber ?? null,
  accountHolderName: employee.bankDetails?.accountHolderName ?? null,
  bankBranch: employee.bankDetails?.bankBranch ?? null,
  cancelledChequeFileName: employee.bankDetails?.cancelledChequeFileName ?? null,
  cancelledChequeFileUrl: employee.bankDetails?.cancelledChequeFileUrl ?? null,
  cancelledChequeStoragePath: employee.bankDetails?.cancelledChequeStoragePath ?? null,
  cancelledChequeMimeType: employee.bankDetails?.cancelledChequeMimeType ?? null,
  cancelledChequeFileSizeBytes: employee.bankDetails?.cancelledChequeFileSizeBytes ?? null
});

type BankDetailsValues = {
  bankName: string | null;
  bankIfscCode: string | null;
  bankAccountNumber: string | null;
  accountHolderName: string | null;
  bankBranch: string | null;
  cancelledChequeFileName: string | null;
  cancelledChequeFileUrl: string | null;
  cancelledChequeStoragePath: string | null;
  cancelledChequeMimeType: string | null;
  cancelledChequeFileSizeBytes: number | null;
};

const bankDetailsSelect = {
  id: true,
  bankName: true,
  bankIfscCode: true,
  bankAccountNumber: true,
  accountHolderName: true,
  bankBranch: true,
  cancelledChequeFileName: true,
  cancelledChequeFileUrl: true,
  cancelledChequeStoragePath: true,
  cancelledChequeMimeType: true,
  cancelledChequeFileSizeBytes: true
} as const;

const hasBankDetailsValues = (values: BankDetailsValues) =>
  Object.values(values).some((value) => value !== null);

const saveEmployeeBankDetails = async ({
  employeeId,
  tenantId,
  values,
  ctx
}: {
  employeeId: string;
  tenantId: string;
  values: BankDetailsValues;
  ctx: EmployeeContext;
}) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      bankDetails: {
        select: bankDetailsSelect
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  if (!hasBankDetailsValues(values)) {
    if (employee.bankDetails) {
      await prisma.employeeBankDetails.delete({
        where: {
          employeeId: employee.id
        }
      });
    }

    return null;
  }

  const nextValues = {
    bankName: values.bankName,
    bankIfscCode: values.bankIfscCode,
    bankAccountNumber: values.bankAccountNumber,
    accountHolderName: values.accountHolderName,
    bankBranch: values.bankBranch,
    cancelledChequeFileName: values.cancelledChequeFileName,
    cancelledChequeFileUrl: values.cancelledChequeFileUrl,
    cancelledChequeStoragePath: values.cancelledChequeStoragePath,
    cancelledChequeMimeType: values.cancelledChequeMimeType,
    cancelledChequeFileSizeBytes: values.cancelledChequeFileSizeBytes
  };

  return prisma.employeeBankDetails.upsert({
    where: {
      employeeId: employee.id
    },
    update: nextValues,
    create: {
      tenantId,
      employeeId: employee.id,
      ...nextValues
    }
  });
};

export const uploadEmployeeCancelledChequeAttachment = async (
  input: {
    employeeId: string;
    tenantId: string;
    file: File;
  },
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const employee = await prisma.employee.findFirst({
    where: {
      id: input.employeeId,
      tenantId: input.tenantId
    },
    select: {
      id: true,
      bankDetails: {
        select: bankDetailsSelect
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', input.employeeId);
  }

  if (input.file.size <= 0) {
    throw new ValidationError('Uploaded file is empty');
  }

  if (input.file.size > MAX_CANCELLED_CHEQUE_SIZE_BYTES) {
    throw new ValidationError('Cancelled cheque file size exceeds 25 MB limit');
  }

  if (!ALLOWED_CANCELLED_CHEQUE_TYPES.has(input.file.type)) {
    throw new ValidationError('Only JPG, PNG, WEBP, and PDF cancelled cheque files are allowed');
  }

  const originalName = input.file.name || 'cancelled-cheque';
  const safeName = sanitizeFileName(originalName) || 'cancelled-cheque';
  const storagePath = `tenants/${input.tenantId}/employees/${input.employeeId}/banking/${String(Date.now())}-${safeName}`;
  const buffer = Buffer.from(await input.file.arrayBuffer());
  const bucket = getFirebaseAdminStorage().bucket();
  const storageFile = bucket.file(storagePath);

  await storageFile.save(buffer, {
    resumable: false,
    metadata: {
      contentType: input.file.type || 'application/octet-stream'
    }
  });

  try {
    const [fileUrl] = await storageFile.getSignedUrl({
      action: 'read',
      expires: '03-01-2500'
    });

    const previousStoragePath = employee.bankDetails?.cancelledChequeStoragePath ?? null;

    await saveEmployeeBankDetails({
      employeeId: input.employeeId,
      tenantId: input.tenantId,
      ctx,
      values: {
        bankName: employee.bankDetails?.bankName ?? null,
        bankIfscCode: employee.bankDetails?.bankIfscCode ?? null,
        bankAccountNumber: employee.bankDetails?.bankAccountNumber ?? null,
        accountHolderName: employee.bankDetails?.accountHolderName ?? null,
        bankBranch: employee.bankDetails?.bankBranch ?? null,
        cancelledChequeFileName: originalName,
        cancelledChequeFileUrl: fileUrl,
        cancelledChequeStoragePath: storagePath,
        cancelledChequeMimeType: input.file.type || null,
        cancelledChequeFileSizeBytes: input.file.size
      }
    });

    if (previousStoragePath && previousStoragePath !== storagePath) {
      await bucket.file(previousStoragePath).delete({ ignoreNotFound: true });
    }

    return formatEmployeeBanking(
      await getEmployeeRecordBySelect(input.employeeId, input.tenantId, employeeBankingSelect)
    );
  } catch (error) {
    await storageFile.delete({ ignoreNotFound: true });
    throw error;
  }
};

const formatEmployeeExit = (employee: EmployeeExitRecord) => ({
  employmentStatus: employee.employmentStatus,
  resignationDate: formatDate(employee.exitDetails?.resignationDate ?? null),
  lastWorkingDay: formatDate(employee.exitDetails?.lastWorkingDay ?? null),
  fullAndFinalSettlementDate: formatDate(
    employee.exitDetails?.fullAndFinalSettlementDate ?? null
  ),
  experienceLetterSerialNumber:
    employee.exitDetails?.experienceLetterSerialNumber ?? null,
  relievingLetterSerialNumber:
    employee.exitDetails?.relievingLetterSerialNumber ?? null
});

const formatEmployeeSettings = (employee: EmployeeSettingsRecord) => {
  const accountState = resolveAccountState({
    membership: employee.membership,
    allowPasswordLogin: employee.allowPasswordLogin,
    allowGoogleLogin: employee.allowGoogleLogin,
    allowMicrosoftLogin: employee.allowMicrosoftLogin
  });
  const resolvedLoginRole = employee.accessRole ?? employee.membership?.role ?? null;
  const loginRole =
    resolvedLoginRole === 'tenant_admin' || resolvedLoginRole === 'employee'
      ? resolvedLoginRole
      : null;

  return {
    loginAccessEnabled: hasAnyAllowedLoginMethod(employee),
    accountState,
    accountStateLabel: formatAccountStateLabel(accountState),
    loginEmail: employee.membership?.user.email ?? null,
    loginRole,
    loginRoleLabel: formatMembershipRoleLabel(loginRole),
    allowPasswordLogin: employee.allowPasswordLogin,
    allowGoogleLogin: employee.allowGoogleLogin,
    allowMicrosoftLogin: employee.allowMicrosoftLogin,
    timezone: employee.timezone
  };
};

const formatEmployeeDetail = async (
  employee: NonNullable<EmployeeRecord>,
  ctx: EmployeeContext
) => {
  const summary = formatEmployeeSummary(employee);
  const resolvedWorkSchedule =
    employee.employmentStatus === 'terminated'
      ? null
      : await resolveWorkScheduleForEmployee(employee.id, new Date(), ctx).catch(() => null);

  return {
    ...summary,
    phone: employee.personalDetails?.phone ?? null,
    timezone: employee.timezone,
    dateOfBirth: formatDate(employee.personalDetails?.dateOfBirth ?? null),
    gender: employee.personalDetails?.gender ?? null,
    employmentStatus: employee.employmentStatus,
    employmentType: employee.employmentType,
    employmentStatusLabel: toSentenceCase(employee.employmentStatus),
    tenureLabel: calculateTenure(employee.joinDate),
    general: formatEmployeeGeneral(employee),
    employment: {
      employeeCode: employee.employeeCode,
      joinDate: formatDate(employee.joinDate),
      tenureLabel: calculateTenure(employee.joinDate),
      joiningCompanyName: employee.joiningCompanyName,
      employeeBandId: employee.employeeBandId,
      employeeBand: employee.employeeBandRecord
        ? {
            id: employee.employeeBandRecord.id,
            code: employee.employeeBandRecord.code,
            name: employee.employeeBandRecord.name,
            status: employee.employeeBandRecord.status
          }
        : null,
      designation: employee.designation,
      office: employee.office,
      workMode: employee.workMode,
      employmentType: employee.employmentType,
      standardWorkingDays: employee.standardWorkingDays,
      plannedConfirmationDate: formatDate(employee.plannedConfirmationDate),
      actualConfirmationDate: formatDate(employee.actualConfirmationDate),
      oneYearCompletionDate: formatDate(employee.oneYearCompletionDate),
      oneYearSalaryRevisionDate: formatDate(employee.oneYearSalaryRevisionDate),
      lineManagerName: employee.lineManagerName,
      department: employee.department
        ? {
            id: employee.department.id,
            name: employee.department.name
          }
        : null,
      employeeStatus: employee.employeeStatus,
      employmentStatus: employee.employmentStatus,
      timeline: [
        {
          effectiveDate: formatDate(employee.joinDate),
          jobTitle: employee.designation,
          lineManagerName: employee.lineManagerName,
          office: employee.office,
          employmentType: formatEmploymentTypeLabel(employee.employmentType)
        }
      ]
    },
    compliance: {
      panNumber: employee.statutoryDetails?.panNumber ?? null,
      aadhaarNumber: employee.statutoryDetails?.aadhaarNumber ?? null,
      uanNumber: employee.statutoryDetails?.uanNumber ?? null,
      esicNumber: employee.statutoryDetails?.esicNumber ?? null,
      epsAccountNumber: employee.statutoryDetails?.epsAccountNumber ?? null
    },
    banking: {
      bankName: employee.bankDetails?.bankName ?? null,
      bankIfscCode: employee.bankDetails?.bankIfscCode ?? null,
      bankAccountNumber: employee.bankDetails?.bankAccountNumber ?? null
    },
    exit: {
      employmentStatus: employee.employmentStatus,
      resignationDate: formatDate(employee.exitDetails?.resignationDate ?? null),
      lastWorkingDay: formatDate(employee.exitDetails?.lastWorkingDay ?? null),
      fullAndFinalSettlementDate: formatDate(
        employee.exitDetails?.fullAndFinalSettlementDate ?? null
      ),
      experienceLetterSerialNumber:
        employee.exitDetails?.experienceLetterSerialNumber ?? null,
      relievingLetterSerialNumber:
        employee.exitDetails?.relievingLetterSerialNumber ?? null
    },
    settings: {
      loginAccessEnabled: hasAnyAllowedLoginMethod(employee),
      accountState: summary.accountState,
      accountStateLabel: summary.accountStateLabel,
      loginEmail: employee.membership?.user.email ?? null,
      loginRole: employee.accessRole ?? employee.membership?.role ?? null,
      loginRoleLabel: formatMembershipRoleLabel(
        employee.accessRole ?? employee.membership?.role ?? null
      ),
      allowPasswordLogin: employee.allowPasswordLogin,
      allowGoogleLogin: employee.allowGoogleLogin,
      allowMicrosoftLogin: employee.allowMicrosoftLogin,
      timezone: employee.timezone
    },
    resolvedWorkSchedule
  };
};

const logAuditEvent = (
  message: string,
  payload: Record<string, unknown>
) => {
  logger.info({
    service: 'employees',
    auditEvent: true,
    message,
    ...payload
  });
};

const resolveDepartment = async (
  departmentId: string | null | undefined,
  tenantId: string
) => {
  if (!departmentId) {
    return null;
  }

  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      tenantId
    }
  });

  if (!department) {
    throw new NotFoundError('Department', departmentId);
  }

  if (department.status !== 'active') {
    throw new ConflictError('Only active departments can be assigned to employees');
  }

  return department;
};

const resolveOffice = async (officeName: string | null | undefined, tenantId: string) => {
  const normalizedOfficeName = normalizeValue(officeName);
  if (!normalizedOfficeName) {
    return null;
  }

  const office = await prisma.office.findFirst({
    where: {
      tenantId,
      name: {
        equals: normalizedOfficeName,
        mode: 'insensitive'
      }
    }
  });

  if (!office) {
    throw new NotFoundError('Office');
  }

  if (office.status !== 'active') {
    throw new ConflictError('Only active offices can be assigned to employees');
  }

  return office;
};

const resolveJobTitle = async (
  jobTitleName: string | null | undefined,
  tenantId: string
) => {
  const normalizedJobTitleName = normalizeValue(jobTitleName);
  if (!normalizedJobTitleName) {
    return null;
  }

  const jobTitle = await prisma.jobTitle.findFirst({
    where: {
      tenantId,
      title: {
        equals: normalizedJobTitleName,
        mode: 'insensitive'
      }
    }
  });

  if (!jobTitle) {
    throw new NotFoundError('Job title');
  }

  if (jobTitle.status !== 'active') {
    throw new ConflictError('Only active job titles can be assigned to employees');
  }

  return jobTitle;
};

const resolveManager = async (
  managerEmployeeId: string | null | undefined,
  tenantId: string,
  employeeIdToExclude?: string
) => {
  if (!managerEmployeeId) {
    return null;
  }

  const manager = await prisma.employee.findFirst({
    where: {
      id: managerEmployeeId,
      tenantId
    },
    select: {
      id: true,
      displayName: true,
      email: true
    }
  });

  if (!manager) {
    throw new NotFoundError('Manager employee', managerEmployeeId);
  }

  if (employeeIdToExclude && manager.id === employeeIdToExclude) {
    throw new ConflictError('Employee cannot be their own manager');
  }

  return manager;
};

const assertEmployeeUniqueness = async ({
  tenantId,
  email,
  employeeCode,
  employeeId
}: {
  tenantId: string;
  email: string;
  employeeCode: string | null;
  employeeId?: string;
}) => {
  const duplicateEmployee = await prisma.employee.findFirst({
    where: {
      tenantId,
      archivedAt: null,
      id: employeeId
        ? {
            not: employeeId
          }
        : undefined,
      OR: [
        { email: { equals: email, mode: 'insensitive' } },
        ...(employeeCode
          ? [{ employeeCode: { equals: employeeCode, mode: 'insensitive' as const } }]
          : [])
      ]
    }
  });

  if (!duplicateEmployee) {
    return;
  }

  if (duplicateEmployee.email.toLowerCase() === email.toLowerCase()) {
    throw new ConflictError('Employee email already exists for this tenant');
  }

  throw new ConflictError('Employee code already exists for this tenant');
};

const getEmployeeRecord = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: employeeDetailSelect
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const getEmployeeRecordBySelect = async <T extends Prisma.EmployeeSelect>(
  employeeId: string,
  tenantId: string,
  select: T
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const getFilterOptions = async (tenantId: string) => {
  const [employees, offices, jobTitles] = await Promise.all([
    prisma.employee.findMany({
      where: {
        tenantId,
        archivedAt: null
      },
      select: {
        officeId: true,
        designation: true,
        office: true,
        officeRecord: {
          select: {
            name: true
          }
        }
      }
    }),
    prisma.office.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      orderBy: {
        name: 'asc'
      },
      select: {
        id: true,
        name: true
      }
    }),
    prisma.jobTitle.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      orderBy: {
        title: 'asc'
      },
      select: {
        id: true,
        title: true
      }
    })
  ]);

  const activeOfficeNames = offices.map((office) => office.name);
  const employeeOfficeNames = employees
    .map((employee) => employee.officeRecord?.name ?? employee.office)
    .filter((office): office is string => Boolean(office));
  const officeValues = Array.from(
    new Set([...activeOfficeNames, ...employeeOfficeNames])
  ).sort((a, b) => a.localeCompare(b));
  const jobTitleValues = jobTitles.length
    ? jobTitles.map((jobTitle) => jobTitle.title)
    : [...new Set(employees.map((employee) => employee.designation).filter(Boolean))];

  return {
    offices: officeValues,
    jobTitles: jobTitleValues,
    employeeStatuses: employeeStatusSchema.options.map((value) => ({
      value,
      label: formatEmployeeStatusLabel(value)
    })),
    employmentTypes: employmentTypeSchema.options.map((value) => ({
      value,
      label: formatEmploymentTypeLabel(value)
    }))
  };
};

export const getEmployeeEditorOptions = async (
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const [departments, offices, jobTitles, employeeBands, managers] = await Promise.all([
    prisma.department.findMany({
      where: {
        tenantId,
        status: { in: ['active', 'archived'] }
      },
      orderBy: {
        name: 'asc'
      },
      select: {
        id: true,
        name: true,
        code: true,
        status: true
      }
    }),
    prisma.office.findMany({
      where: {
        tenantId,
        status: { in: ['active', 'archived'] }
      },
      orderBy: {
        name: 'asc'
      },
      select: {
        id: true,
        name: true,
        country: true,
        timezone: true,
        status: true
      }
    }),
    prisma.jobTitle.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      orderBy: {
        title: 'asc'
      },
      select: {
        id: true,
        title: true,
        description: true,
        status: true
      }
    }),
    prisma.employeeBand.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        status: true
      }
    }),
    prisma.employee.findMany({
      where: {
        tenantId,
        archivedAt: null,
        employmentStatus: {
          not: 'terminated'
        }
      },
      orderBy: {
        displayName: 'asc'
      },
      select: {
        id: true,
        displayName: true,
        email: true
      }
    })
  ]);

  return {
    departments,
    offices,
    jobTitles,
    employeeBands,
    managers
  };
};

export const listEmployees = async (
  input: z.input<typeof listEmployeesFiltersSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = listEmployeesFiltersSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const matchingJobTitleIds = parsedInput.jobTitle
    ? (
        await prisma.jobTitle.findMany({
          where: {
            tenantId: parsedInput.tenantId,
            title: {
              equals: parsedInput.jobTitle,
              mode: 'insensitive'
            }
          },
          select: {
            id: true
          }
        })
      ).map((jobTitle) => jobTitle.id)
    : [];
  const matchingOfficeIds = parsedInput.office
    ? (
        await prisma.office.findMany({
          where: {
            tenantId: parsedInput.tenantId,
            name: {
              equals: parsedInput.office,
              mode: 'insensitive'
            }
          },
          select: {
            id: true
          }
        })
      ).map((office) => office.id)
    : [];

  const accountStateWhere: Prisma.EmployeeWhereInput = parsedInput.accountState === 'activated'
    ? {
        AND: [
          {
            OR: [
              { membership: { is: { status: { notIn: ['disabled', 'archived'] } } } },
              {
                AND: [
                  { membership: { is: null } },
                  {
                    OR: [
                      { allowPasswordLogin: true },
                      { allowGoogleLogin: true },
                      { allowMicrosoftLogin: true }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      }
    : parsedInput.accountState === 'need_invitation'
      ? {
          AND: [
            { membership: { is: null } },
            { allowPasswordLogin: false },
            { allowGoogleLogin: false },
            { allowMicrosoftLogin: false }
          ]
        }
      : parsedInput.accountState === 'disabled'
        ? { AND: [{ membership: { is: { status: { in: ['disabled', 'archived'] } } } }] }
        : {};

  const employeeWhere: Prisma.EmployeeWhereInput = {
    tenantId: parsedInput.tenantId,
      ...(parsedInput.includeArchived ? {} : { archivedAt: null }),
      ...(parsedInput.search
        ? {
            OR: [
              { displayName: { contains: parsedInput.search, mode: 'insensitive' } },
              { email: { contains: parsedInput.search, mode: 'insensitive' } },
              { designation: { contains: parsedInput.search, mode: 'insensitive' } },
              { employeeCode: { contains: parsedInput.search, mode: 'insensitive' } }
            ]
          }
        : {}),
      ...(parsedInput.office
        ? {
            OR: [
              ...(matchingOfficeIds.length > 0
                ? [
                    {
                      officeId: {
                        in: matchingOfficeIds
                      }
                    }
                  ]
                : []),
              {
                office: {
                  equals: parsedInput.office,
                  mode: 'insensitive'
                }
              }
            ]
          }
        : {}),
      ...(parsedInput.jobTitle
        ? {
            OR: [
              ...(matchingJobTitleIds.length > 0
                ? [
                    {
                      jobTitleId: {
                        in: matchingJobTitleIds
                      }
                    }
                  ]
                : []),
              {
                designation: {
                  equals: parsedInput.jobTitle,
                  mode: 'insensitive'
                }
              }
            ]
          }
        : {}),
      ...(parsedInput.employeeStatus
        ? parsedInput.employeeStatus === 'present'
          ? {
              employeeStatus: {
                in: ['active', 'probation'] as never
              }
            }
          : {
              employeeStatus: parsedInput.employeeStatus as never
            }
        : parsedInput.includeOtherStatuses
          ? {}
          : {
              employeeStatus: {
                in: [...coreEmployeeStatusValues] as never
              }
            }),
      ...accountStateWhere
  };
  const summaryBaseWhere: Prisma.EmployeeWhereInput = {
    tenantId: parsedInput.tenantId,
    archivedAt: null
  };
  const activatedAccountWhere: Prisma.EmployeeWhereInput = {
    OR: [
      { membership: { is: { status: { notIn: ['disabled', 'archived'] } } } },
      {
        AND: [
          { membership: { is: null } },
          {
            OR: [
              { allowPasswordLogin: true },
              { allowGoogleLogin: true },
              { allowMicrosoftLogin: true }
            ]
          }
        ]
      }
    ]
  };
  const [totalCount, employees, presentEmployees, activeEmployees, onboardingEmployees, accessGrantedEmployees] = await Promise.all([
    prisma.employee.count({ where: employeeWhere }),
    prisma.employee.findMany({
      where: employeeWhere,
      select: employeeSummarySelect,
      orderBy: [{ employeeStatus: 'asc' }, { displayName: 'asc' }],
      skip: (parsedInput.page - 1) * parsedInput.pageSize,
      take: parsedInput.pageSize
    }),
    prisma.employee.count({
      where: {
        ...summaryBaseWhere,
        employeeStatus: { in: ['active', 'probation'] }
      }
    }),
    prisma.employee.count({ where: { ...summaryBaseWhere, employeeStatus: 'active' } }),
    prisma.employee.count({ where: { ...summaryBaseWhere, employeeStatus: 'onboarding' } }),
    prisma.employee.count({ where: { ...summaryBaseWhere, ...activatedAccountWhere } })
  ]);

  return {
    employees: employees.map(formatEmployeeSummary),
    filters: await getFilterOptions(parsedInput.tenantId),
    pagination: {
      page: parsedInput.page,
      pageSize: parsedInput.pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / parsedInput.pageSize))
    },
    summary: {
      total: presentEmployees,
      activeCount: activeEmployees,
      onboardingCount: onboardingEmployees,
      accessEnabledCount: accessGrantedEmployees
    }
  };
};

export const getEmployeeById = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  return formatEmployeeDetail(await getEmployeeRecord(employeeId, tenantId), ctx);
};

export const getEmployeeShellById = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  return formatEmployeeShell(
    await getEmployeeRecordBySelect(employeeId, tenantId, employeeShellSelect)
  );
};

export const getEmployeeTabDataById = async (
  employeeId: string,
  tenantId: string,
  tab: EmployeeDetailTab,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  if (tab === 'general') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeGeneralSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      general: formatEmployeeGeneral(employee)
    };
  }

  if (tab === 'personal') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeePersonalSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      personal: formatEmployeePersonal(employee)
    };
  }

  if (tab === 'health') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeePersonalSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      health: formatEmployeeHealth(employee)
    };
  }

  if (tab === 'employment') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeEmploymentSelect
    );
    const [currentEmployeeBand, bandHistory] = await Promise.all([
      getCurrentEmployeeBand(employeeId, tenantId, ctx),
      listEmployeeBandHistory(employeeId, tenantId, ctx)
    ]);

    return {
      shell: formatEmployeeShell(employee),
      employment: formatEmployeeEmployment(employee),
      currentEmployeeBand,
      bandHistory,
      manager: employee.manager
        ? {
            id: employee.manager.id,
            displayName: employee.manager.displayName,
            email: employee.manager.email
          }
        : null
    };
  }

  if (tab === 'compliance') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeComplianceSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      compliance: formatEmployeeCompliance(employee)
    };
  }

  if (tab === 'banking') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeBankingSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      banking: formatEmployeeBanking(employee)
    };
  }

  if (tab === 'leave') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeLeaveSelect
    );
    const policy = await getEffectiveLeavePolicy(tenantId);
    const ledgerView = await prisma.$transaction(
      (tx) => getStoredEmployeeLeaveLedgerView(tx, tenantId, employeeId, new Date(), policy),
      {
        timeout: 20000
      }
    );

    return {
      shell: formatEmployeeShell(employee),
      leave: formatEmployeeLeave(employee, ledgerView)
    };
  }

  if (tab === 'exit') {
    const employee = await getEmployeeRecordBySelect(employeeId, tenantId, employeeExitSelect);
    const exitCase = await prisma.exitCase.findFirst({
      where: { tenantId, employeeId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, exitReason: true, status: true, confirmedLastWorkingDay: true, caseOwner: { select: { user: { select: { displayName: true } } } } }
    });

    return {
      shell: formatEmployeeShell(employee),
      exit: formatEmployeeExit(employee),
      exitCase: exitCase ? { id: exitCase.id, exitReason: exitCase.exitReason, status: exitCase.status, confirmedLastWorkingDay: exitCase.confirmedLastWorkingDay?.toISOString() ?? null, ownerName: exitCase.caseOwner?.user.displayName ?? null } : null
    };
  }

  if (tab === 'settings') {
    const employee = await getEmployeeRecordBySelect(
      employeeId,
      tenantId,
      employeeSettingsSelect
    );

    return {
      shell: formatEmployeeShell(employee),
      settings: formatEmployeeSettings(employee)
    };
  }

  const employee = await getEmployeeRecordBySelect(
    employeeId,
    tenantId,
    employeeSettingsSelect
  );
  const resolvedWorkSchedule =
    employee.employmentStatus === 'terminated'
      ? null
      : await resolveWorkScheduleForEmployee(employee.id, new Date(), ctx).catch(() => null);

  return {
    shell: formatEmployeeShell(employee),
    resolvedWorkSchedule
  };
};

export const createEmployee = async (
  input: z.input<typeof createEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = createEmployeeSchema.parse(input);
  const normalizedEmail = normalizeEmail(parsedInput.email);
  const normalizedEmployeeCode = normalizeEmployeeCode(parsedInput.employeeCode);
  const normalizedLineManagerName = normalizePersonName(parsedInput.lineManagerName);
  const normalizedPhone = normalizePhoneValue(parsedInput.phone);
  const normalizedTimezone = normalizeValue(parsedInput.timezone);
  const normalizedCurrentAddressStreetName = normalizeValue(
    parsedInput.currentAddressStreetName
  );
  const normalizedCurrentAddressLandmark = normalizeValue(parsedInput.currentAddressLandmark);
  const normalizedCurrentAddressCity = normalizeValue(parsedInput.currentAddressCity);
  const normalizedCurrentAddressDistrict = normalizeValue(parsedInput.currentAddressDistrict);
  const normalizedCurrentAddressState = normalizeValue(parsedInput.currentAddressState);
  const normalizedCurrentAddressPostalCode = normalizeValue(
    parsedInput.currentAddressPostalCode
  );
  const normalizedCurrentAddressCountry = normalizeValue(parsedInput.currentAddressCountry);
  const normalizedCommuteAddressStreetName = normalizeValue(
    parsedInput.commuteAddressStreetName
  );
  const normalizedCommuteAddressLandmark = normalizeValue(parsedInput.commuteAddressLandmark);
  const normalizedCommuteAddressCity = normalizeValue(parsedInput.commuteAddressCity);
  const normalizedCommuteAddressDistrict = normalizeValue(parsedInput.commuteAddressDistrict);
  const normalizedCommuteAddressState = normalizeValue(parsedInput.commuteAddressState);
  const normalizedCommuteAddressPostalCode = normalizeValue(
    parsedInput.commuteAddressPostalCode
  );
  const normalizedCommuteAddressCountry = normalizeValue(parsedInput.commuteAddressCountry);
  const commuteAddressSameAsCurrent = parsedInput.commuteAddressSameAsCurrent;
  const normalizedParentGuardianName = normalizeValue(parsedInput.parentGuardianName);
  const normalizedProfessionalReferences = normalizeProfessionalReferences(
    parsedInput.professionalReferences
  );
  const normalizedParentGuardianPhone = normalizePhoneValue(parsedInput.parentGuardianPhone);
  const normalizedParentGuardianDateOfBirth = toNullableDate(parsedInput.parentGuardianDateOfBirth);
  const normalizedSecondParentGuardianName = normalizeValue(
    parsedInput.secondParentGuardianName
  );
  const normalizedSecondParentGuardianPhone = normalizePhoneValue(
    parsedInput.secondParentGuardianPhone
  );
  const normalizedSecondParentGuardianDateOfBirth = toNullableDate(
    parsedInput.secondParentGuardianDateOfBirth
  );
  const normalizedMaritalStatus = normalizeValue(parsedInput.maritalStatus);
  const normalizedSpouseName = normalizeValue(parsedInput.spouseName);
  const normalizedSpouseContactNumber = normalizePhoneValue(parsedInput.spouseContactNumber);
  const normalizedSpouseDateOfBirth = toNullableDate(parsedInput.spouseDateOfBirth);
  const normalizedMarriageAnniversaryDate = toNullableDate(
    parsedInput.marriageAnniversaryDate
  );
  const normalizedBloodGroup = normalizeValue(parsedInput.bloodGroup);
  const normalizedMedicalContactPersonName = normalizeValue(
    parsedInput.medicalContactPersonName
  );
  const normalizedEmergencyMedicalContactNumber = normalizePhoneValue(
    parsedInput.emergencyMedicalContactNumber
  );
  const normalizedMedicalConditions = normalizeValue(parsedInput.medicalConditions);
  const normalizedAllergies = normalizeValue(parsedInput.allergies);
  const normalizedCurrentMedicationsOrSupplements = normalizeValue(
    parsedInput.currentMedicationsOrSupplements
  );
  const normalizedPastSurgeriesOrProcedures = normalizeValue(
    parsedInput.pastSurgeriesOrProcedures
  );
  const normalizedMentalHealthHistory = normalizeValue(parsedInput.mentalHealthHistory);
  const normalizedImmunizationStatus = normalizeValue(parsedInput.immunizationStatus);
  const normalizedTobaccoUse = normalizeValue(parsedInput.tobaccoUse);
  const normalizedTobaccoFrequencyType = normalizeValue(parsedInput.tobaccoFrequencyType);
  const normalizedAlcoholUse = normalizeValue(parsedInput.alcoholUse);
  const normalizedAlcoholFrequencyQuantity = normalizeValue(
    parsedInput.alcoholFrequencyQuantity
  );
  const normalizedExerciseFrequency = normalizeValue(parsedInput.exerciseFrequency);
  const normalizedExerciseRoutineDetails = normalizeValue(
    parsedInput.exerciseRoutineDetails
  );
  const normalizedWakeUpTime = normalizeValue(parsedInput.wakeUpTime);
  const normalizedSleepTime = normalizeValue(parsedInput.sleepTime);
  const normalizedMedicalNotes = normalizeValue(parsedInput.medicalNotes);
  const normalizedJoiningCompanyName = normalizeValue(parsedInput.joiningCompanyName);
  const normalizedEmploymentType = parsedInput.employmentType;
  const normalizedPanNumber = normalizePanNumber(parsedInput.panNumber);
  const normalizedAadhaarNumber = normalizeAadhaarNumber(parsedInput.aadhaarNumber);
  const normalizedUanNumber = normalizeValue(parsedInput.uanNumber);
  const normalizedEsicNumber = normalizeValue(parsedInput.esicNumber);
  const normalizedEpsAccountNumber = normalizeValue(parsedInput.epsAccountNumber);
  const normalizedBankName = normalizeValue(parsedInput.bankName);
  const normalizedBankIfscCode = normalizeValue(parsedInput.bankIfscCode);
  const normalizedBankAccountNumber = normalizeValue(parsedInput.bankAccountNumber);
  const normalizedAccountHolderName = normalizeValue(parsedInput.accountHolderName);
  const normalizedBankBranch = normalizeValue(parsedInput.bankBranch);
  const normalizedExperienceLetterSerialNumber = normalizeValue(
    parsedInput.experienceLetterSerialNumber
  );
  const normalizedRelievingLetterSerialNumber = normalizeValue(
    parsedInput.relievingLetterSerialNumber
  );
  const normalizedFirstName = normalizePersonName(parsedInput.firstName);
  const normalizedLastName = normalizePersonName(parsedInput.lastName);

  validatePanNumber(normalizedPanNumber);
  validateAadhaarNumber(normalizedAadhaarNumber);

  const displayName = buildDisplayName({
    firstName: normalizedFirstName,
    lastName: normalizedLastName
  });
  const allowedLoginMethods = resolveAllowedLoginMethods({
    loginAccessEnabled: parsedInput.loginAccessEnabled,
    allowPasswordLogin: parsedInput.allowPasswordLogin,
    allowGoogleLogin: parsedInput.allowGoogleLogin,
    allowMicrosoftLogin: parsedInput.allowMicrosoftLogin
  });

  const department = await resolveDepartment(
    parsedInput.departmentId,
    parsedInput.tenantId
  );
  const office = await resolveOffice(parsedInput.office, parsedInput.tenantId);
  const jobTitle = await resolveJobTitle(parsedInput.designation, parsedInput.tenantId);
  const manager = await resolveManager(parsedInput.managerEmployeeId, parsedInput.tenantId);

  if (allowedLoginMethods.allowPasswordLogin && !parsedInput.loginPassword) {
    throw new ValidationError(
      'Temporary password is required when password login is enabled'
    );
  }

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: normalizedEmail,
    employeeCode: normalizedEmployeeCode
  });

  const provisionalEmployee = await prisma.employee.create({
    data: {
      tenantId: parsedInput.tenantId,
      departmentId: department?.id ?? null,
      officeId: office?.id ?? null,
      jobTitleId: jobTitle?.id ?? null,
      accessRole: parsedInput.loginAccessEnabled
        ? parsedInput.loginRole ?? 'employee'
        : null,
      allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
      allowGoogleLogin: allowedLoginMethods.allowGoogleLogin,
      allowMicrosoftLogin: allowedLoginMethods.allowMicrosoftLogin,
      employeeCode: normalizedEmployeeCode,
      namePrefix: parsedInput.namePrefix ?? null,
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
      displayName,
      email: normalizedEmail,
      joiningCompanyName: normalizedJoiningCompanyName,
      designation: jobTitle?.title ?? null,
      office: office?.name ?? null,
      employmentType: normalizedEmploymentType,
      workMode: parsedInput.workMode ?? null,
      standardWorkingDays: parsedInput.standardWorkingDays ?? null,
      plannedConfirmationDate: toNullableDate(parsedInput.plannedConfirmationDate),
      actualConfirmationDate: toNullableDate(parsedInput.actualConfirmationDate),
      oneYearCompletionDate: toNullableDate(parsedInput.oneYearCompletionDate),
      oneYearSalaryRevisionDate: toNullableDate(parsedInput.oneYearSalaryRevisionDate),
      lineManagerName: manager?.displayName ?? normalizedLineManagerName,
      managerEmployeeId: manager?.id ?? null,
      timezone: normalizedTimezone,
      personalDetails: {
        create: {
          tenantId: parsedInput.tenantId,
          dateOfBirth: toNullableDate(parsedInput.dateOfBirth),
          gender: parsedInput.gender ?? null,
          phone: normalizedPhone,
          currentAddressStreetName: normalizedCurrentAddressStreetName,
          currentAddressLandmark: normalizedCurrentAddressLandmark,
          currentAddressCity: normalizedCurrentAddressCity,
          currentAddressDistrict: normalizedCurrentAddressDistrict,
          currentAddressState: normalizedCurrentAddressState,
          currentAddressPostalCode: normalizedCurrentAddressPostalCode,
          currentAddressCountry: normalizedCurrentAddressCountry,
          commuteAddressStreetName: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressStreetName
            : normalizedCommuteAddressStreetName,
          commuteAddressLandmark: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressLandmark
            : normalizedCommuteAddressLandmark,
          commuteAddressCity: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressCity
            : normalizedCommuteAddressCity,
          commuteAddressDistrict: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressDistrict
            : normalizedCommuteAddressDistrict,
          commuteAddressState: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressState
            : normalizedCommuteAddressState,
          commuteAddressPostalCode: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressPostalCode
            : normalizedCommuteAddressPostalCode,
          commuteAddressCountry: commuteAddressSameAsCurrent
            ? normalizedCurrentAddressCountry
            : normalizedCommuteAddressCountry,
          commuteAddressSameAsCurrent,
          professionalReferences: normalizedProfessionalReferences,
          parentGuardianName: normalizedParentGuardianName,
          parentGuardianPhone: normalizedParentGuardianPhone,
          parentGuardianDateOfBirth: normalizedParentGuardianDateOfBirth,
          secondParentGuardianName: normalizedSecondParentGuardianName,
          secondParentGuardianPhone: normalizedSecondParentGuardianPhone,
          secondParentGuardianDateOfBirth: normalizedSecondParentGuardianDateOfBirth,
          maritalStatus: normalizedMaritalStatus,
          spouseName: normalizedSpouseName,
          spouseContactNumber: normalizedSpouseContactNumber,
          spouseDateOfBirth: normalizedSpouseDateOfBirth,
          marriageAnniversaryDate: normalizedMarriageAnniversaryDate,
          bloodGroup: normalizedBloodGroup
        }
      },
      healthDetails: {
        create: {
          tenantId: parsedInput.tenantId,
          medicalContactPersonName: normalizedMedicalContactPersonName,
          emergencyMedicalContactNumber: normalizedEmergencyMedicalContactNumber,
          medicalConditions: normalizedMedicalConditions,
          allergies: normalizedAllergies,
          currentMedicationsOrSupplements: normalizedCurrentMedicationsOrSupplements,
          pastSurgeriesOrProcedures: normalizedPastSurgeriesOrProcedures,
          mentalHealthHistory: normalizedMentalHealthHistory,
          immunizationStatus: normalizedImmunizationStatus,
          tobaccoUse: normalizedTobaccoUse,
          tobaccoFrequencyType: normalizedTobaccoFrequencyType,
          alcoholUse: normalizedAlcoholUse,
          alcoholFrequencyQuantity: normalizedAlcoholFrequencyQuantity,
          exerciseFrequency: normalizedExerciseFrequency,
          exerciseRoutineDetails: normalizedExerciseRoutineDetails,
          wakeUpTime: normalizedWakeUpTime,
          sleepTime: normalizedSleepTime,
          medicalNotes: normalizedMedicalNotes
        }
      },
      joinDate: toNullableDate(parsedInput.joinDate),
      employeeStatus: parsedInput.employeeStatus,
      employmentStatus: isExitEmployeeStatus(parsedInput.employeeStatus)
        ? parsedInput.employeeStatus
        : parsedInput.employmentStatus
    } as unknown as Prisma.EmployeeUncheckedCreateInput,
    select: employeeDetailSelect
  });

  await Promise.all([
    normalizedPanNumber ||
    normalizedAadhaarNumber ||
    normalizedUanNumber ||
    normalizedEsicNumber ||
    normalizedEpsAccountNumber
      ? prisma.employeeStatutoryDetails.upsert({
          where: {
            employeeId: provisionalEmployee.id
          },
          update: {
            panNumber: normalizedPanNumber,
            aadhaarNumber: normalizedAadhaarNumber,
            uanNumber: normalizedUanNumber,
            esicNumber: normalizedEsicNumber,
            epsAccountNumber: normalizedEpsAccountNumber
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: provisionalEmployee.id,
            panNumber: normalizedPanNumber,
            aadhaarNumber: normalizedAadhaarNumber,
            uanNumber: normalizedUanNumber,
            esicNumber: normalizedEsicNumber,
            epsAccountNumber: normalizedEpsAccountNumber
          }
        })
      : Promise.resolve(),
    saveEmployeeBankDetails({
      employeeId: provisionalEmployee.id,
      tenantId: parsedInput.tenantId,
      ctx,
      values: {
      bankName: normalizedBankName,
      bankIfscCode: normalizedBankIfscCode,
      bankAccountNumber: normalizedBankAccountNumber,
      accountHolderName: normalizedAccountHolderName,
      bankBranch: normalizedBankBranch,
        cancelledChequeFileName: null,
        cancelledChequeFileUrl: null,
        cancelledChequeStoragePath: null,
        cancelledChequeMimeType: null,
        cancelledChequeFileSizeBytes: null
      }
    }),
    parsedInput.resignationDate ||
    parsedInput.lastWorkingDay ||
    parsedInput.fullAndFinalSettlementDate ||
    normalizedExperienceLetterSerialNumber ||
    normalizedRelievingLetterSerialNumber
      ? prisma.employeeExitDetails.upsert({
          where: {
            employeeId: provisionalEmployee.id
          },
          update: {
            resignationDate: toNullableDate(parsedInput.resignationDate),
            lastWorkingDay: toNullableDate(parsedInput.lastWorkingDay),
            fullAndFinalSettlementDate: toNullableDate(
              parsedInput.fullAndFinalSettlementDate
            ),
            experienceLetterSerialNumber: normalizedExperienceLetterSerialNumber,
            relievingLetterSerialNumber: normalizedRelievingLetterSerialNumber
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: provisionalEmployee.id,
            resignationDate: toNullableDate(parsedInput.resignationDate),
            lastWorkingDay: toNullableDate(parsedInput.lastWorkingDay),
            fullAndFinalSettlementDate: toNullableDate(
              parsedInput.fullAndFinalSettlementDate
            ),
            experienceLetterSerialNumber: normalizedExperienceLetterSerialNumber,
            relievingLetterSerialNumber: normalizedRelievingLetterSerialNumber
          }
        })
      : Promise.resolve()
  ]);

  const loginEmail = normalizeEmail(parsedInput.loginEmail ?? parsedInput.email);
  const shouldProvisionLogin =
    parsedInput.loginAccessEnabled && Boolean(loginEmail);

  const employee = shouldProvisionLogin
    ? await (async () => {
        const membership = await provisionTenantAccess(
          {
            tenantId: parsedInput.tenantId,
            email: loginEmail,
            displayName,
            role: parsedInput.loginRole ?? 'employee',
            employeeId: provisionalEmployee.id,
            allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
            password: parsedInput.loginPassword
          },
          ctx
        );

        if (!membership) {
          return provisionalEmployee;
        }

        return prisma.employee.update({
          where: {
            id: provisionalEmployee.id
          },
          data: {
            membershipId: membership.id
          },
          select: employeeDetailSelect
        });
      })()
    : provisionalEmployee;

  logAuditEvent('Employee created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: employee.id
  });

  return formatEmployeeDetail(await getEmployeeRecord(employee.id, parsedInput.tenantId), ctx);
};

export const updateEmployee = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );
  if (!existingEmployee.personalDetails || !existingEmployee.healthDetails) {
    throw new ValidationError('Employee personal and health details must be migrated before update');
  }
  const existingPersonal = existingEmployee.personalDetails;
  const existingHealth = existingEmployee.healthDetails;

  const nextFirstName =
    parsedInput.firstName === undefined
      ? existingEmployee.firstName
      : normalizePersonName(parsedInput.firstName);
  const nextLastName =
    parsedInput.lastName === undefined
      ? existingEmployee.lastName
      : normalizePersonName(parsedInput.lastName);
  const nextEmail = parsedInput.email
    ? normalizeEmail(parsedInput.email)
    : existingEmployee.email;
  const nextDateOfBirth =
    parsedInput.dateOfBirth === undefined
      ? existingPersonal.dateOfBirth
      : toNullableDate(parsedInput.dateOfBirth);
  const nextGender =
    parsedInput.gender === undefined ? existingPersonal.gender : parsedInput.gender;
  const nextNamePrefix =
    parsedInput.namePrefix === undefined ? existingEmployee.namePrefix : parsedInput.namePrefix;
  const nextEmployeeCode =
    parsedInput.employeeCode === undefined
      ? existingEmployee.employeeCode
      : normalizeEmployeeCode(parsedInput.employeeCode);
  const nextJoiningCompanyName =
    parsedInput.joiningCompanyName === undefined
      ? existingEmployee.joiningCompanyName
      : normalizeValue(parsedInput.joiningCompanyName);
  const resolvedNextJobTitle =
    parsedInput.designation === undefined
      ? null
      : await resolveJobTitle(parsedInput.designation, parsedInput.tenantId);
  const nextJobTitleId =
    parsedInput.designation === undefined
      ? existingEmployee.jobTitleId
      : resolvedNextJobTitle?.id ?? null;
  const nextDesignation =
    parsedInput.designation === undefined
      ? existingEmployee.designation
      : resolvedNextJobTitle?.title ?? null;
  const nextEmploymentType =
    parsedInput.employmentType === undefined
      ? existingEmployee.employmentType
      : parsedInput.employmentType;
  const resolvedNextOffice =
    parsedInput.office === undefined
      ? null
      : await resolveOffice(parsedInput.office, parsedInput.tenantId);
  const nextOffice =
    parsedInput.office === undefined
      ? existingEmployee.office
      : resolvedNextOffice?.name ?? null;
  const nextOfficeId =
    parsedInput.office === undefined
      ? existingEmployee.officeId
      : resolvedNextOffice?.id ?? null;
  const nextLineManagerName =
    parsedInput.lineManagerName === undefined
      ? existingEmployee.lineManagerName
      : normalizePersonName(parsedInput.lineManagerName);
  const manager =
    parsedInput.managerEmployeeId === undefined
      ? existingEmployee.manager
      : await resolveManager(
          parsedInput.managerEmployeeId,
          parsedInput.tenantId,
          existingEmployee.id
        );
  const nextPhone =
    parsedInput.phone === undefined
      ? existingPersonal.phone
      : normalizePhoneValue(parsedInput.phone);
  const nextWorkMode =
    parsedInput.workMode === undefined ? existingEmployee.workMode : parsedInput.workMode;
  const nextStandardWorkingDays =
    parsedInput.standardWorkingDays === undefined
      ? existingEmployee.standardWorkingDays
      : parsedInput.standardWorkingDays;
  const nextPlannedConfirmationDate =
    parsedInput.plannedConfirmationDate === undefined
      ? existingEmployee.plannedConfirmationDate
      : toNullableDate(parsedInput.plannedConfirmationDate);
  const nextActualConfirmationDate =
    parsedInput.actualConfirmationDate === undefined
      ? existingEmployee.actualConfirmationDate
      : toNullableDate(parsedInput.actualConfirmationDate);
  const nextOneYearCompletionDate =
    parsedInput.oneYearCompletionDate === undefined
      ? existingEmployee.oneYearCompletionDate
      : toNullableDate(parsedInput.oneYearCompletionDate);
  const nextOneYearSalaryRevisionDate =
    parsedInput.oneYearSalaryRevisionDate === undefined
      ? existingEmployee.oneYearSalaryRevisionDate
      : toNullableDate(parsedInput.oneYearSalaryRevisionDate);
  const nextTimezone =
    parsedInput.timezone === undefined
      ? existingEmployee.timezone
      : normalizeValue(parsedInput.timezone);
  const nextCurrentAddressStreetName =
    parsedInput.currentAddressStreetName === undefined
      ? existingPersonal.currentAddressStreetName
      : normalizeValue(parsedInput.currentAddressStreetName);
  const nextCurrentAddressLandmark =
    parsedInput.currentAddressLandmark === undefined
      ? existingPersonal.currentAddressLandmark
      : normalizeValue(parsedInput.currentAddressLandmark);
  const nextCurrentAddressCity =
    parsedInput.currentAddressCity === undefined
      ? existingPersonal.currentAddressCity
      : normalizeValue(parsedInput.currentAddressCity);
  const nextCurrentAddressDistrict =
    parsedInput.currentAddressDistrict === undefined
      ? existingPersonal.currentAddressDistrict
      : normalizeValue(parsedInput.currentAddressDistrict);
  const nextCurrentAddressState =
    parsedInput.currentAddressState === undefined
      ? existingPersonal.currentAddressState
      : normalizeValue(parsedInput.currentAddressState);
  const nextCurrentAddressPostalCode =
    parsedInput.currentAddressPostalCode === undefined
      ? existingPersonal.currentAddressPostalCode
      : normalizeValue(parsedInput.currentAddressPostalCode);
  const nextCurrentAddressCountry =
    parsedInput.currentAddressCountry === undefined
      ? existingPersonal.currentAddressCountry
      : normalizeValue(parsedInput.currentAddressCountry);
  const nextCommuteAddressSameAsCurrent =
    parsedInput.commuteAddressSameAsCurrent === undefined
      ? existingPersonal.commuteAddressSameAsCurrent
      : parsedInput.commuteAddressSameAsCurrent;
  const nextCommuteAddressStreetName =
    parsedInput.commuteAddressStreetName === undefined
      ? existingPersonal.commuteAddressStreetName
      : normalizeValue(parsedInput.commuteAddressStreetName);
  const nextCommuteAddressLandmark =
    parsedInput.commuteAddressLandmark === undefined
      ? existingPersonal.commuteAddressLandmark
      : normalizeValue(parsedInput.commuteAddressLandmark);
  const nextCommuteAddressCity =
    parsedInput.commuteAddressCity === undefined
      ? existingPersonal.commuteAddressCity
      : normalizeValue(parsedInput.commuteAddressCity);
  const nextCommuteAddressDistrict =
    parsedInput.commuteAddressDistrict === undefined
      ? existingPersonal.commuteAddressDistrict
      : normalizeValue(parsedInput.commuteAddressDistrict);
  const nextCommuteAddressState =
    parsedInput.commuteAddressState === undefined
      ? existingPersonal.commuteAddressState
      : normalizeValue(parsedInput.commuteAddressState);
  const nextCommuteAddressPostalCode =
    parsedInput.commuteAddressPostalCode === undefined
      ? existingPersonal.commuteAddressPostalCode
      : normalizeValue(parsedInput.commuteAddressPostalCode);
  const nextCommuteAddressCountry =
    parsedInput.commuteAddressCountry === undefined
      ? existingPersonal.commuteAddressCountry
      : normalizeValue(parsedInput.commuteAddressCountry);
  const nextParentGuardianName =
    parsedInput.parentGuardianName === undefined
      ? existingPersonal.parentGuardianName ?? null
      : normalizeValue(parsedInput.parentGuardianName);
  const nextProfessionalReferences =
    parsedInput.professionalReferences === undefined
      ? existingPersonal.professionalReferences
      : normalizeProfessionalReferences(parsedInput.professionalReferences);
  const nextParentGuardianPhone =
    parsedInput.parentGuardianPhone === undefined
      ? existingPersonal.parentGuardianPhone ?? null
      : normalizePhoneValue(parsedInput.parentGuardianPhone);
  const nextParentGuardianDateOfBirth =
    parsedInput.parentGuardianDateOfBirth === undefined
      ? existingPersonal.parentGuardianDateOfBirth ?? null
      : toNullableDate(parsedInput.parentGuardianDateOfBirth);
  const nextSecondParentGuardianName =
    parsedInput.secondParentGuardianName === undefined
      ? existingPersonal.secondParentGuardianName ?? null
      : normalizeValue(parsedInput.secondParentGuardianName);
  const nextSecondParentGuardianPhone =
    parsedInput.secondParentGuardianPhone === undefined
      ? existingPersonal.secondParentGuardianPhone ?? null
      : normalizePhoneValue(parsedInput.secondParentGuardianPhone);
  const nextSecondParentGuardianDateOfBirth =
    parsedInput.secondParentGuardianDateOfBirth === undefined
      ? existingPersonal.secondParentGuardianDateOfBirth ?? null
      : toNullableDate(parsedInput.secondParentGuardianDateOfBirth);
  const nextMaritalStatus =
    parsedInput.maritalStatus === undefined
      ? existingPersonal.maritalStatus ?? null
      : normalizeValue(parsedInput.maritalStatus);
  const nextSpouseName =
    parsedInput.spouseName === undefined
      ? existingPersonal.spouseName ?? null
      : normalizeValue(parsedInput.spouseName);
  const nextSpouseContactNumber =
    parsedInput.spouseContactNumber === undefined
      ? existingPersonal.spouseContactNumber ?? null
      : normalizePhoneValue(parsedInput.spouseContactNumber);
  const nextSpouseDateOfBirth =
    parsedInput.spouseDateOfBirth === undefined
      ? existingPersonal.spouseDateOfBirth ?? null
      : toNullableDate(parsedInput.spouseDateOfBirth);
  const nextMarriageAnniversaryDate =
    parsedInput.marriageAnniversaryDate === undefined
      ? existingPersonal.marriageAnniversaryDate ?? null
      : toNullableDate(parsedInput.marriageAnniversaryDate);
  const nextBloodGroup =
    parsedInput.bloodGroup === undefined
      ? existingPersonal.bloodGroup ?? null
      : normalizeValue(parsedInput.bloodGroup);
  const nextMedicalContactPersonName =
    parsedInput.medicalContactPersonName === undefined
      ? existingHealth.medicalContactPersonName ?? null
      : normalizeValue(parsedInput.medicalContactPersonName);
  const nextEmergencyMedicalContactNumber =
    parsedInput.emergencyMedicalContactNumber === undefined
      ? existingHealth.emergencyMedicalContactNumber ?? null
      : normalizePhoneValue(parsedInput.emergencyMedicalContactNumber);
  const nextMedicalConditions =
    parsedInput.medicalConditions === undefined
      ? existingHealth.medicalConditions ?? null
      : normalizeValue(parsedInput.medicalConditions);
  const nextAllergies =
    parsedInput.allergies === undefined
      ? existingHealth.allergies ?? null
      : normalizeValue(parsedInput.allergies);
  const nextCurrentMedicationsOrSupplements =
    parsedInput.currentMedicationsOrSupplements === undefined
      ? existingHealth.currentMedicationsOrSupplements ?? null
      : normalizeValue(parsedInput.currentMedicationsOrSupplements);
  const nextPastSurgeriesOrProcedures =
    parsedInput.pastSurgeriesOrProcedures === undefined
      ? existingHealth.pastSurgeriesOrProcedures ?? null
      : normalizeValue(parsedInput.pastSurgeriesOrProcedures);
  const nextMentalHealthHistory =
    parsedInput.mentalHealthHistory === undefined
      ? existingHealth.mentalHealthHistory ?? null
      : normalizeValue(parsedInput.mentalHealthHistory);
  const nextImmunizationStatus =
    parsedInput.immunizationStatus === undefined
      ? existingHealth.immunizationStatus ?? null
      : normalizeValue(parsedInput.immunizationStatus);
  const nextTobaccoUse =
    parsedInput.tobaccoUse === undefined
      ? existingHealth.tobaccoUse ?? null
      : normalizeValue(parsedInput.tobaccoUse);
  const nextTobaccoFrequencyType =
    parsedInput.tobaccoFrequencyType === undefined
      ? existingHealth.tobaccoFrequencyType ?? null
      : normalizeValue(parsedInput.tobaccoFrequencyType);
  const nextAlcoholUse =
    parsedInput.alcoholUse === undefined
      ? existingHealth.alcoholUse ?? null
      : normalizeValue(parsedInput.alcoholUse);
  const nextAlcoholFrequencyQuantity =
    parsedInput.alcoholFrequencyQuantity === undefined
      ? existingHealth.alcoholFrequencyQuantity ?? null
      : normalizeValue(parsedInput.alcoholFrequencyQuantity);
  const nextExerciseFrequency =
    parsedInput.exerciseFrequency === undefined
      ? existingHealth.exerciseFrequency ?? null
      : normalizeValue(parsedInput.exerciseFrequency);
  const nextExerciseRoutineDetails =
    parsedInput.exerciseRoutineDetails === undefined
      ? existingHealth.exerciseRoutineDetails ?? null
      : normalizeValue(parsedInput.exerciseRoutineDetails);
  const nextWakeUpTime =
    parsedInput.wakeUpTime === undefined
      ? existingHealth.wakeUpTime ?? null
      : normalizeValue(parsedInput.wakeUpTime);
  const nextSleepTime =
    parsedInput.sleepTime === undefined
      ? existingHealth.sleepTime ?? null
      : normalizeValue(parsedInput.sleepTime);
  const nextMedicalNotes =
    parsedInput.medicalNotes === undefined
      ? existingHealth.medicalNotes ?? null
      : normalizeValue(parsedInput.medicalNotes);
  const nextJoinDate =
    parsedInput.joinDate === undefined
      ? existingEmployee.joinDate
      : toNullableDate(parsedInput.joinDate);
  const nextPanNumber =
    parsedInput.panNumber === undefined
      ? normalizePanNumber(existingEmployee.statutoryDetails?.panNumber ?? null)
      : normalizePanNumber(parsedInput.panNumber);
  const nextAadhaarNumber =
    parsedInput.aadhaarNumber === undefined
      ? normalizeAadhaarNumber(existingEmployee.statutoryDetails?.aadhaarNumber ?? null)
      : normalizeAadhaarNumber(parsedInput.aadhaarNumber);
  const nextUanNumber =
    parsedInput.uanNumber === undefined
      ? existingEmployee.statutoryDetails?.uanNumber ?? null
      : normalizeValue(parsedInput.uanNumber);
  const nextEsicNumber =
    parsedInput.esicNumber === undefined
      ? existingEmployee.statutoryDetails?.esicNumber ?? null
      : normalizeValue(parsedInput.esicNumber);
  const nextEpsAccountNumber =
    parsedInput.epsAccountNumber === undefined
      ? existingEmployee.statutoryDetails?.epsAccountNumber ?? null
      : normalizeValue(parsedInput.epsAccountNumber);
  const nextBankName =
    parsedInput.bankName === undefined
      ? existingEmployee.bankDetails?.bankName ?? null
      : normalizeValue(parsedInput.bankName);
  const nextBankIfscCode =
    parsedInput.bankIfscCode === undefined
      ? existingEmployee.bankDetails?.bankIfscCode ?? null
      : normalizeValue(parsedInput.bankIfscCode);
  const nextBankAccountNumber =
    parsedInput.bankAccountNumber === undefined
      ? existingEmployee.bankDetails?.bankAccountNumber ?? null
      : normalizeValue(parsedInput.bankAccountNumber);
  const nextAccountHolderName =
    parsedInput.accountHolderName === undefined
      ? (existingEmployee.bankDetails as { accountHolderName?: string | null } | null)
          ?.accountHolderName ?? null
      : normalizeValue(parsedInput.accountHolderName);
  const nextBankBranch =
    parsedInput.bankBranch === undefined
      ? existingEmployee.bankDetails?.bankBranch ?? null
      : normalizeValue(parsedInput.bankBranch);
  const nextResignationDate =
    parsedInput.resignationDate === undefined
      ? existingEmployee.exitDetails?.resignationDate ?? null
      : toNullableDate(parsedInput.resignationDate);
  const nextLastWorkingDay =
    parsedInput.lastWorkingDay === undefined
      ? existingEmployee.exitDetails?.lastWorkingDay ?? null
      : toNullableDate(parsedInput.lastWorkingDay);
  const nextFullAndFinalSettlementDate =
    parsedInput.fullAndFinalSettlementDate === undefined
      ? existingEmployee.exitDetails?.fullAndFinalSettlementDate ?? null
      : toNullableDate(parsedInput.fullAndFinalSettlementDate);
  const nextExperienceLetterSerialNumber =
    parsedInput.experienceLetterSerialNumber === undefined
      ? existingEmployee.exitDetails?.experienceLetterSerialNumber ?? null
      : normalizeValue(parsedInput.experienceLetterSerialNumber);
  const nextRelievingLetterSerialNumber =
    parsedInput.relievingLetterSerialNumber === undefined
      ? existingEmployee.exitDetails?.relievingLetterSerialNumber ?? null
      : normalizeValue(parsedInput.relievingLetterSerialNumber);

  validatePanNumber(nextPanNumber);
  validateAadhaarNumber(nextAadhaarNumber);

  const loginAccessEnabled =
    parsedInput.loginAccessEnabled ?? hasAnyAllowedLoginMethod(existingEmployee);
  const allowedLoginMethods = resolveAllowedLoginMethods({
    loginAccessEnabled,
    allowPasswordLogin:
      parsedInput.allowPasswordLogin ?? existingEmployee.allowPasswordLogin,
    allowGoogleLogin:
      parsedInput.allowGoogleLogin ?? existingEmployee.allowGoogleLogin,
    allowMicrosoftLogin:
      parsedInput.allowMicrosoftLogin ?? existingEmployee.allowMicrosoftLogin
  });
  const displayName = buildDisplayName({
    firstName: nextFirstName,
    lastName: nextLastName
  });

  const department =
    parsedInput.departmentId === undefined
      ? existingEmployee.department
      : await resolveDepartment(parsedInput.departmentId, parsedInput.tenantId);

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: nextEmail,
    employeeCode: nextEmployeeCode,
    employeeId: existingEmployee.id
  });

  let nextMembershipId = existingEmployee.membershipId;
  const loginEmail = normalizeEmail(parsedInput.loginEmail ?? nextEmail);
  const nextAccessRole =
    loginAccessEnabled
      ? (() => {
          const resolvedRole =
            parsedInput.loginRole ??
            existingEmployee.accessRole ??
            existingEmployee.membership?.role;

          return resolvedRole === 'tenant_admin' ? 'tenant_admin' : 'employee';
        })()
      : null;

  if (
    allowedLoginMethods.allowPasswordLogin &&
    !existingEmployee.allowPasswordLogin &&
    !parsedInput.loginPassword
  ) {
    throw new ValidationError(
      'Temporary password is required when password login is enabled'
    );
  }

  if (loginAccessEnabled) {
    const membership = await provisionTenantAccess(
      {
        tenantId: parsedInput.tenantId,
        email: loginEmail,
        displayName,
        role: nextAccessRole ?? 'employee',
        employeeId: existingEmployee.id,
        allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
        password: parsedInput.loginPassword
      },
      ctx
    );

    nextMembershipId = membership?.id ?? existingEmployee.membershipId;
  } else if (existingEmployee.membershipId) {
    await disableMembership(existingEmployee.membershipId, parsedInput.tenantId, ctx);
    nextMembershipId = null;
  }

  const hasPersonalDetailsUpdate = [
    parsedInput.dateOfBirth,
    parsedInput.gender,
    parsedInput.phone,
    parsedInput.currentAddressStreetName,
    parsedInput.currentAddressLandmark,
    parsedInput.currentAddressCity,
    parsedInput.currentAddressDistrict,
    parsedInput.currentAddressState,
    parsedInput.currentAddressPostalCode,
    parsedInput.currentAddressCountry,
    parsedInput.commuteAddressStreetName,
    parsedInput.commuteAddressLandmark,
    parsedInput.commuteAddressCity,
    parsedInput.commuteAddressDistrict,
    parsedInput.commuteAddressState,
    parsedInput.commuteAddressPostalCode,
    parsedInput.commuteAddressCountry,
    parsedInput.commuteAddressSameAsCurrent,
    parsedInput.professionalReferences,
    parsedInput.parentGuardianName,
    parsedInput.parentGuardianPhone,
    parsedInput.parentGuardianDateOfBirth,
    parsedInput.secondParentGuardianName,
    parsedInput.secondParentGuardianPhone,
    parsedInput.secondParentGuardianDateOfBirth,
    parsedInput.maritalStatus,
    parsedInput.spouseName,
    parsedInput.spouseContactNumber,
    parsedInput.spouseDateOfBirth,
    parsedInput.marriageAnniversaryDate,
    parsedInput.bloodGroup
  ].some((value) => value !== undefined);
  const hasHealthDetailsUpdate = [
    parsedInput.medicalContactPersonName,
    parsedInput.emergencyMedicalContactNumber,
    parsedInput.medicalConditions,
    parsedInput.allergies,
    parsedInput.currentMedicationsOrSupplements,
    parsedInput.pastSurgeriesOrProcedures,
    parsedInput.mentalHealthHistory,
    parsedInput.immunizationStatus,
    parsedInput.tobaccoUse,
    parsedInput.tobaccoFrequencyType,
    parsedInput.alcoholUse,
    parsedInput.alcoholFrequencyQuantity,
    parsedInput.exerciseFrequency,
    parsedInput.exerciseRoutineDetails,
    parsedInput.wakeUpTime,
    parsedInput.sleepTime,
    parsedInput.medicalNotes
  ].some((value) => value !== undefined);

  await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      membershipId: nextMembershipId,
      departmentId: department?.id ?? null,
      officeId: nextOfficeId,
      jobTitleId: nextJobTitleId,
      accessRole: nextAccessRole,
      allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
      allowGoogleLogin: allowedLoginMethods.allowGoogleLogin,
      allowMicrosoftLogin: allowedLoginMethods.allowMicrosoftLogin,
      employeeCode: nextEmployeeCode,
      namePrefix: nextNamePrefix,
      firstName: nextFirstName,
      lastName: nextLastName,
      displayName,
      email: nextEmail,
      joiningCompanyName: nextJoiningCompanyName,
      designation: nextDesignation,
      office: nextOffice,
      employmentType: nextEmploymentType,
      workMode: nextWorkMode,
      standardWorkingDays: nextStandardWorkingDays,
      plannedConfirmationDate: nextPlannedConfirmationDate,
      actualConfirmationDate: nextActualConfirmationDate,
      oneYearCompletionDate: nextOneYearCompletionDate,
      oneYearSalaryRevisionDate: nextOneYearSalaryRevisionDate,
      lineManagerName: manager?.displayName ?? nextLineManagerName,
      managerEmployeeId: manager?.id ?? null,
      timezone: nextTimezone,
      joinDate: nextJoinDate,
      employeeStatus:
        parsedInput.employeeStatus ?? existingEmployee.employeeStatus,
      employmentStatus: isExitEmployeeStatus(parsedInput.employeeStatus)
        ? parsedInput.employeeStatus
        : parsedInput.employmentStatus ?? existingEmployee.employmentStatus
    } as unknown as Prisma.EmployeeUncheckedUpdateInput,
    select: employeeDetailSelect
  });

  await Promise.all([
    hasPersonalDetailsUpdate
      ? prisma.employeePersonalDetails.upsert({
          where: { employeeId: existingEmployee.id },
          update: {
            dateOfBirth: nextDateOfBirth,
            gender: nextGender,
            phone: nextPhone,
            currentAddressStreetName: nextCurrentAddressStreetName,
            currentAddressLandmark: nextCurrentAddressLandmark,
            currentAddressCity: nextCurrentAddressCity,
            currentAddressDistrict: nextCurrentAddressDistrict,
            currentAddressState: nextCurrentAddressState,
            currentAddressPostalCode: nextCurrentAddressPostalCode,
            currentAddressCountry: nextCurrentAddressCountry,
            commuteAddressStreetName: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressStreetName
              : nextCommuteAddressStreetName,
            commuteAddressLandmark: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressLandmark
              : nextCommuteAddressLandmark,
            commuteAddressCity: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressCity
              : nextCommuteAddressCity,
            commuteAddressDistrict: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressDistrict
              : nextCommuteAddressDistrict,
            commuteAddressState: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressState
              : nextCommuteAddressState,
            commuteAddressPostalCode: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressPostalCode
              : nextCommuteAddressPostalCode,
            commuteAddressCountry: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressCountry
              : nextCommuteAddressCountry,
            commuteAddressSameAsCurrent: nextCommuteAddressSameAsCurrent,
            professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull,
            parentGuardianName: nextParentGuardianName,
            parentGuardianPhone: nextParentGuardianPhone,
            parentGuardianDateOfBirth: nextParentGuardianDateOfBirth,
            secondParentGuardianName: nextSecondParentGuardianName,
            secondParentGuardianPhone: nextSecondParentGuardianPhone,
            secondParentGuardianDateOfBirth: nextSecondParentGuardianDateOfBirth,
            maritalStatus: nextMaritalStatus,
            spouseName: nextSpouseName,
            spouseContactNumber: nextSpouseContactNumber,
            spouseDateOfBirth: nextSpouseDateOfBirth,
            marriageAnniversaryDate: nextMarriageAnniversaryDate,
            bloodGroup: nextBloodGroup
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: existingEmployee.id,
            dateOfBirth: nextDateOfBirth,
            gender: nextGender,
            phone: nextPhone,
            currentAddressStreetName: nextCurrentAddressStreetName,
            currentAddressLandmark: nextCurrentAddressLandmark,
            currentAddressCity: nextCurrentAddressCity,
            currentAddressDistrict: nextCurrentAddressDistrict,
            currentAddressState: nextCurrentAddressState,
            currentAddressPostalCode: nextCurrentAddressPostalCode,
            currentAddressCountry: nextCurrentAddressCountry,
            commuteAddressStreetName: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressStreetName
              : nextCommuteAddressStreetName,
            commuteAddressLandmark: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressLandmark
              : nextCommuteAddressLandmark,
            commuteAddressCity: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressCity
              : nextCommuteAddressCity,
            commuteAddressDistrict: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressDistrict
              : nextCommuteAddressDistrict,
            commuteAddressState: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressState
              : nextCommuteAddressState,
            commuteAddressPostalCode: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressPostalCode
              : nextCommuteAddressPostalCode,
            commuteAddressCountry: nextCommuteAddressSameAsCurrent
              ? nextCurrentAddressCountry
              : nextCommuteAddressCountry,
            commuteAddressSameAsCurrent: nextCommuteAddressSameAsCurrent,
            professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull,
            parentGuardianName: nextParentGuardianName,
            parentGuardianPhone: nextParentGuardianPhone,
            parentGuardianDateOfBirth: nextParentGuardianDateOfBirth,
            secondParentGuardianName: nextSecondParentGuardianName,
            secondParentGuardianPhone: nextSecondParentGuardianPhone,
            secondParentGuardianDateOfBirth: nextSecondParentGuardianDateOfBirth,
            maritalStatus: nextMaritalStatus,
            spouseName: nextSpouseName,
            spouseContactNumber: nextSpouseContactNumber,
            spouseDateOfBirth: nextSpouseDateOfBirth,
            marriageAnniversaryDate: nextMarriageAnniversaryDate,
            bloodGroup: nextBloodGroup
          }
        })
      : Promise.resolve(),
    hasHealthDetailsUpdate
      ? prisma.employeeHealthDetails.upsert({
          where: { employeeId: existingEmployee.id },
          update: {
            medicalContactPersonName: nextMedicalContactPersonName,
            emergencyMedicalContactNumber: nextEmergencyMedicalContactNumber,
            medicalConditions: nextMedicalConditions,
            allergies: nextAllergies,
            currentMedicationsOrSupplements: nextCurrentMedicationsOrSupplements,
            pastSurgeriesOrProcedures: nextPastSurgeriesOrProcedures,
            mentalHealthHistory: nextMentalHealthHistory,
            immunizationStatus: nextImmunizationStatus,
            tobaccoUse: nextTobaccoUse,
            tobaccoFrequencyType: nextTobaccoFrequencyType,
            alcoholUse: nextAlcoholUse,
            alcoholFrequencyQuantity: nextAlcoholFrequencyQuantity,
            exerciseFrequency: nextExerciseFrequency,
            exerciseRoutineDetails: nextExerciseRoutineDetails,
            wakeUpTime: nextWakeUpTime,
            sleepTime: nextSleepTime,
            medicalNotes: nextMedicalNotes
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: existingEmployee.id,
            medicalContactPersonName: nextMedicalContactPersonName,
            emergencyMedicalContactNumber: nextEmergencyMedicalContactNumber,
            medicalConditions: nextMedicalConditions,
            allergies: nextAllergies,
            currentMedicationsOrSupplements: nextCurrentMedicationsOrSupplements,
            pastSurgeriesOrProcedures: nextPastSurgeriesOrProcedures,
            mentalHealthHistory: nextMentalHealthHistory,
            immunizationStatus: nextImmunizationStatus,
            tobaccoUse: nextTobaccoUse,
            tobaccoFrequencyType: nextTobaccoFrequencyType,
            alcoholUse: nextAlcoholUse,
            alcoholFrequencyQuantity: nextAlcoholFrequencyQuantity,
            exerciseFrequency: nextExerciseFrequency,
            exerciseRoutineDetails: nextExerciseRoutineDetails,
            wakeUpTime: nextWakeUpTime,
            sleepTime: nextSleepTime,
            medicalNotes: nextMedicalNotes
          }
        })
      : Promise.resolve(),
    nextPanNumber || nextAadhaarNumber || nextUanNumber || nextEsicNumber || nextEpsAccountNumber
      ? prisma.employeeStatutoryDetails.upsert({
          where: {
            employeeId: existingEmployee.id
          },
          update: {
            panNumber: nextPanNumber,
            aadhaarNumber: nextAadhaarNumber,
            uanNumber: nextUanNumber,
            esicNumber: nextEsicNumber,
            epsAccountNumber: nextEpsAccountNumber
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: existingEmployee.id,
            panNumber: nextPanNumber,
            aadhaarNumber: nextAadhaarNumber,
            uanNumber: nextUanNumber,
            esicNumber: nextEsicNumber,
            epsAccountNumber: nextEpsAccountNumber
          }
        })
      : existingEmployee.statutoryDetails
        ? prisma.employeeStatutoryDetails.delete({
            where: {
              employeeId: existingEmployee.id
            }
          })
        : Promise.resolve(),
    saveEmployeeBankDetails({
      employeeId: existingEmployee.id,
      tenantId: parsedInput.tenantId,
      ctx,
      values: {
        bankName: nextBankName,
        bankIfscCode: nextBankIfscCode,
        bankAccountNumber: nextBankAccountNumber,
        accountHolderName: nextAccountHolderName,
        bankBranch: nextBankBranch,
        cancelledChequeFileName: existingEmployee.bankDetails?.cancelledChequeFileName ?? null,
        cancelledChequeFileUrl: existingEmployee.bankDetails?.cancelledChequeFileUrl ?? null,
        cancelledChequeStoragePath:
          existingEmployee.bankDetails?.cancelledChequeStoragePath ?? null,
        cancelledChequeMimeType: existingEmployee.bankDetails?.cancelledChequeMimeType ?? null,
        cancelledChequeFileSizeBytes:
          existingEmployee.bankDetails?.cancelledChequeFileSizeBytes ?? null
      }
    }),
    nextResignationDate ||
    nextLastWorkingDay ||
    nextFullAndFinalSettlementDate ||
    nextExperienceLetterSerialNumber ||
    nextRelievingLetterSerialNumber
      ? prisma.employeeExitDetails.upsert({
          where: {
            employeeId: existingEmployee.id
          },
          update: {
            resignationDate: nextResignationDate,
            lastWorkingDay: nextLastWorkingDay,
            fullAndFinalSettlementDate: nextFullAndFinalSettlementDate,
            experienceLetterSerialNumber: nextExperienceLetterSerialNumber,
            relievingLetterSerialNumber: nextRelievingLetterSerialNumber
          },
          create: {
            tenantId: parsedInput.tenantId,
            employeeId: existingEmployee.id,
            resignationDate: nextResignationDate,
            lastWorkingDay: nextLastWorkingDay,
            fullAndFinalSettlementDate: nextFullAndFinalSettlementDate,
            experienceLetterSerialNumber: nextExperienceLetterSerialNumber,
            relievingLetterSerialNumber: nextRelievingLetterSerialNumber
          }
        })
      : existingEmployee.exitDetails
        ? prisma.employeeExitDetails.delete({
            where: {
              employeeId: existingEmployee.id
            }
          })
        : Promise.resolve()
  ]);

  const refreshedEmployee = await getEmployeeRecord(existingEmployee.id, parsedInput.tenantId);

  logAuditEvent('Employee updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: refreshedEmployee.id
  });

  return formatEmployeeDetail(refreshedEmployee, ctx);
};

const assertEmployeePersonalHealthMigrated = (employee: EmployeeRecord) => {
  if (!employee.personalDetails || !employee.healthDetails) {
    throw new ValidationError('Employee personal and health details must be migrated before update');
  }

  return {
    personal: employee.personalDetails,
    health: employee.healthDetails
  };
};

const finalizeEmployeeUpdate = async (
  employeeId: string,
  tenantId: string,
  ctx: EmployeeContext
) => {
  const refreshedEmployee = await getEmployeeRecord(employeeId, tenantId);

  logAuditEvent('Employee updated', {
    actorUserId: ctx.userId,
    tenantId,
    employeeId: refreshedEmployee.id
  });

  return formatEmployeeDetail(refreshedEmployee, ctx);
};

export const updateEmployeeGeneral = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );
  const existingPersonal = existingEmployee.personalDetails;

  const nextFirstName =
    parsedInput.firstName === undefined
      ? existingEmployee.firstName
      : normalizePersonName(parsedInput.firstName);
  const nextLastName =
    parsedInput.lastName === undefined
      ? existingEmployee.lastName
      : normalizePersonName(parsedInput.lastName);
  const nextEmail = parsedInput.email
    ? normalizeEmail(parsedInput.email)
    : existingEmployee.email;
  const nextNamePrefix =
    parsedInput.namePrefix === undefined ? existingEmployee.namePrefix : parsedInput.namePrefix;
  const nextDateOfBirth =
    parsedInput.dateOfBirth === undefined
      ? existingPersonal?.dateOfBirth
      : toNullableDate(parsedInput.dateOfBirth);
  const nextGender =
    parsedInput.gender === undefined ? existingPersonal?.gender : parsedInput.gender;
  const nextPhone =
    parsedInput.phone === undefined
      ? existingPersonal?.phone
      : normalizePhoneValue(parsedInput.phone);
  const nextPersonalEmail =
    parsedInput.personalEmail === undefined
      ? existingPersonal?.personalEmail ?? null
      : parsedInput.personalEmail?.trim().toLowerCase() || null;
  const nextCurrentAddressStreetName =
    parsedInput.currentAddressStreetName === undefined
      ? existingPersonal?.currentAddressStreetName
      : normalizeValue(parsedInput.currentAddressStreetName);
  const nextCurrentAddressLandmark =
    parsedInput.currentAddressLandmark === undefined
      ? existingPersonal?.currentAddressLandmark
      : normalizeValue(parsedInput.currentAddressLandmark);
  const nextCurrentAddressCity =
    parsedInput.currentAddressCity === undefined
      ? existingPersonal?.currentAddressCity
      : normalizeValue(parsedInput.currentAddressCity);
  const nextCurrentAddressDistrict =
    parsedInput.currentAddressDistrict === undefined
      ? existingPersonal?.currentAddressDistrict
      : normalizeValue(parsedInput.currentAddressDistrict);
  const nextCurrentAddressState =
    parsedInput.currentAddressState === undefined
      ? existingPersonal?.currentAddressState
      : normalizeValue(parsedInput.currentAddressState);
  const nextCurrentAddressPostalCode =
    parsedInput.currentAddressPostalCode === undefined
      ? existingPersonal?.currentAddressPostalCode
      : normalizeValue(parsedInput.currentAddressPostalCode);
  const nextCurrentAddressCountry =
    parsedInput.currentAddressCountry === undefined
      ? existingPersonal?.currentAddressCountry
      : normalizeValue(parsedInput.currentAddressCountry);
  const nextCommuteAddressSameAsCurrent =
    parsedInput.commuteAddressSameAsCurrent === undefined
      ? existingPersonal?.commuteAddressSameAsCurrent ?? false
      : parsedInput.commuteAddressSameAsCurrent;
  const nextCommuteAddressStreetName =
    parsedInput.commuteAddressStreetName === undefined
      ? existingPersonal?.commuteAddressStreetName
      : normalizeValue(parsedInput.commuteAddressStreetName);
  const nextCommuteAddressLandmark =
    parsedInput.commuteAddressLandmark === undefined
      ? existingPersonal?.commuteAddressLandmark
      : normalizeValue(parsedInput.commuteAddressLandmark);
  const nextCommuteAddressCity =
    parsedInput.commuteAddressCity === undefined
      ? existingPersonal?.commuteAddressCity
      : normalizeValue(parsedInput.commuteAddressCity);
  const nextCommuteAddressDistrict =
    parsedInput.commuteAddressDistrict === undefined
      ? existingPersonal?.commuteAddressDistrict
      : normalizeValue(parsedInput.commuteAddressDistrict);
  const nextCommuteAddressState =
    parsedInput.commuteAddressState === undefined
      ? existingPersonal?.commuteAddressState
      : normalizeValue(parsedInput.commuteAddressState);
  const nextCommuteAddressPostalCode =
    parsedInput.commuteAddressPostalCode === undefined
      ? existingPersonal?.commuteAddressPostalCode
      : normalizeValue(parsedInput.commuteAddressPostalCode);
  const nextCommuteAddressCountry =
    parsedInput.commuteAddressCountry === undefined
      ? existingPersonal?.commuteAddressCountry
      : normalizeValue(parsedInput.commuteAddressCountry);
  const nextProfessionalReferences =
    parsedInput.professionalReferences === undefined
      ? existingPersonal?.professionalReferences
      : normalizeProfessionalReferences(parsedInput.professionalReferences);

  const displayName = buildDisplayName({
    firstName: nextFirstName,
    lastName: nextLastName
  });

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: nextEmail,
    employeeCode: existingEmployee.employeeCode,
    employeeId: existingEmployee.id
  });

  await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      namePrefix: nextNamePrefix,
      firstName: nextFirstName,
      lastName: nextLastName,
      displayName,
      email: nextEmail
    }
  });

  await prisma.employeePersonalDetails.upsert({
    where: { employeeId: existingEmployee.id },
    update: {
      dateOfBirth: nextDateOfBirth,
      gender: nextGender,
      phone: nextPhone,
      personalEmail: nextPersonalEmail,
      currentAddressStreetName: nextCurrentAddressStreetName,
      currentAddressLandmark: nextCurrentAddressLandmark,
      currentAddressCity: nextCurrentAddressCity,
      currentAddressDistrict: nextCurrentAddressDistrict,
      currentAddressState: nextCurrentAddressState,
      currentAddressPostalCode: nextCurrentAddressPostalCode,
      currentAddressCountry: nextCurrentAddressCountry,
      commuteAddressStreetName: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressStreetName
        : nextCommuteAddressStreetName,
      commuteAddressLandmark: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressLandmark
        : nextCommuteAddressLandmark,
      commuteAddressCity: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressCity
        : nextCommuteAddressCity,
      commuteAddressDistrict: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressDistrict
        : nextCommuteAddressDistrict,
      commuteAddressState: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressState
        : nextCommuteAddressState,
      commuteAddressPostalCode: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressPostalCode
        : nextCommuteAddressPostalCode,
      commuteAddressCountry: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressCountry
        : nextCommuteAddressCountry,
      commuteAddressSameAsCurrent: nextCommuteAddressSameAsCurrent,
      professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull
    },
    create: {
      tenantId: parsedInput.tenantId,
      employeeId: existingEmployee.id,
      dateOfBirth: nextDateOfBirth,
      gender: nextGender,
      phone: nextPhone,
      personalEmail: nextPersonalEmail,
      currentAddressStreetName: nextCurrentAddressStreetName,
      currentAddressLandmark: nextCurrentAddressLandmark,
      currentAddressCity: nextCurrentAddressCity,
      currentAddressDistrict: nextCurrentAddressDistrict,
      currentAddressState: nextCurrentAddressState,
      currentAddressPostalCode: nextCurrentAddressPostalCode,
      currentAddressCountry: nextCurrentAddressCountry,
      commuteAddressStreetName: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressStreetName
        : nextCommuteAddressStreetName,
      commuteAddressLandmark: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressLandmark
        : nextCommuteAddressLandmark,
      commuteAddressCity: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressCity
        : nextCommuteAddressCity,
      commuteAddressDistrict: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressDistrict
        : nextCommuteAddressDistrict,
      commuteAddressState: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressState
        : nextCommuteAddressState,
      commuteAddressPostalCode: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressPostalCode
        : nextCommuteAddressPostalCode,
      commuteAddressCountry: nextCommuteAddressSameAsCurrent
        ? nextCurrentAddressCountry
        : nextCommuteAddressCountry,
      commuteAddressSameAsCurrent: nextCommuteAddressSameAsCurrent,
      professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull
    }
  });

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeePersonal = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );
  const existingPersonal = existingEmployee.personalDetails;

  const nextProfessionalReferences =
    parsedInput.professionalReferences === undefined
      ? existingPersonal?.professionalReferences
      : normalizeProfessionalReferences(parsedInput.professionalReferences);
  const nextParentGuardianName =
    parsedInput.parentGuardianName === undefined
      ? existingPersonal?.parentGuardianName ?? null
      : normalizeValue(parsedInput.parentGuardianName);
  const nextParentGuardianPhone =
    parsedInput.parentGuardianPhone === undefined
      ? existingPersonal?.parentGuardianPhone ?? null
      : normalizePhoneValue(parsedInput.parentGuardianPhone);
  const nextParentGuardianDateOfBirth =
    parsedInput.parentGuardianDateOfBirth === undefined
      ? existingPersonal?.parentGuardianDateOfBirth ?? null
      : toNullableDate(parsedInput.parentGuardianDateOfBirth);
  const nextSecondParentGuardianName =
    parsedInput.secondParentGuardianName === undefined
      ? existingPersonal?.secondParentGuardianName ?? null
      : normalizeValue(parsedInput.secondParentGuardianName);
  const nextSecondParentGuardianPhone =
    parsedInput.secondParentGuardianPhone === undefined
      ? existingPersonal?.secondParentGuardianPhone ?? null
      : normalizePhoneValue(parsedInput.secondParentGuardianPhone);
  const nextSecondParentGuardianDateOfBirth =
    parsedInput.secondParentGuardianDateOfBirth === undefined
      ? existingPersonal?.secondParentGuardianDateOfBirth ?? null
      : toNullableDate(parsedInput.secondParentGuardianDateOfBirth);
  const nextMaritalStatus =
    parsedInput.maritalStatus === undefined
      ? existingPersonal?.maritalStatus ?? null
      : normalizeValue(parsedInput.maritalStatus);
  const nextSpouseName =
    parsedInput.spouseName === undefined
      ? existingPersonal?.spouseName ?? null
      : normalizeValue(parsedInput.spouseName);
  const nextSpouseContactNumber =
    parsedInput.spouseContactNumber === undefined
      ? existingPersonal?.spouseContactNumber ?? null
      : normalizePhoneValue(parsedInput.spouseContactNumber);
  const nextSpouseDateOfBirth =
    parsedInput.spouseDateOfBirth === undefined
      ? existingPersonal?.spouseDateOfBirth ?? null
      : toNullableDate(parsedInput.spouseDateOfBirth);
  const nextMarriageAnniversaryDate =
    parsedInput.marriageAnniversaryDate === undefined
      ? existingPersonal?.marriageAnniversaryDate ?? null
      : toNullableDate(parsedInput.marriageAnniversaryDate);
  const nextBloodGroup =
    parsedInput.bloodGroup === undefined
      ? existingPersonal?.bloodGroup ?? null
      : normalizeValue(parsedInput.bloodGroup);

  await prisma.employeePersonalDetails.upsert({
      where: { employeeId: existingEmployee.id },
      update: {
        professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull,
        parentGuardianName: nextParentGuardianName,
        parentGuardianPhone: nextParentGuardianPhone,
        parentGuardianDateOfBirth: nextParentGuardianDateOfBirth,
        secondParentGuardianName: nextSecondParentGuardianName,
        secondParentGuardianPhone: nextSecondParentGuardianPhone,
        secondParentGuardianDateOfBirth: nextSecondParentGuardianDateOfBirth,
        maritalStatus: nextMaritalStatus,
        spouseName: nextSpouseName,
        spouseContactNumber: nextSpouseContactNumber,
        spouseDateOfBirth: nextSpouseDateOfBirth,
        marriageAnniversaryDate: nextMarriageAnniversaryDate,
        bloodGroup: nextBloodGroup
      },
      create: {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        professionalReferences: nextProfessionalReferences ?? Prisma.JsonNull,
        parentGuardianName: nextParentGuardianName,
        parentGuardianPhone: nextParentGuardianPhone,
        parentGuardianDateOfBirth: nextParentGuardianDateOfBirth,
        secondParentGuardianName: nextSecondParentGuardianName,
        secondParentGuardianPhone: nextSecondParentGuardianPhone,
        secondParentGuardianDateOfBirth: nextSecondParentGuardianDateOfBirth,
        maritalStatus: nextMaritalStatus,
        spouseName: nextSpouseName,
        spouseContactNumber: nextSpouseContactNumber,
        spouseDateOfBirth: nextSpouseDateOfBirth,
        marriageAnniversaryDate: nextMarriageAnniversaryDate,
        bloodGroup: nextBloodGroup
      }
    });

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeHealth = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );
  const existingPersonal = existingEmployee.personalDetails;
  const existingHealth = existingEmployee.healthDetails;

  const nextBloodGroup =
    parsedInput.bloodGroup === undefined
      ? existingPersonal?.bloodGroup ?? null
      : normalizeValue(parsedInput.bloodGroup);
  const nextMedicalContactPersonName =
    parsedInput.medicalContactPersonName === undefined
      ? existingHealth?.medicalContactPersonName ?? null
      : normalizeValue(parsedInput.medicalContactPersonName);
  const nextEmergencyMedicalContactNumber =
    parsedInput.emergencyMedicalContactNumber === undefined
      ? existingHealth?.emergencyMedicalContactNumber ?? null
      : normalizePhoneValue(parsedInput.emergencyMedicalContactNumber);
  const nextMedicalConditions =
    parsedInput.medicalConditions === undefined
      ? existingHealth?.medicalConditions ?? null
      : normalizeValue(parsedInput.medicalConditions);
  const nextAllergies =
    parsedInput.allergies === undefined
      ? existingHealth?.allergies ?? null
      : normalizeValue(parsedInput.allergies);
  const nextCurrentMedicationsOrSupplements =
    parsedInput.currentMedicationsOrSupplements === undefined
      ? existingHealth?.currentMedicationsOrSupplements ?? null
      : normalizeValue(parsedInput.currentMedicationsOrSupplements);
  const nextPastSurgeriesOrProcedures =
    parsedInput.pastSurgeriesOrProcedures === undefined
      ? existingHealth?.pastSurgeriesOrProcedures ?? null
      : normalizeValue(parsedInput.pastSurgeriesOrProcedures);
  const nextMentalHealthHistory =
    parsedInput.mentalHealthHistory === undefined
      ? existingHealth?.mentalHealthHistory ?? null
      : normalizeValue(parsedInput.mentalHealthHistory);
  const nextImmunizationStatus =
    parsedInput.immunizationStatus === undefined
      ? existingHealth?.immunizationStatus ?? null
      : normalizeValue(parsedInput.immunizationStatus);
  const nextTobaccoUse =
    parsedInput.tobaccoUse === undefined
      ? existingHealth?.tobaccoUse ?? null
      : normalizeValue(parsedInput.tobaccoUse);
  const nextTobaccoFrequencyType =
    parsedInput.tobaccoFrequencyType === undefined
      ? existingHealth?.tobaccoFrequencyType ?? null
      : normalizeValue(parsedInput.tobaccoFrequencyType);
  const nextAlcoholUse =
    parsedInput.alcoholUse === undefined
      ? existingHealth?.alcoholUse ?? null
      : normalizeValue(parsedInput.alcoholUse);
  const nextAlcoholFrequencyQuantity =
    parsedInput.alcoholFrequencyQuantity === undefined
      ? existingHealth?.alcoholFrequencyQuantity ?? null
      : normalizeValue(parsedInput.alcoholFrequencyQuantity);
  const nextExerciseFrequency =
    parsedInput.exerciseFrequency === undefined
      ? existingHealth?.exerciseFrequency ?? null
      : normalizeValue(parsedInput.exerciseFrequency);
  const nextExerciseRoutineDetails =
    parsedInput.exerciseRoutineDetails === undefined
      ? existingHealth?.exerciseRoutineDetails ?? null
      : normalizeValue(parsedInput.exerciseRoutineDetails);
  const nextWakeUpTime =
    parsedInput.wakeUpTime === undefined
      ? existingHealth?.wakeUpTime ?? null
      : normalizeValue(parsedInput.wakeUpTime);
  const nextSleepTime =
    parsedInput.sleepTime === undefined
      ? existingHealth?.sleepTime ?? null
      : normalizeValue(parsedInput.sleepTime);
  const nextMedicalNotes =
    parsedInput.medicalNotes === undefined
      ? existingHealth?.medicalNotes ?? null
      : normalizeValue(parsedInput.medicalNotes);

  await Promise.all([
    prisma.employeePersonalDetails.upsert({
      where: { employeeId: existingEmployee.id },
      update: {
        bloodGroup: nextBloodGroup
      },
      create: {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        bloodGroup: nextBloodGroup
      }
    }),
    prisma.employeeHealthDetails.upsert({
      where: { employeeId: existingEmployee.id },
      update: {
        medicalContactPersonName: nextMedicalContactPersonName,
        emergencyMedicalContactNumber: nextEmergencyMedicalContactNumber,
        medicalConditions: nextMedicalConditions,
        allergies: nextAllergies,
        currentMedicationsOrSupplements: nextCurrentMedicationsOrSupplements,
        pastSurgeriesOrProcedures: nextPastSurgeriesOrProcedures,
        mentalHealthHistory: nextMentalHealthHistory,
        immunizationStatus: nextImmunizationStatus,
        tobaccoUse: nextTobaccoUse,
        tobaccoFrequencyType: nextTobaccoFrequencyType,
        alcoholUse: nextAlcoholUse,
        alcoholFrequencyQuantity: nextAlcoholFrequencyQuantity,
        exerciseFrequency: nextExerciseFrequency,
        exerciseRoutineDetails: nextExerciseRoutineDetails,
        wakeUpTime: nextWakeUpTime,
        sleepTime: nextSleepTime,
        medicalNotes: nextMedicalNotes
      },
      create: {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        medicalContactPersonName: nextMedicalContactPersonName,
        emergencyMedicalContactNumber: nextEmergencyMedicalContactNumber,
        medicalConditions: nextMedicalConditions,
        allergies: nextAllergies,
        currentMedicationsOrSupplements: nextCurrentMedicationsOrSupplements,
        pastSurgeriesOrProcedures: nextPastSurgeriesOrProcedures,
        mentalHealthHistory: nextMentalHealthHistory,
        immunizationStatus: nextImmunizationStatus,
        tobaccoUse: nextTobaccoUse,
        tobaccoFrequencyType: nextTobaccoFrequencyType,
        alcoholUse: nextAlcoholUse,
        alcoholFrequencyQuantity: nextAlcoholFrequencyQuantity,
        exerciseFrequency: nextExerciseFrequency,
        exerciseRoutineDetails: nextExerciseRoutineDetails,
        wakeUpTime: nextWakeUpTime,
        sleepTime: nextSleepTime,
        medicalNotes: nextMedicalNotes
      }
    })
  ]);

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeEmployment = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );

  const nextEmployeeCode =
    parsedInput.employeeCode === undefined
      ? existingEmployee.employeeCode
      : normalizeEmployeeCode(parsedInput.employeeCode);
  const nextJoiningCompanyName =
    parsedInput.joiningCompanyName === undefined
      ? existingEmployee.joiningCompanyName
      : normalizeValue(parsedInput.joiningCompanyName);
  const resolvedNextJobTitle =
    parsedInput.designation === undefined
      ? null
      : await resolveJobTitle(parsedInput.designation, parsedInput.tenantId);
  const nextJobTitleId =
    parsedInput.designation === undefined
      ? existingEmployee.jobTitleId
      : resolvedNextJobTitle?.id ?? null;
  const nextDesignation =
    parsedInput.designation === undefined
      ? existingEmployee.designation
      : resolvedNextJobTitle?.title ?? null;
  const nextEmploymentType =
    parsedInput.employmentType === undefined
      ? existingEmployee.employmentType
      : parsedInput.employmentType;
  const resolvedNextOffice =
    parsedInput.office === undefined
      ? null
      : await resolveOffice(parsedInput.office, parsedInput.tenantId);
  const nextOffice =
    parsedInput.office === undefined
      ? existingEmployee.office
      : resolvedNextOffice?.name ?? null;
  const nextOfficeId =
    parsedInput.office === undefined
      ? existingEmployee.officeId
      : resolvedNextOffice?.id ?? null;
  const nextLineManagerName =
    parsedInput.lineManagerName === undefined
      ? existingEmployee.lineManagerName
      : normalizePersonName(parsedInput.lineManagerName);
  const manager =
    parsedInput.managerEmployeeId === undefined
      ? existingEmployee.manager
      : await resolveManager(
          parsedInput.managerEmployeeId,
          parsedInput.tenantId,
          existingEmployee.id
        );
  const nextWorkMode =
    parsedInput.workMode === undefined ? existingEmployee.workMode : parsedInput.workMode;
  const nextStandardWorkingDays =
    parsedInput.standardWorkingDays === undefined
      ? existingEmployee.standardWorkingDays
      : parsedInput.standardWorkingDays;
  const nextPlannedConfirmationDate =
    parsedInput.plannedConfirmationDate === undefined
      ? existingEmployee.plannedConfirmationDate
      : toNullableDate(parsedInput.plannedConfirmationDate);
  const nextActualConfirmationDate =
    parsedInput.actualConfirmationDate === undefined
      ? existingEmployee.actualConfirmationDate
      : toNullableDate(parsedInput.actualConfirmationDate);
  const nextOneYearCompletionDate =
    parsedInput.oneYearCompletionDate === undefined
      ? existingEmployee.oneYearCompletionDate
      : toNullableDate(parsedInput.oneYearCompletionDate);
  const nextOneYearSalaryRevisionDate =
    parsedInput.oneYearSalaryRevisionDate === undefined
      ? existingEmployee.oneYearSalaryRevisionDate
      : toNullableDate(parsedInput.oneYearSalaryRevisionDate);
  const nextJoinDate =
    parsedInput.joinDate === undefined
      ? existingEmployee.joinDate
      : toNullableDate(parsedInput.joinDate);
  const department =
    parsedInput.departmentId === undefined
      ? existingEmployee.department
      : await resolveDepartment(parsedInput.departmentId, parsedInput.tenantId);
  const shouldUpdateBandAssignment =
    parsedInput.employeeBandId !== undefined ||
    parsedInput.bandEffectiveFrom !== undefined ||
    parsedInput.bandChangeReason !== undefined;

  await assertEmployeeUniqueness({
    tenantId: parsedInput.tenantId,
    email: existingEmployee.email,
    employeeCode: nextEmployeeCode,
    employeeId: existingEmployee.id
  });

  await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      departmentId: department?.id ?? null,
      officeId: nextOfficeId,
      jobTitleId: nextJobTitleId,
      employeeCode: nextEmployeeCode,
      joiningCompanyName: nextJoiningCompanyName,
      designation: nextDesignation,
      office: nextOffice,
      employmentType: nextEmploymentType,
      workMode: nextWorkMode,
      standardWorkingDays: nextStandardWorkingDays,
      plannedConfirmationDate: nextPlannedConfirmationDate,
      actualConfirmationDate: nextActualConfirmationDate,
      oneYearCompletionDate: nextOneYearCompletionDate,
      oneYearSalaryRevisionDate: nextOneYearSalaryRevisionDate,
      lineManagerName: manager?.displayName ?? nextLineManagerName,
      managerEmployeeId: manager?.id ?? null,
      joinDate: nextJoinDate,
      employeeStatus:
        parsedInput.employeeStatus ?? existingEmployee.employeeStatus
    } as unknown as Prisma.EmployeeUncheckedUpdateInput
  });

  if (shouldUpdateBandAssignment) {
    await assignEmployeeBand(
      {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        employeeBandId:
          parsedInput.employeeBandId === undefined
            ? existingEmployee.employeeBandId
            : parsedInput.employeeBandId,
        effectiveFrom:
          parsedInput.bandEffectiveFrom ??
          nextJoinDate?.toISOString() ??
          new Date().toISOString(),
        reason: parsedInput.bandChangeReason ?? null
      },
      ctx
    );
  }

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeCompliance = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );

  const nextPanNumber =
    parsedInput.panNumber === undefined
      ? normalizePanNumber(existingEmployee.statutoryDetails?.panNumber ?? null)
      : normalizePanNumber(parsedInput.panNumber);
  const nextAadhaarNumber =
    parsedInput.aadhaarNumber === undefined
      ? normalizeAadhaarNumber(existingEmployee.statutoryDetails?.aadhaarNumber ?? null)
      : normalizeAadhaarNumber(parsedInput.aadhaarNumber);
  const nextUanNumber =
    parsedInput.uanNumber === undefined
      ? existingEmployee.statutoryDetails?.uanNumber ?? null
      : normalizeValue(parsedInput.uanNumber);
  const nextEsicNumber =
    parsedInput.esicNumber === undefined
      ? existingEmployee.statutoryDetails?.esicNumber ?? null
      : normalizeValue(parsedInput.esicNumber);
  const nextEpsAccountNumber =
    parsedInput.epsAccountNumber === undefined
      ? existingEmployee.statutoryDetails?.epsAccountNumber ?? null
      : normalizeValue(parsedInput.epsAccountNumber);

  validatePanNumber(nextPanNumber);
  validateAadhaarNumber(nextAadhaarNumber);

  if (nextPanNumber || nextAadhaarNumber || nextUanNumber || nextEsicNumber || nextEpsAccountNumber) {
    await prisma.employeeStatutoryDetails.upsert({
      where: {
        employeeId: existingEmployee.id
      },
      update: {
        panNumber: nextPanNumber,
        aadhaarNumber: nextAadhaarNumber,
        uanNumber: nextUanNumber,
        esicNumber: nextEsicNumber,
        epsAccountNumber: nextEpsAccountNumber
      },
      create: {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        panNumber: nextPanNumber,
        aadhaarNumber: nextAadhaarNumber,
        uanNumber: nextUanNumber,
        esicNumber: nextEsicNumber,
        epsAccountNumber: nextEpsAccountNumber
      }
    });
  } else if (existingEmployee.statutoryDetails) {
    await prisma.employeeStatutoryDetails.delete({
      where: {
        employeeId: existingEmployee.id
      }
    });
  }

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeBanking = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );

  const nextBankName =
    parsedInput.bankName === undefined
      ? existingEmployee.bankDetails?.bankName ?? null
      : normalizeValue(parsedInput.bankName);
  const nextBankIfscCode =
    parsedInput.bankIfscCode === undefined
      ? existingEmployee.bankDetails?.bankIfscCode ?? null
      : normalizeValue(parsedInput.bankIfscCode);
  const nextBankAccountNumber =
    parsedInput.bankAccountNumber === undefined
      ? existingEmployee.bankDetails?.bankAccountNumber ?? null
      : normalizeValue(parsedInput.bankAccountNumber);
  const nextAccountHolderName =
    parsedInput.accountHolderName === undefined
      ? (existingEmployee.bankDetails as { accountHolderName?: string | null } | null)
          ?.accountHolderName ?? null
      : normalizeValue(parsedInput.accountHolderName);
  const nextBankBranch =
    parsedInput.bankBranch === undefined
      ? existingEmployee.bankDetails?.bankBranch ?? null
      : normalizeValue(parsedInput.bankBranch);

  await saveEmployeeBankDetails({
    employeeId: existingEmployee.id,
    tenantId: parsedInput.tenantId,
    ctx,
    values: {
      bankName: nextBankName,
      bankIfscCode: nextBankIfscCode,
      bankAccountNumber: nextBankAccountNumber,
      accountHolderName: nextAccountHolderName,
      bankBranch: nextBankBranch,
      cancelledChequeFileName: existingEmployee.bankDetails?.cancelledChequeFileName ?? null,
      cancelledChequeFileUrl: existingEmployee.bankDetails?.cancelledChequeFileUrl ?? null,
      cancelledChequeStoragePath:
        existingEmployee.bankDetails?.cancelledChequeStoragePath ?? null,
      cancelledChequeMimeType: existingEmployee.bankDetails?.cancelledChequeMimeType ?? null,
      cancelledChequeFileSizeBytes:
        existingEmployee.bankDetails?.cancelledChequeFileSizeBytes ?? null
    }
  });

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeExit = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );
  const openExitCase = await prisma.exitCase.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      employeeId: existingEmployee.id,
      status: { not: ExitCaseStatus.completed }
    },
    select: { id: true }
  });
  if (openExitCase) {
    throw new ConflictError('Exit details are controlled by the open Exit Case. Update the case instead.');
  }

  const nextResignationDate =
    parsedInput.resignationDate === undefined
      ? existingEmployee.exitDetails?.resignationDate ?? null
      : toNullableDate(parsedInput.resignationDate);
  const nextLastWorkingDay =
    parsedInput.lastWorkingDay === undefined
      ? existingEmployee.exitDetails?.lastWorkingDay ?? null
      : toNullableDate(parsedInput.lastWorkingDay);
  const nextFullAndFinalSettlementDate =
    parsedInput.fullAndFinalSettlementDate === undefined
      ? existingEmployee.exitDetails?.fullAndFinalSettlementDate ?? null
      : toNullableDate(parsedInput.fullAndFinalSettlementDate);
  const nextExperienceLetterSerialNumber =
    parsedInput.experienceLetterSerialNumber === undefined
      ? existingEmployee.exitDetails?.experienceLetterSerialNumber ?? null
      : normalizeValue(parsedInput.experienceLetterSerialNumber);
  const nextRelievingLetterSerialNumber =
    parsedInput.relievingLetterSerialNumber === undefined
      ? existingEmployee.exitDetails?.relievingLetterSerialNumber ?? null
      : normalizeValue(parsedInput.relievingLetterSerialNumber);
  const nextEmploymentStatus =
    parsedInput.employmentStatus ?? existingEmployee.employmentStatus;

  await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      employmentStatus: nextEmploymentStatus
    }
  });

  if (
    nextResignationDate ||
    nextLastWorkingDay ||
    nextFullAndFinalSettlementDate ||
    nextExperienceLetterSerialNumber ||
    nextRelievingLetterSerialNumber
  ) {
    await prisma.employeeExitDetails.upsert({
      where: {
        employeeId: existingEmployee.id
      },
      update: {
        resignationDate: nextResignationDate,
        lastWorkingDay: nextLastWorkingDay,
        fullAndFinalSettlementDate: nextFullAndFinalSettlementDate,
        experienceLetterSerialNumber: nextExperienceLetterSerialNumber,
        relievingLetterSerialNumber: nextRelievingLetterSerialNumber
      },
      create: {
        tenantId: parsedInput.tenantId,
        employeeId: existingEmployee.id,
        resignationDate: nextResignationDate,
        lastWorkingDay: nextLastWorkingDay,
        fullAndFinalSettlementDate: nextFullAndFinalSettlementDate,
        experienceLetterSerialNumber: nextExperienceLetterSerialNumber,
        relievingLetterSerialNumber: nextRelievingLetterSerialNumber
      }
    });
  } else if (existingEmployee.exitDetails) {
    await prisma.employeeExitDetails.delete({
      where: {
        employeeId: existingEmployee.id
      }
    });
  }

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const updateEmployeeSettings = async (
  input: z.input<typeof updateEmployeeSchema>,
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = updateEmployeeSchema.parse(input);
  const existingEmployee = await getEmployeeRecord(
    parsedInput.employeeId,
    parsedInput.tenantId
  );

  const nextTimezone =
    parsedInput.timezone === undefined
      ? existingEmployee.timezone
      : normalizeValue(parsedInput.timezone);
  const loginAccessEnabled =
    parsedInput.loginAccessEnabled ?? hasAnyAllowedLoginMethod(existingEmployee);
  const allowedLoginMethods = resolveAllowedLoginMethods({
    loginAccessEnabled,
    allowPasswordLogin:
      parsedInput.allowPasswordLogin ?? existingEmployee.allowPasswordLogin,
    allowGoogleLogin:
      parsedInput.allowGoogleLogin ?? existingEmployee.allowGoogleLogin,
    allowMicrosoftLogin:
      parsedInput.allowMicrosoftLogin ?? existingEmployee.allowMicrosoftLogin
  });
  const loginEmail = normalizeEmail(
    parsedInput.loginEmail ?? existingEmployee.membership?.user.email ?? existingEmployee.email
  );
  const nextAccessRole =
    loginAccessEnabled
      ? (() => {
          const resolvedRole =
            parsedInput.loginRole ??
            existingEmployee.accessRole ??
            existingEmployee.membership?.role;

          return resolvedRole === 'tenant_admin' ? 'tenant_admin' : 'employee';
        })()
      : null;

  if (
    allowedLoginMethods.allowPasswordLogin &&
    !existingEmployee.allowPasswordLogin &&
    !parsedInput.loginPassword
  ) {
    throw new ValidationError(
      'Temporary password is required when password login is enabled'
    );
  }

  let nextMembershipId = existingEmployee.membershipId;

  if (loginAccessEnabled) {
    const membership = await provisionTenantAccess(
      {
        tenantId: parsedInput.tenantId,
        email: loginEmail,
        displayName: existingEmployee.displayName,
        role: nextAccessRole ?? 'employee',
        employeeId: existingEmployee.id,
        allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
        password: parsedInput.loginPassword
      },
      ctx
    );

    nextMembershipId = membership?.id ?? existingEmployee.membershipId;
  } else if (existingEmployee.membershipId) {
    await disableMembership(existingEmployee.membershipId, parsedInput.tenantId, ctx);
    nextMembershipId = null;
  }

  await prisma.employee.update({
    where: {
      id: existingEmployee.id
    },
    data: {
      membershipId: nextMembershipId,
      accessRole: nextAccessRole,
      allowPasswordLogin: allowedLoginMethods.allowPasswordLogin,
      allowGoogleLogin: allowedLoginMethods.allowGoogleLogin,
      allowMicrosoftLogin: allowedLoginMethods.allowMicrosoftLogin,
      timezone: nextTimezone
    }
  });

  return finalizeEmployeeUpdate(existingEmployee.id, parsedInput.tenantId, ctx);
};

export const assignDepartment = async (
  employeeId: string,
  departmentId: string,
  tenantId: string,
  ctx: EmployeeContext
) =>
  updateEmployeeEmployment(
    {
      employeeId,
      tenantId,
      departmentId
    },
    ctx
  );

export const changeEmploymentStatus = async (
  employeeId: string,
  status: z.infer<typeof employmentStatusSchema>,
  tenantId: string,
  ctx: EmployeeContext
) =>
  updateEmployeeExit(
    {
      employeeId,
      tenantId,
      employmentStatus: status
    },
    ctx
  );

const getProfilePhotoEmployee = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      tenantId: true,
      membershipId: true,
      displayName: true,
      profilePhotoStoragePath: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

const uploadProfilePhotoForEmployee = async ({
  employeeId,
  tenantId,
  file
}: {
  employeeId: string;
  tenantId: string;
  file: File;
}) => {
  if (!(file instanceof File)) {
    throw new ValidationError('Profile photo file is required');
  }

  if (file.size <= 0) {
    throw new ValidationError('Uploaded profile photo is empty');
  }

  if (file.size > MAX_PROFILE_PHOTO_SIZE_BYTES) {
    throw new ValidationError('Profile photo size exceeds 5 MB limit');
  }

  if (!ALLOWED_PROFILE_PHOTO_MIME_TYPES.has(file.type)) {
    throw new ValidationError('Profile photo must be JPEG, PNG, or WebP');
  }

  const employee = await getProfilePhotoEmployee(employeeId, tenantId);
  const originalName = file.name || 'profile-photo';
  const safeName = sanitizeFileName(originalName) || 'profile-photo';
  const storagePath = `tenants/${tenantId}/employees/${employeeId}/profile-photo/${String(Date.now())}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const bucket = getFirebaseAdminStorage().bucket();
  const storageFile = bucket.file(storagePath);

  await storageFile.save(buffer, {
    resumable: false,
    metadata: {
      contentType: file.type || 'application/octet-stream'
    }
  });

  const [profilePhotoUrl] = await storageFile.getSignedUrl({
    action: 'read',
    expires: '03-01-2500'
  });

  const updatedEmployee = await prisma.employee.update({
    where: {
      id: employee.id
    },
    data: {
      profilePhotoUrl,
      profilePhotoStoragePath: storagePath,
      profilePhotoUpdatedAt: new Date()
    },
    select: employeeShellSelect
  });

  await deleteEmployeeProfilePhotoStoragePath(employee.profilePhotoStoragePath).catch(
    () => undefined
  );

  return formatEmployeeShell(updatedEmployee);
};

export const uploadTenantEmployeeProfilePhoto = async (
  input: {
    tenantId: string;
    employeeId: string;
    file: File;
  },
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  return uploadProfilePhotoForEmployee(input);
};

export const removeTenantEmployeeProfilePhoto = async (
  input: {
    tenantId: string;
    employeeId: string;
  },
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const employee = await getProfilePhotoEmployee(input.employeeId, input.tenantId);

  const updatedEmployee = await prisma.employee.update({
    where: {
      id: employee.id
    },
    data: {
      profilePhotoUrl: null,
      profilePhotoStoragePath: null,
      profilePhotoUpdatedAt: null
    },
    select: employeeShellSelect
  });

  await deleteEmployeeProfilePhotoStoragePath(employee.profilePhotoStoragePath).catch(
    () => undefined
  );

  return formatEmployeeShell(updatedEmployee);
};

export const getTenantEmployeeProfilePhotoDownload = async (
  input: {
    tenantId: string;
    employeeId: string;
  },
  ctx: EmployeeContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const employee = await getProfilePhotoEmployee(input.employeeId, input.tenantId);

  if (!employee.profilePhotoStoragePath) {
    throw new NotFoundError('Profile photo', input.employeeId);
  }

  return {
    displayName: employee.displayName,
    storagePath: employee.profilePhotoStoragePath
  };
};

const getSessionEmployeeForPhoto = async (ctx: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: ctx.tenantId,
      membershipId: ctx.membershipId
    },
    select: {
      id: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

export const uploadOwnEmployeeProfilePhoto = async (
  file: File,
  ctx: TenantScopedSession
) => {
  if (ctx.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }

  const employee = await getSessionEmployeeForPhoto(ctx);
  return uploadProfilePhotoForEmployee({
    tenantId: ctx.tenantId,
    employeeId: employee.id,
    file
  });
};

export const removeOwnEmployeeProfilePhoto = async (ctx: TenantScopedSession) => {
  if (ctx.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }

  const employee = await getSessionEmployeeForPhoto(ctx);
  const currentEmployee = await getProfilePhotoEmployee(employee.id, ctx.tenantId);
  const updatedEmployee = await prisma.employee.update({
    where: {
      id: currentEmployee.id
    },
    data: {
      profilePhotoUrl: null,
      profilePhotoStoragePath: null,
      profilePhotoUpdatedAt: null
    },
    select: employeeShellSelect
  });

  await deleteEmployeeProfilePhotoStoragePath(currentEmployee.profilePhotoStoragePath).catch(
    () => undefined
  );

  return formatEmployeeShell(updatedEmployee);
};

export const employeeUtils = {
  normalizeEmail,
  normalizeEmployeeCode,
  normalizeValue,
  buildDisplayName,
  formatAccountStateLabel,
  formatEmployeeStatusLabel,
  resolveAllowedLoginMethods
};











