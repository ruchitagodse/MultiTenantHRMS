import {
  LeaveApprovalMode,
  LeaveSandwichMode,
  LeaveTypeStatus
} from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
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

const upsertLeavePolicySchema = z.object({
  tenantId: z.string().min(1),
  paidLeavesPerMonth: decimalNumberSchema.max(31),
  accrualEnabled: z.boolean(),
  accrualStartsAfterProbation: z.boolean(),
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
    .default(leavePolicyDefaults.finalApprovalAuthority)
});

const createLeaveTypeSchema = z.object({
  tenantId: z.string().min(1),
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
    .nullable()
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
  name: string;
  code: string;
  description: string | null;
  status: LeaveTypeStatus;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: leaveType.id,
  tenantId: leaveType.tenantId,
  name: leaveType.name,
  code: leaveType.code,
  description: leaveType.description,
  status: leaveType.status,
  isPaid: leaveType.isPaid,
  countsTowardBalance: leaveType.countsTowardBalance,
  defaultColor: leaveType.defaultColor,
  createdAt: leaveType.createdAt.toISOString(),
  updatedAt: leaveType.updatedAt.toISOString()
});

const getSeedLeaveTypes = (tenantId: string) =>
  leaveTypeSeedDefaults.map((leaveType, index) => ({
    id: 'seed-' + String(index + 1),
    tenantId,
    ...leaveType,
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

  const [policy, leaveTypes] = await Promise.all([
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
    })
  ]);

  return {
    policy: {
      ...formatLeavePolicy(policy),
      tenantId
    },
    leaveTypes: leaveTypes.map(formatLeaveType),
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

  const settings = await prisma.leavePolicySettings.upsert({
    where: {
      tenantId: parsedInput.tenantId
    },
    update: {
      paidLeavesPerMonth: parsedInput.paidLeavesPerMonth,
      accrualEnabled: parsedInput.accrualEnabled,
      accrualStartsAfterProbation: parsedInput.accrualStartsAfterProbation,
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

  logAuditEvent('Leave policy updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId
  });

  return {
    ...formatLeavePolicy(settings),
    tenantId: parsedInput.tenantId
  };
};

export const listLeaveTypes = async (
  tenantId: string,
  ctx: LeaveSettingsContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(tenantId, ctx);

  const leaveTypes = await prisma.leaveType.findMany({
    where: {
      tenantId
    },
    orderBy: [{ status: 'asc' }, { name: 'asc' }]
  });

  return {
    leaveTypes: leaveTypes.map(formatLeaveType),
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

  await ensureUniqueLeaveType({
    tenantId: parsedInput.tenantId,
    name: parsedInput.name,
    code: normalizedCode
  });

  const leaveType = await prisma.leaveType.create({
    data: {
      tenantId: parsedInput.tenantId,
      name: parsedInput.name,
      code: normalizedCode,
      description: parsedInput.description ?? null,
      status: parsedInput.status,
      isPaid: parsedInput.isPaid,
      countsTowardBalance: parsedInput.countsTowardBalance,
      defaultColor: parsedInput.defaultColor ?? null
    }
  });

  logAuditEvent('Leave type created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveTypeId: leaveType.id
  });

  return formatLeaveType(leaveType);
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

  const nextName = parsedInput.name ?? existingType.name;
  const nextCode =
    parsedInput.code === undefined
      ? existingType.code
      : normalizeCode(parsedInput.code);

  await ensureUniqueLeaveType({
    tenantId: parsedInput.tenantId,
    name: nextName,
    code: nextCode,
    typeId: existingType.id
  });

  const updatedType = await prisma.leaveType.update({
    where: {
      id: existingType.id
    },
    data: {
      name: nextName,
      code: nextCode,
      description:
        parsedInput.description === undefined
          ? existingType.description
          : parsedInput.description ?? null,
      status: parsedInput.status ?? existingType.status,
      isPaid: parsedInput.isPaid ?? existingType.isPaid,
      countsTowardBalance:
        parsedInput.countsTowardBalance ?? existingType.countsTowardBalance,
      defaultColor:
        parsedInput.defaultColor === undefined
          ? existingType.defaultColor
          : parsedInput.defaultColor ?? null
    }
  });

  logAuditEvent('Leave type updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveTypeId: existingType.id
  });

  return formatLeaveType(updatedType);
};

export const leaveSettingsUtils = {
  leavePolicyDefaults,
  leaveTypeSeedDefaults,
  assertApprovalCombination
};

export const getEffectiveLeavePolicy = async (tenantId: string) => {
  const policy = await prisma.leavePolicySettings.findUnique({
    where: {
      tenantId
    }
  });

  return formatLeavePolicy(policy);
};
