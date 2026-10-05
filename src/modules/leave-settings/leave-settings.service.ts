import {
  LeaveApprovalMode,
  LeaveSandwichMode,
  LeaveTypeStatus
} from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  createLeaveBucket,
  ensureTenantLeaveBuckets,
  getLeaveBucketById,
  listLeaveBuckets,
  updateLeaveBucket
} from '@/modules/leave-buckets/leave-buckets.service';
import { refreshEmployeeLeaveBalanceSnapshot } from '@/modules/leave-balance/leave-balance.service';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type LeaveSettingsContext = TenantScopedSession | PlatformAdminSession;

const leavePolicyDefaults = {
  paidLeavesPerMonth: 2,
  accrualEnabled: true,
  accrualStartsAfterProbation: true,
  accrualYearStartMonth: 1,
  accrualYearStartDay: 1,
  carryForwardEnabled: false,
  carryForwardLimit: null,
  yearlyBalanceCap: null,
  probationLeaveAllowed: false,
  paidLeaveDuringProbation: false,
  minimumServiceDaysBeforeLeave: 0,
  allowLossOfPay: true,
  warnWhenLopApplies: true,
  blockRequestWhenBalanceZero: false,
  excludeWeekends: true,
  excludeHolidays: true,
  autoCalculateDays: true,
  sandwichRuleEnabled: true,
  sandwichAppliesToWeekends: true,
  sandwichAppliesToHolidays: false,
  sandwichAdvanceNoticeExemptionDays: 15,
  sandwichMode: LeaveSandwichMode.warning_only,
  approvalMode: LeaveApprovalMode.manager_then_hr,
  finalApprovalAuthority: 'hr'
} as const;

const leaveTypeSeedDefaults = [
  {
    name: 'Casual Leave',
    code: 'CL',
    description: 'General planned paid leave for personal needs.',
    status: LeaveTypeStatus.active,
    isPaid: true,
    countsTowardBalance: true,
    defaultColor: '#0b6e69'
  },
  {
    name: 'Sick Leave',
    code: 'SL',
    description: 'Paid leave used for illness or medical recovery.',
    status: LeaveTypeStatus.active,
    isPaid: true,
    countsTowardBalance: true,
    defaultColor: '#c05621'
  },
  {
    name: 'Earned Leave',
    code: 'EL',
    description: 'Accrued paid leave tracked against leave balance.',
    status: LeaveTypeStatus.active,
    isPaid: true,
    countsTowardBalance: true,
    defaultColor: '#1d4ed8'
  },
  {
    name: 'Loss of Pay',
    code: 'LOP',
    description: 'Unpaid leave when no paid balance is available.',
    status: LeaveTypeStatus.active,
    isPaid: false,
    countsTowardBalance: false,
    defaultColor: '#7c2d12'
  }
] as const;

const decimalNumberSchema = z
  .number()
  .finite()
  .min(0, 'Value must be zero or greater');

const optionalDecimalNumberSchema = decimalNumberSchema.nullable();
const optionalLeaveDayLimitSchema = z
  .number()
  .finite()
  .min(0, 'Value must be zero or greater')
  .max(3650, 'Value must be 3650 or less')
  .nullable();

const accrualSlabSchema = z.object({
  startDay: z.number().int().min(1).max(31),
  endDay: z.number().int().min(1).max(31).nullable(),
  accrualAmount: decimalNumberSchema.max(31),
  sortOrder: z.number().int().min(0).max(1000),
  isActive: z.boolean()
});

const upsertLeavePolicySchema = z.object({
  tenantId: z.string().min(1),
  paidLeavesPerMonth: decimalNumberSchema.max(31),
  accrualEnabled: z.boolean(),
  accrualStartsAfterProbation: z.boolean(),
  accrualYearStartMonth: z.number().int().min(1).max(12),
  accrualYearStartDay: z.number().int().min(1).max(31),
  carryForwardEnabled: z.boolean(),
  carryForwardLimit: optionalDecimalNumberSchema,
  yearlyBalanceCap: optionalDecimalNumberSchema,
  probationLeaveAllowed: z.boolean(),
  paidLeaveDuringProbation: z.boolean(),
  minimumServiceDaysBeforeLeave: z.number().int().min(0).max(3650),
  allowLossOfPay: z.boolean(),
  warnWhenLopApplies: z.boolean(),
  blockRequestWhenBalanceZero: z.boolean(),
  excludeWeekends: z.boolean(),
  excludeHolidays: z.boolean(),
  autoCalculateDays: z.boolean(),
  sandwichRuleEnabled: z.boolean(),
  sandwichAppliesToWeekends: z.boolean(),
  sandwichAppliesToHolidays: z.boolean(),
  sandwichAdvanceNoticeExemptionDays: z.number().int().min(0).max(365),
  sandwichMode: z.nativeEnum(LeaveSandwichMode),
  approvalMode: z.nativeEnum(LeaveApprovalMode),
  finalApprovalAuthority: z
    .enum(['manager', 'hr', 'both'])
    .default(leavePolicyDefaults.finalApprovalAuthority),
  accrualSlabs: z.array(accrualSlabSchema).default([])
});

const createLeaveTypeSchema = z.object({
  tenantId: z.string().min(1),
  bucketId: z.string().min(1).nullable().optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Leave type name must be at least 2 characters')
    .max(80, 'Leave type name must be 80 characters or fewer'),
  code: z
    .string()
    .trim()
    .min(2, 'Leave type code must be at least 2 characters')
    .max(16, 'Leave type code must be 16 characters or fewer'),
  description: z.string().trim().max(240).optional().nullable(),
  status: z.nativeEnum(LeaveTypeStatus).default(LeaveTypeStatus.active),
  isPaid: z.boolean(),
  countsTowardBalance: z.boolean(),
  defaultColor: z
    .string()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, {
      message: 'Color must be a hex value like #0b6e69'
    })
    .optional()
    .nullable(),
  yearlyAllocatedDays: optionalDecimalNumberSchema.optional(),
  minDaysPerRequest: optionalLeaveDayLimitSchema.optional(),
  maxDaysPerRequest: optionalLeaveDayLimitSchema.optional(),
  minimumAdvanceNoticeDays: z.number().int().min(0).max(3650).nullable().optional()
});

const updateLeaveTypeSchema = createLeaveTypeSchema
  .omit({ tenantId: true })
  .partial()
  .extend({
    typeId: z.string().min(1),
    tenantId: z.string().min(1)
  });

const ensureTenantScope = (
  tenantId: string,
  ctx: LeaveSettingsContext
) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Leave settings');
  }
};

const ensureTenantAdmin = (ctx: LeaveSettingsContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for leave settings');
  }
};

const normalizeCode = (value: string) => value.trim().toUpperCase();

const formatLeavePolicy = (
  policy:
    | {
        tenantId: string;
        paidLeavesPerMonth: { toNumber(): number };
        accrualEnabled: boolean;
        accrualStartsAfterProbation: boolean;
        accrualYearStartMonth: number;
        accrualYearStartDay: number;
        carryForwardEnabled: boolean;
        carryForwardLimit: { toNumber(): number } | null;
        yearlyBalanceCap: { toNumber(): number } | null;
        probationLeaveAllowed: boolean;
        paidLeaveDuringProbation: boolean;
        minimumServiceDaysBeforeLeave: number;
        allowLossOfPay: boolean;
        warnWhenLopApplies: boolean;
        blockRequestWhenBalanceZero: boolean;
        excludeWeekends: boolean;
        excludeHolidays: boolean;
        autoCalculateDays: boolean;
        sandwichRuleEnabled: boolean;
        sandwichAppliesToWeekends: boolean;
        sandwichAppliesToHolidays: boolean;
        sandwichAdvanceNoticeExemptionDays: number;
        sandwichMode: LeaveSandwichMode;
        approvalMode: LeaveApprovalMode;
        finalApprovalAuthority: string;
      }
    | null
) => ({
  tenantId: policy?.tenantId ?? '',
  paidLeavesPerMonth: policy?.paidLeavesPerMonth.toNumber() ?? leavePolicyDefaults.paidLeavesPerMonth,
  accrualEnabled: policy?.accrualEnabled ?? leavePolicyDefaults.accrualEnabled,
  accrualStartsAfterProbation:
    policy?.accrualStartsAfterProbation ?? leavePolicyDefaults.accrualStartsAfterProbation,
  accrualYearStartMonth:
    policy?.accrualYearStartMonth ?? leavePolicyDefaults.accrualYearStartMonth,
  accrualYearStartDay:
    policy?.accrualYearStartDay ?? leavePolicyDefaults.accrualYearStartDay,
  carryForwardEnabled:
    policy?.carryForwardEnabled ?? leavePolicyDefaults.carryForwardEnabled,
  carryForwardLimit:
    policy?.carryForwardLimit?.toNumber() ?? leavePolicyDefaults.carryForwardLimit,
  yearlyBalanceCap:
    policy?.yearlyBalanceCap?.toNumber() ?? leavePolicyDefaults.yearlyBalanceCap,
  probationLeaveAllowed:
    policy?.probationLeaveAllowed ?? leavePolicyDefaults.probationLeaveAllowed,
  paidLeaveDuringProbation:
    policy?.paidLeaveDuringProbation ?? leavePolicyDefaults.paidLeaveDuringProbation,
  minimumServiceDaysBeforeLeave:
    policy?.minimumServiceDaysBeforeLeave ?? leavePolicyDefaults.minimumServiceDaysBeforeLeave,
  allowLossOfPay: policy?.allowLossOfPay ?? leavePolicyDefaults.allowLossOfPay,
  warnWhenLopApplies:
    policy?.warnWhenLopApplies ?? leavePolicyDefaults.warnWhenLopApplies,
  blockRequestWhenBalanceZero:
    policy?.blockRequestWhenBalanceZero ?? leavePolicyDefaults.blockRequestWhenBalanceZero,
  excludeWeekends: policy?.excludeWeekends ?? leavePolicyDefaults.excludeWeekends,
  excludeHolidays: policy?.excludeHolidays ?? leavePolicyDefaults.excludeHolidays,
  autoCalculateDays:
    policy?.autoCalculateDays ?? leavePolicyDefaults.autoCalculateDays,
  sandwichRuleEnabled:
    policy?.sandwichRuleEnabled ?? leavePolicyDefaults.sandwichRuleEnabled,
  sandwichAppliesToWeekends:
    policy?.sandwichAppliesToWeekends ?? leavePolicyDefaults.sandwichAppliesToWeekends,
  sandwichAppliesToHolidays:
    policy?.sandwichAppliesToHolidays ?? leavePolicyDefaults.sandwichAppliesToHolidays,
  sandwichAdvanceNoticeExemptionDays:
    policy?.sandwichAdvanceNoticeExemptionDays ??
    leavePolicyDefaults.sandwichAdvanceNoticeExemptionDays,
  sandwichMode: policy?.sandwichMode ?? leavePolicyDefaults.sandwichMode,
  approvalMode: policy?.approvalMode ?? leavePolicyDefaults.approvalMode,
  finalApprovalAuthority:
    policy?.finalApprovalAuthority ?? leavePolicyDefaults.finalApprovalAuthority
});

const formatLeaveType = (leaveType: {
  id: string;
  tenantId: string;
  bucketId: string | null;
  name: string;
  code: string;
  description: string | null;
  status: LeaveTypeStatus;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: { toNumber(): number } | null;
  minDaysPerRequest: { toNumber(): number } | null;
  maxDaysPerRequest: { toNumber(): number } | null;
  minimumAdvanceNoticeDays: number | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: leaveType.id,
  tenantId: leaveType.tenantId,
  bucketId: leaveType.bucketId,
  name: leaveType.name,
  code: leaveType.code,
  description: leaveType.description,
  status: leaveType.status,
  isPaid: leaveType.isPaid,
  countsTowardBalance: leaveType.countsTowardBalance,
  defaultColor: leaveType.defaultColor,
  yearlyAllocatedDays: leaveType.yearlyAllocatedDays?.toNumber() ?? null,
  minDaysPerRequest: leaveType.minDaysPerRequest?.toNumber() ?? null,
  maxDaysPerRequest: leaveType.maxDaysPerRequest?.toNumber() ?? null,
  minimumAdvanceNoticeDays: leaveType.minimumAdvanceNoticeDays,
  createdAt: leaveType.createdAt.toISOString(),
  updatedAt: leaveType.updatedAt.toISOString()
});

const formatAccrualSlabConfig = (slab: {
  startDay: number;
  endDay: number | null;
  accrualAmount: { toNumber(): number } | number;
  sortOrder: number;
  isActive: boolean;
}) => ({
  startDay: slab.startDay,
  endDay: slab.endDay,
  accrualAmount:
    typeof slab.accrualAmount === 'number'
      ? slab.accrualAmount
      : slab.accrualAmount.toNumber(),
  sortOrder: slab.sortOrder,
  isActive: slab.isActive
});

type LeaveTypeRuleFields = {
  yearlyAllocatedDays: { toNumber(): number } | null;
  minDaysPerRequest: { toNumber(): number } | null;
  maxDaysPerRequest: { toNumber(): number } | null;
  minimumAdvanceNoticeDays: number | null;
};

const getSeedLeaveTypes = (tenantId: string) =>
  leaveTypeSeedDefaults.map((leaveType, index) => ({
    id: 'seed-' + String(index + 1),
    tenantId,
    bucketId: null,
    ...leaveType,
    yearlyAllocatedDays: null,
    minDaysPerRequest: null,
    maxDaysPerRequest: null,
    minimumAdvanceNoticeDays: null,
    createdAt: null,
    updatedAt: null,
    isSeed: true
  }));

const assertApprovalCombination = (
  approvalMode: LeaveApprovalMode,
  finalApprovalAuthority: string
) => {
  if (approvalMode === LeaveApprovalMode.manager_only && finalApprovalAuthority !== 'manager') {
    throw new ValidationError('Final approval authority must be manager for manager-only approval mode');
  }

  if (approvalMode === LeaveApprovalMode.hr_only && finalApprovalAuthority !== 'hr') {
    throw new ValidationError('Final approval authority must be HR for HR-only approval mode');
  }

  if (
    approvalMode === LeaveApprovalMode.manager_and_hr_parallel &&
    finalApprovalAuthority === 'manager'
  ) {
    throw new ValidationError('Parallel manager and HR approval cannot end with manager as sole final authority');
  }
};

const validateAccrualSlabs = (slabs: z.infer<typeof accrualSlabSchema>[]) => {
  if (slabs.length === 0) {
    return;
  }

  const orderedSlabs = [...slabs].sort((left, right) => left.startDay - right.startDay);
  let expectedStartDay = 1;

  for (const slab of orderedSlabs) {
    if (slab.endDay !== null && slab.endDay < slab.startDay) {
      throw new ValidationError('Accrual slab end day must be greater than or equal to the start day');
    }

    if (slab.startDay !== expectedStartDay) {
      throw new ValidationError('Accrual slabs must be continuous without gaps');
    }

    if (slab.startDay > 31) {
      throw new ValidationError('Accrual slab start day must be 31 or less');
    }

    if (slab.endDay !== null && slab.endDay > 31) {
      throw new ValidationError('Accrual slab end day must be 31 or less');
    }

    expectedStartDay = (slab.endDay ?? 31) + 1;
  }

  if (orderedSlabs.at(-1)?.endDay !== null && expectedStartDay <= 31) {
    throw new ValidationError('The last accrual slab must run until month end');
  }
};

const validateAccrualYearStart = (month: number, day: number) => {
  const maxDaysByMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDaysForMonth = maxDaysByMonth[month - 1];

  if (day > maxDaysForMonth) {
    throw new ValidationError('Accrual year start day is not valid for the selected month');
  }
};

const ensureUniqueLeaveType = async ({
  tenantId,
  name,
  code,
  typeId
}: {
  tenantId: string;
  name: string;
  code: string;
  typeId?: string;
}) => {
  const existing = await prisma.leaveType.findFirst({
    where: {
      tenantId,
      id: typeId ? { not: typeId } : undefined,
      OR: [
        {
          name: {
            equals: name,
            mode: 'insensitive'
          }
        },
        {
          code: {
            equals: code,
            mode: 'insensitive'
          }
        }
      ]
    }
  });

  if (!existing) {
    return;
  }

  if (existing.name.toLowerCase() === name.toLowerCase()) {
    throw new ConflictError('Leave type name already exists for this tenant');
  }

  throw new ConflictError('Leave type code already exists for this tenant');
};

const assertLeaveTypeRuleBounds = (input: {
  minDaysPerRequest?: number | null;
  maxDaysPerRequest?: number | null;
  yearlyAllocatedDays?: number | null;
}) => {
  const { minDaysPerRequest, maxDaysPerRequest, yearlyAllocatedDays } = input;

  if (
    minDaysPerRequest !== null &&
    minDaysPerRequest !== undefined &&
    maxDaysPerRequest !== null &&
    maxDaysPerRequest !== undefined &&
    maxDaysPerRequest < minDaysPerRequest
  ) {
    throw new ValidationError('Maximum days per request must be greater than or equal to minimum days per request');
  }

  if (
    yearlyAllocatedDays !== null &&
    yearlyAllocatedDays !== undefined &&
    minDaysPerRequest !== null &&
    minDaysPerRequest !== undefined &&
    minDaysPerRequest > yearlyAllocatedDays
  ) {
    throw new ValidationError('Minimum days per request cannot exceed yearly allocated days');
  }
};

const formatLeaveBucketResponse = (bucket: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: 'active' | 'archived';
  creditFrequency: 'none' | 'monthly' | 'quarterly' | 'yearly';
  creditTiming: 'period_start' | 'period_end';
  creditCount: { toNumber(): number };
  carryForwardEnabled: boolean;
  carryForwardLimit: { toNumber(): number } | null;
  yearlyBalanceCap: { toNumber(): number } | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: bucket.id,
  tenantId: bucket.tenantId,
  name: bucket.name,
  code: bucket.code,
  status: bucket.status,
  creditFrequency: bucket.creditFrequency,
  creditTiming: bucket.creditTiming,
  creditCount: bucket.creditCount.toNumber(),
  carryForwardEnabled: bucket.carryForwardEnabled,
  carryForwardLimit: bucket.carryForwardLimit?.toNumber() ?? null,
  yearlyBalanceCap: bucket.yearlyBalanceCap?.toNumber() ?? null,
  isDefault: bucket.isDefault,
  createdAt: bucket.createdAt.toISOString(),
  updatedAt: bucket.updatedAt.toISOString()
});

const resolveLeaveTypeBucketId = async (
  db: Prisma.TransactionClient | typeof prisma,
  input: {
    tenantId: string;
    bucketId?: string | null;
    isPaid: boolean;
    countsTowardBalance: boolean;
  }
) => {
  const { defaultBucket } = await ensureTenantLeaveBuckets(db, input.tenantId);
  const nextBucketId =
    input.bucketId === undefined
      ? input.isPaid && input.countsTowardBalance
        ? defaultBucket.id
        : null
      : input.bucketId;

  if (nextBucketId) {
    await getLeaveBucketById(db, input.tenantId, nextBucketId);
  }

  if (input.isPaid && input.countsTowardBalance && !nextBucketId) {
    throw new ValidationError('Select a leave bucket for paid leave types that consume balance');
  }

  return nextBucketId;
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'leave-settings',
    auditEvent: true,
    message,
    ...payload
  });
};

export const getLeaveSettings = async (
  tenantId: string,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const [policy, leaveTypes, bucketSetup] = await Promise.all([
    prisma.leavePolicySettings.findUnique({
      where: {
        tenantId
      }
    }),
    prisma.leaveType.findMany({
      where: {
        tenantId
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }]
    }),
    ensureTenantLeaveBuckets(prisma, tenantId)
  ]);

  const accrualSlabs = await prisma.leavePolicyAccrualSlab.findMany({
    where: {
      tenantId
    },
    orderBy: [{ sortOrder: 'asc' }, { startDay: 'asc' }]
  });

  const formattedAccrualSlabs = accrualSlabs.map(formatAccrualSlabConfig);

  return {
    policy: {
      ...formatLeavePolicy(policy),
      tenantId,
      accrualSlabs: formattedAccrualSlabs
    },
    buckets: bucketSetup.buckets.map((bucket) =>
      formatLeaveBucketResponse(bucket as Parameters<typeof formatLeaveBucketResponse>[0])
    ),
    leaveTypes: leaveTypes.map((leaveType) =>
      formatLeaveType(leaveType as Parameters<typeof formatLeaveType>[0])
    ),
    seedLeaveTypes: leaveTypes.length === 0 ? getSeedLeaveTypes(tenantId) : []
  };
};

export const upsertLeavePolicy = async (
  input: z.input<typeof upsertLeavePolicySchema>,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = upsertLeavePolicySchema.parse(input);

  assertApprovalCombination(
    parsedInput.approvalMode,
    parsedInput.finalApprovalAuthority
  );

  if (!parsedInput.carryForwardEnabled && parsedInput.carryForwardLimit !== null) {
    throw new ValidationError('Carry forward limit must be empty when carry forward is disabled');
  }

  validateAccrualSlabs(parsedInput.accrualSlabs);
  validateAccrualYearStart(
    parsedInput.accrualYearStartMonth,
    parsedInput.accrualYearStartDay
  );

  const settings = await prisma.$transaction(async (tx) => {
    const updatedSettings = await tx.leavePolicySettings.upsert({
      where: {
        tenantId: parsedInput.tenantId
      },
      update: {
        paidLeavesPerMonth: parsedInput.paidLeavesPerMonth,
        accrualEnabled: parsedInput.accrualEnabled,
        accrualStartsAfterProbation: parsedInput.accrualStartsAfterProbation,
        accrualYearStartMonth: parsedInput.accrualYearStartMonth,
        accrualYearStartDay: parsedInput.accrualYearStartDay,
        carryForwardEnabled: parsedInput.carryForwardEnabled,
        carryForwardLimit: parsedInput.carryForwardEnabled
          ? parsedInput.carryForwardLimit
          : null,
        yearlyBalanceCap: parsedInput.yearlyBalanceCap,
        probationLeaveAllowed: parsedInput.probationLeaveAllowed,
        paidLeaveDuringProbation: parsedInput.paidLeaveDuringProbation,
        minimumServiceDaysBeforeLeave: parsedInput.minimumServiceDaysBeforeLeave,
        allowLossOfPay: parsedInput.allowLossOfPay,
        warnWhenLopApplies: parsedInput.warnWhenLopApplies,
        blockRequestWhenBalanceZero: parsedInput.blockRequestWhenBalanceZero,
        excludeWeekends: parsedInput.excludeWeekends,
        excludeHolidays: parsedInput.excludeHolidays,
        autoCalculateDays: parsedInput.autoCalculateDays,
        sandwichRuleEnabled: parsedInput.sandwichRuleEnabled,
        sandwichAppliesToWeekends: parsedInput.sandwichAppliesToWeekends,
        sandwichAppliesToHolidays: parsedInput.sandwichAppliesToHolidays,
        sandwichAdvanceNoticeExemptionDays:
          parsedInput.sandwichAdvanceNoticeExemptionDays,
        sandwichMode: parsedInput.sandwichMode,
        approvalMode: parsedInput.approvalMode,
        finalApprovalAuthority: parsedInput.finalApprovalAuthority
      },
      create: {
        tenantId: parsedInput.tenantId,
        paidLeavesPerMonth: parsedInput.paidLeavesPerMonth,
        accrualEnabled: parsedInput.accrualEnabled,
        accrualStartsAfterProbation: parsedInput.accrualStartsAfterProbation,
        accrualYearStartMonth: parsedInput.accrualYearStartMonth,
        accrualYearStartDay: parsedInput.accrualYearStartDay,
        carryForwardEnabled: parsedInput.carryForwardEnabled,
        carryForwardLimit: parsedInput.carryForwardEnabled
          ? parsedInput.carryForwardLimit
          : null,
        yearlyBalanceCap: parsedInput.yearlyBalanceCap,
        probationLeaveAllowed: parsedInput.probationLeaveAllowed,
        paidLeaveDuringProbation: parsedInput.paidLeaveDuringProbation,
        minimumServiceDaysBeforeLeave: parsedInput.minimumServiceDaysBeforeLeave,
        allowLossOfPay: parsedInput.allowLossOfPay,
        warnWhenLopApplies: parsedInput.warnWhenLopApplies,
        blockRequestWhenBalanceZero: parsedInput.blockRequestWhenBalanceZero,
        excludeWeekends: parsedInput.excludeWeekends,
        excludeHolidays: parsedInput.excludeHolidays,
        autoCalculateDays: parsedInput.autoCalculateDays,
        sandwichRuleEnabled: parsedInput.sandwichRuleEnabled,
        sandwichAppliesToWeekends: parsedInput.sandwichAppliesToWeekends,
        sandwichAppliesToHolidays: parsedInput.sandwichAppliesToHolidays,
        sandwichAdvanceNoticeExemptionDays:
          parsedInput.sandwichAdvanceNoticeExemptionDays,
        sandwichMode: parsedInput.sandwichMode,
        approvalMode: parsedInput.approvalMode,
        finalApprovalAuthority: parsedInput.finalApprovalAuthority
      }
    });

    await tx.leavePolicyAccrualSlab.deleteMany({
      where: {
        tenantId: parsedInput.tenantId
      }
    });

    if (parsedInput.accrualSlabs.length > 0) {
      await tx.leavePolicyAccrualSlab.createMany({
        data: parsedInput.accrualSlabs.map((slab) => ({
          tenantId: parsedInput.tenantId,
          startDay: slab.startDay,
          endDay: slab.endDay,
          accrualAmount: slab.accrualAmount,
          sortOrder: slab.sortOrder,
          isActive: slab.isActive
        }))
      });
    }

    return updatedSettings;
  });

  logAuditEvent('Leave policy updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  return {
    ...formatLeavePolicy(settings),
    tenantId: parsedInput.tenantId,
    accrualSlabs: [...parsedInput.accrualSlabs]
      .sort((left, right) => left.sortOrder - right.sortOrder || left.startDay - right.startDay)
      .map(formatAccrualSlabConfig)
  };
};

export const listLeaveTypes = async (
  tenantId: string,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  await ensureTenantLeaveBuckets(prisma, tenantId);
  const leaveTypes = await prisma.leaveType.findMany({
    where: {
      tenantId
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }]
  });

  return {
    leaveTypes: leaveTypes.map((leaveType) =>
      formatLeaveType(leaveType as Parameters<typeof formatLeaveType>[0])
    ),
    seedLeaveTypes: leaveTypes.length === 0 ? getSeedLeaveTypes(tenantId) : []
  };
};

export const createLeaveType = async (
  input: z.input<typeof createLeaveTypeSchema>,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = createLeaveTypeSchema.parse(input);
  const normalizedCode = normalizeCode(parsedInput.code);
  assertLeaveTypeRuleBounds(parsedInput);
  const bucketId = await resolveLeaveTypeBucketId(prisma, {
    tenantId: parsedInput.tenantId,
    bucketId: parsedInput.bucketId,
    isPaid: parsedInput.isPaid,
    countsTowardBalance: parsedInput.countsTowardBalance
  });

  await ensureUniqueLeaveType({
    tenantId: parsedInput.tenantId,
    name: parsedInput.name,
    code: normalizedCode
  });

  const leaveType = await prisma.leaveType.create({
    data: {
      tenantId: parsedInput.tenantId,
      bucketId,
      name: parsedInput.name,
      code: normalizedCode,
      description: parsedInput.description ?? null,
      status: parsedInput.status,
      isPaid: parsedInput.isPaid,
      countsTowardBalance: parsedInput.countsTowardBalance,
      defaultColor: parsedInput.defaultColor ?? null,
      yearlyAllocatedDays: parsedInput.yearlyAllocatedDays,
      minDaysPerRequest: parsedInput.minDaysPerRequest,
      maxDaysPerRequest: parsedInput.maxDaysPerRequest,
      minimumAdvanceNoticeDays: parsedInput.minimumAdvanceNoticeDays
    } as unknown as Prisma.LeaveTypeUncheckedCreateInput
  });

  logAuditEvent('Leave type created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveTypeId: leaveType.id
  });

  return formatLeaveType(leaveType as Parameters<typeof formatLeaveType>[0]);
};

export const updateLeaveType = async (
  input: z.input<typeof updateLeaveTypeSchema>,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updateLeaveTypeSchema.parse(input);

  const existingType = await prisma.leaveType.findFirst({
    where: {
      id: parsedInput.typeId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!existingType) {
    throw new NotFoundError('Leave type', parsedInput.typeId);
  }
  const existingTypeWithRules = existingType as typeof existingType & LeaveTypeRuleFields;

  const nextName = parsedInput.name ?? existingType.name;
  const nextCode =
    parsedInput.code === undefined
      ? existingType.code
      : normalizeCode(parsedInput.code);
  const nextIsPaid = parsedInput.isPaid ?? existingType.isPaid;
  const nextCountsTowardBalance =
    parsedInput.countsTowardBalance ?? existingType.countsTowardBalance;
  const nextBucketId = await resolveLeaveTypeBucketId(prisma, {
    tenantId: parsedInput.tenantId,
    bucketId:
      parsedInput.bucketId === undefined ? existingType.bucketId : parsedInput.bucketId,
    isPaid: nextIsPaid,
    countsTowardBalance: nextCountsTowardBalance
  });

  await ensureUniqueLeaveType({
    tenantId: parsedInput.tenantId,
    name: nextName,
    code: nextCode,
    typeId: existingType.id
  });
  assertLeaveTypeRuleBounds({
    minDaysPerRequest:
      parsedInput.minDaysPerRequest === undefined
        ? existingTypeWithRules.minDaysPerRequest?.toNumber() ?? null
        : parsedInput.minDaysPerRequest,
    maxDaysPerRequest:
      parsedInput.maxDaysPerRequest === undefined
        ? existingTypeWithRules.maxDaysPerRequest?.toNumber() ?? null
        : parsedInput.maxDaysPerRequest,
    yearlyAllocatedDays:
      parsedInput.yearlyAllocatedDays === undefined
        ? existingTypeWithRules.yearlyAllocatedDays?.toNumber() ?? null
        : parsedInput.yearlyAllocatedDays
  });

  const updatedType = await prisma.$transaction(async (tx) => {
    const nextType = await tx.leaveType.update({
      where: {
        id: existingType.id
      },
      data: {
        name: nextName,
        code: nextCode,
        bucketId: nextBucketId,
        description:
          parsedInput.description === undefined
            ? existingType.description
            : parsedInput.description ?? null,
        status: parsedInput.status ?? existingType.status,
        isPaid: nextIsPaid,
        countsTowardBalance: nextCountsTowardBalance,
        defaultColor:
          parsedInput.defaultColor === undefined
            ? existingTypeWithRules.defaultColor
            : parsedInput.defaultColor ?? null,
        yearlyAllocatedDays:
          parsedInput.yearlyAllocatedDays === undefined
            ? existingTypeWithRules.yearlyAllocatedDays
            : parsedInput.yearlyAllocatedDays,
        minDaysPerRequest:
          parsedInput.minDaysPerRequest === undefined
            ? existingTypeWithRules.minDaysPerRequest
            : parsedInput.minDaysPerRequest,
        maxDaysPerRequest:
          parsedInput.maxDaysPerRequest === undefined
            ? existingTypeWithRules.maxDaysPerRequest
            : parsedInput.maxDaysPerRequest,
        minimumAdvanceNoticeDays:
          parsedInput.minimumAdvanceNoticeDays === undefined
            ? existingTypeWithRules.minimumAdvanceNoticeDays
            : parsedInput.minimumAdvanceNoticeDays
      } as unknown as Prisma.LeaveTypeUncheckedUpdateInput
    });

    if (nextName !== existingType.name) {
      await tx.leaveRequest.updateMany({
        where: {
          tenantId: parsedInput.tenantId,
          leaveTypeId: existingType.id
        },
        data: {
          leaveType: nextName
        }
      });
    }

    return nextType;
  });

  logAuditEvent('Leave type updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveTypeId: existingType.id
  });

  return formatLeaveType(updatedType as Parameters<typeof formatLeaveType>[0]);
};

export const leaveSettingsUtils = {
  leavePolicyDefaults,
  leaveTypeSeedDefaults,
  assertApprovalCombination
};

export {
  createLeaveBucket,
  listLeaveBuckets,
  updateLeaveBucket
};

export const runTenantAccrualRefresh = async (
  tenantId: string,
  ctx: LeaveSettingsContext,
  asOfDate = new Date(),
  accrualMonthKey?: string
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  if (Number.isNaN(asOfDate.getTime())) {
    throw new ValidationError('asOfDate must be valid');
  }

  const policy = await getEffectiveLeavePolicy(tenantId);
  const employees = await prisma.employee.findMany({
    where: {
      tenantId,
      employeeStatus: { in: ['active', 'probation'] },
      employmentStatus: 'active'
    },
    select: {
      id: true
    },
    orderBy: [{ createdAt: 'asc' }]
  });

  for (const employee of employees) {
    await prisma.$transaction((tx) =>
      refreshEmployeeLeaveBalanceSnapshot(tx, tenantId, employee.id, asOfDate, policy, {
        allowHistoricalBackfill: true,
        targetAccrualMonthKey: accrualMonthKey
      })
    );
  }

  logAuditEvent('Tenant accrual run executed manually', {
    actorUserId: ctx.userId,
    tenantId,
    asOfDate: asOfDate.toISOString(),
    accrualMonthKey: accrualMonthKey ?? null,
    employeeCount: employees.length
  });

  return {
    tenantId,
    asOfDate: asOfDate.toISOString(),
    processedEmployees: employees.length
  };
};

const parseAccrualMonthKey = (accrualMonthKey: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(accrualMonthKey);
  const year = match ? Number(match[1]) : NaN;
  const month = match ? Number(match[2]) : NaN;
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ValidationError('accrualMonthKey must use YYYY-MM format');
  }
  return { year, month };
};

export const previewTenantAccrualRefresh = async (
  tenantId: string,
  ctx: LeaveSettingsContext,
  accrualMonthKey: string,
  asOfDate = new Date()
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const { year, month } = parseAccrualMonthKey(accrualMonthKey);
  const policy = await getEffectiveLeavePolicy(tenantId);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const postingDate = new Date(Date.UTC(year, month - 1, Math.min(policy.accrualYearStartDay, daysInMonth)));

  const [employees, buckets, existingRuns] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, employmentStatus: 'active' },
      select: { id: true, displayName: true, employeeCode: true, employeeStatus: true, employmentStatus: true, actualConfirmationDate: true },
      orderBy: { displayName: 'asc' }
    }),
    prisma.leaveBucket.findMany({
      where: { tenantId, status: 'active' },
      select: { id: true, name: true, code: true, creditFrequency: true, creditCount: true }
    }),
    prisma.leaveAccrualRun.findMany({
      where: { tenantId, accrualMonthKey },
      select: { employeeId: true, bucketId: true }
    })
  ]);

  const existing = new Set(existingRuns.map((run) => `${run.employeeId}:${run.bucketId ?? 'none'}`));
  const monthOffset = (year - (month < policy.accrualYearStartMonth ? year - 1 : year)) * 12 + month - policy.accrualYearStartMonth;
  const bucketDue = (frequency: string) => {
    const step = frequency === 'quarterly' ? 3 : frequency === 'yearly' ? 12 : 1;
    return frequency !== 'none' && monthOffset >= 0 && monthOffset % step === 0;
  };
  const eligibleDate = (confirmationDate: Date | null) => {
    if (!confirmationDate) return null;
    const start = new Date(Date.UTC(confirmationDate.getUTCFullYear(), confirmationDate.getUTCMonth(), 1));
    return policy.accrualStartsAfterProbation && confirmationDate.getUTCDate() !== 1
      ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
      : start;
  };

  const rows = employees.map((employee) => {
    let reason: string | null = null;
    const employeeEligibleDate = eligibleDate(employee.actualConfirmationDate);
    if (employee.employeeStatus !== 'active' && employee.employeeStatus !== 'probation') reason = 'Employee status is not eligible';
    else if (!policy.accrualEnabled) reason = 'Accrual is disabled';
    else if (!employeeEligibleDate || postingDate < employeeEligibleDate || postingDate > asOfDate) reason = postingDate > asOfDate ? 'Selected accrual date is in the future' : 'Probation is not complete for this accrual month';
    const pendingBuckets = reason ? [] : buckets.filter((bucket) => bucketDue(bucket.creditFrequency) && !existing.has(`${employee.id}:${bucket.id}`));
    const bucketAmounts = Object.fromEntries(pendingBuckets.map((bucket) => [bucket.id, Number(bucket.creditCount)]));
    const amount = Object.values(bucketAmounts).reduce((total, value) => total + value, 0);
    const status = reason ? 'not_applicable' : amount > 0 ? 'pending' : 'processed';
    return { ...employee, status, reason: reason ?? (status === 'processed' ? 'Accrual already processed for this month' : null), amount, bucketAmounts };
  });

  return {
    accrualMonthKey,
    postingDate: postingDate.toISOString(),
    buckets: buckets.map((bucket) => ({ id: bucket.id, name: bucket.name, code: bucket.code })),
    rows,
    eligibleCount: rows.filter((row) => row.status !== 'not_applicable').length,
    pendingCount: rows.filter((row) => row.status === 'pending').length,
    excludedCount: rows.filter((row) => row.status === 'not_applicable').length
  };
};

export const getTenantAccrualHistory = async (
  tenantId: string,
  ctx: LeaveSettingsContext,
  limit = 24
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const policy = await getEffectiveLeavePolicy(tenantId);
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const financialYearStartYear = currentMonth >= policy.accrualYearStartMonth
    ? currentYear
    : currentYear - 1;
  const financialYearEndYear = financialYearStartYear + 1;
  const startMonthKey = `${financialYearStartYear}-${String(policy.accrualYearStartMonth).padStart(2, '0')}`;
  const endMonthKey = `${financialYearEndYear}-${String(policy.accrualYearStartMonth).padStart(2, '0')}`;

  const summaries = await prisma.leaveAccrualRun.groupBy({
    by: ['accrualMonthKey'],
    where: {
      tenantId,
      accrualMonthKey: { gte: startMonthKey, lt: endMonthKey }
    },
    _count: { _all: true },
    _sum: { amount: true },
    orderBy: { accrualMonthKey: 'desc' },
    take: Math.max(1, Math.min(limit, 60))
  });

  return {
    financialYear: `${financialYearStartYear}-${String(financialYearEndYear).slice(-2)}`,
    startMonthKey,
    endMonthKey,
    months: summaries.map((summary) => ({
      accrualMonthKey: summary.accrualMonthKey,
      accrualCount: summary._count._all,
      totalAmount: Number(summary._sum.amount ?? 0)
    }))
  };
};

export const getTenantAccrualMonthDetails = async (
  tenantId: string,
  ctx: LeaveSettingsContext,
  accrualMonthKey: string
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  parseAccrualMonthKey(accrualMonthKey);

  const runs = await prisma.leaveAccrualRun.findMany({
    where: { tenantId, accrualMonthKey },
    orderBy: { processedAt: 'desc' },
    select: {
      amount: true,
      status: true,
      processedAt: true,
      employee: { select: { id: true, displayName: true, employeeCode: true } },
      bucket: { select: { name: true, code: true } }
    }
  });

  return {
    accrualMonthKey,
    rows: runs.map((run) => ({
      employeeId: run.employee.id,
      displayName: run.employee.displayName,
      employeeCode: run.employee.employeeCode,
      bucketName: run.bucket?.name ?? 'Leave',
      bucketCode: run.bucket?.code ?? '-',
      amount: Number(run.amount),
      status: run.status,
      processedAt: run.processedAt.toISOString()
    }))
  };
};

export const runEmployeeAccrualForMonth = async (
  tenantId: string,
  ctx: LeaveSettingsContext,
  employeeId: string,
  accrualMonthKey: string,
  asOfDate = new Date()
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const policy = await getEffectiveLeavePolicy(tenantId);
  const employee = await prisma.employee.findFirst({ where: { id: employeeId, tenantId }, select: { employeeStatus: true, employmentStatus: true } });
  if (!employee) throw new NotFoundError('Employee', employeeId);
  if (!['active', 'probation'].includes(employee.employeeStatus) || employee.employmentStatus !== 'active') throw new ValidationError('Employee is not eligible for accrual');
  return prisma.$transaction(async (tx) => {
    await refreshEmployeeLeaveBalanceSnapshot(tx, tenantId, employeeId, asOfDate, policy, { allowHistoricalBackfill: true, targetAccrualMonthKey: accrualMonthKey });
    const runs = await tx.leaveAccrualRun.findMany({ where: { tenantId, employeeId, accrualMonthKey } });
    return { employeeId, runs: runs.map((run) => ({ id: run.id, amount: Number(run.amount), status: run.status })) };
  });
};

export const getEffectiveLeavePolicy = async (tenantId: string) => {
  const [policy, accrualSlabs] = await Promise.all([
    prisma.leavePolicySettings.findUnique({
      where: {
        tenantId
      }
    }),
    prisma.leavePolicyAccrualSlab.findMany({
      where: {
        tenantId,
        isActive: true
      },
      orderBy: [{ sortOrder: 'asc' }, { startDay: 'asc' }]
    })
  ]);

  return {
    ...formatLeavePolicy(policy),
    tenantId,
    accrualSlabs: accrualSlabs.map(formatAccrualSlabConfig)
  };
};
