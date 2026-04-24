import { LeaveRequestStatus, LeaveTypeStatus } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { resolveHolidayForDepartment } from '@/modules/holidays';
import { leaveSettingsUtils } from '@/modules/leave-settings/leave-settings.service';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type LeaveContext = TenantScopedSession | PlatformAdminSession;
type LeavePolicySummary = {
  paidLeavesPerMonth: number;
  accrualEnabled: boolean;
  accrualStartsAfterProbation: boolean;
  carryForwardEnabled: boolean;
  carryForwardLimit: number | null;
  yearlyBalanceCap: number | null;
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
  sandwichMode: 'warning_only' | 'count_as_leave';
  approvalMode: 'manager_only' | 'hr_only' | 'manager_then_hr' | 'manager_and_hr_parallel';
  finalApprovalAuthority: 'manager' | 'hr' | 'both';
};
type ActiveLeaveType = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
};
type EmployeeLeaveWorkspace = {
  policy: LeavePolicySummary;
  leaveTypes: ActiveLeaveType[];
  employeeContext: {
    employeeId: string;
    employeeStatus: string;
    joinDateKey: string | null;
    serviceDays: number | null;
    isOnProbation: boolean;
  };
  guidance: {
    approvalFlow: string;
    lopPolicy: string;
  };
};

const submitLeaveRequestSchema = z.object({
  tenantId: z.string().min(1),
  leaveType: z.string().trim().min(2).max(80),
  startDate: z.string().trim().min(10),
  endDate: z.string().trim().min(10),
  reason: z.string().trim().max(500).optional().nullable()
});

const listTenantLeaveRequestsSchema = z.object({
  tenantId: z.string().min(1),
  status: z.nativeEnum(LeaveRequestStatus).optional(),
  employeeId: z.string().min(1).optional()
});

const reviewLeaveRequestSchema = z.object({
  requestId: z.string().min(1),
  tenantId: z.string().min(1),
  status: z.enum(['approved', 'declined']),
  reviewReason: z.string().trim().max(500).optional().nullable()
});
const previewLeaveRequestSchema = submitLeaveRequestSchema;

const ensureTenantScope = (tenantId: string, ctx: LeaveContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Leave request');
  }
};

const ensureTenantAdmin = (ctx: LeaveContext) => {
  if (ctx.scope === 'platform') {
    return;
  }

  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for leave review');
  }
};

const ensureEmployeeSession = (ctx: LeaveContext): TenantScopedSession => {
  if (ctx.scope !== 'tenant' || ctx.role !== 'employee') {
    throw new ForbiddenError('Employee session required for leave submission');
  }

  return ctx;
};

const ensureEmployeeOrTenantAdminSession = (ctx: LeaveContext) => {
  if (ctx.scope !== 'tenant') {
    throw new ForbiddenError('Tenant session required for this leave action');
  }

  if (ctx.role !== 'employee' && ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Employee or tenant admin session required for this leave action');
  }

  return ctx;
};

const normalizeBusinessDateInput = (value: string) => {
  const trimmed = value.trim().slice(0, 10);
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Leave date must be valid');
  }

  return {
    key: trimmed,
    date: parsed
  };
};

const formatLeaveRequest = (request: {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveType: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
  status: LeaveRequestStatus;
  reviewReason: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee?: {
    id: string;
    displayName: string;
    email: string;
  } | null;
  reviewedByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
}) => ({
  id: request.id,
  tenantId: request.tenantId,
  employeeId: request.employeeId,
  leaveType: request.leaveType,
  startDate: request.startDate.toISOString(),
  startDateKey: request.startDate.toISOString().slice(0, 10),
  endDate: request.endDate.toISOString(),
  endDateKey: request.endDate.toISOString().slice(0, 10),
  reason: request.reason,
  status: request.status,
  reviewReason: request.reviewReason,
  reviewedAt: request.reviewedAt?.toISOString() ?? null,
  createdAt: request.createdAt.toISOString(),
  updatedAt: request.updatedAt.toISOString(),
  employee: request.employee
    ? {
        id: request.employee.id,
        displayName: request.employee.displayName,
        email: request.employee.email
      }
    : null,
  reviewedBy: request.reviewedByMembership
    ? {
        membershipId: request.reviewedByMembership.id,
        displayName: request.reviewedByMembership.user.displayName,
        email: request.reviewedByMembership.user.email
      }
    : null
});

const getEmployeeForSession = async (session: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true,
      tenantId: true,
      employmentStatus: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Terminated employees cannot submit leave requests');
  }

  return employee;
};

const getTenantDefaultTimezone = async (tenantId: string) =>
  (
    await prisma.tenantSettings.findUnique({
      where: {
        tenantId
      },
      select: {
        defaultTimezone: true
      }
    })
  )?.defaultTimezone ?? 'Asia/Calcutta';

const formatLeavePolicySummary = (
  policy:
    | {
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
        sandwichMode: 'warning_only' | 'count_as_leave';
        approvalMode: 'manager_only' | 'hr_only' | 'manager_then_hr' | 'manager_and_hr_parallel';
        finalApprovalAuthority: string;
      }
    | null
): LeavePolicySummary => ({
  paidLeavesPerMonth:
    policy?.paidLeavesPerMonth.toNumber() ?? leaveSettingsUtils.leavePolicyDefaults.paidLeavesPerMonth,
  accrualEnabled: policy?.accrualEnabled ?? leaveSettingsUtils.leavePolicyDefaults.accrualEnabled,
  accrualStartsAfterProbation:
    policy?.accrualStartsAfterProbation ??
    leaveSettingsUtils.leavePolicyDefaults.accrualStartsAfterProbation,
  carryForwardEnabled:
    policy?.carryForwardEnabled ?? leaveSettingsUtils.leavePolicyDefaults.carryForwardEnabled,
  carryForwardLimit:
    policy?.carryForwardLimit?.toNumber() ?? leaveSettingsUtils.leavePolicyDefaults.carryForwardLimit,
  yearlyBalanceCap:
    policy?.yearlyBalanceCap?.toNumber() ?? leaveSettingsUtils.leavePolicyDefaults.yearlyBalanceCap,
  probationLeaveAllowed:
    policy?.probationLeaveAllowed ?? leaveSettingsUtils.leavePolicyDefaults.probationLeaveAllowed,
  paidLeaveDuringProbation:
    policy?.paidLeaveDuringProbation ??
    leaveSettingsUtils.leavePolicyDefaults.paidLeaveDuringProbation,
  minimumServiceDaysBeforeLeave:
    policy?.minimumServiceDaysBeforeLeave ??
    leaveSettingsUtils.leavePolicyDefaults.minimumServiceDaysBeforeLeave,
  allowLossOfPay:
    policy?.allowLossOfPay ?? leaveSettingsUtils.leavePolicyDefaults.allowLossOfPay,
  warnWhenLopApplies:
    policy?.warnWhenLopApplies ?? leaveSettingsUtils.leavePolicyDefaults.warnWhenLopApplies,
  blockRequestWhenBalanceZero:
    policy?.blockRequestWhenBalanceZero ??
    leaveSettingsUtils.leavePolicyDefaults.blockRequestWhenBalanceZero,
  excludeWeekends:
    policy?.excludeWeekends ?? leaveSettingsUtils.leavePolicyDefaults.excludeWeekends,
  excludeHolidays:
    policy?.excludeHolidays ?? leaveSettingsUtils.leavePolicyDefaults.excludeHolidays,
  autoCalculateDays:
    policy?.autoCalculateDays ?? leaveSettingsUtils.leavePolicyDefaults.autoCalculateDays,
  sandwichRuleEnabled:
    policy?.sandwichRuleEnabled ?? leaveSettingsUtils.leavePolicyDefaults.sandwichRuleEnabled,
  sandwichAppliesToWeekends:
    policy?.sandwichAppliesToWeekends ??
    leaveSettingsUtils.leavePolicyDefaults.sandwichAppliesToWeekends,
  sandwichAppliesToHolidays:
    policy?.sandwichAppliesToHolidays ??
    leaveSettingsUtils.leavePolicyDefaults.sandwichAppliesToHolidays,
  sandwichAdvanceNoticeExemptionDays:
    policy?.sandwichAdvanceNoticeExemptionDays ??
    leaveSettingsUtils.leavePolicyDefaults.sandwichAdvanceNoticeExemptionDays,
  sandwichMode: policy?.sandwichMode ?? leaveSettingsUtils.leavePolicyDefaults.sandwichMode,
  approvalMode: policy?.approvalMode ?? leaveSettingsUtils.leavePolicyDefaults.approvalMode,
  finalApprovalAuthority:
    (policy?.finalApprovalAuthority as LeavePolicySummary['finalApprovalAuthority']) ??
    leaveSettingsUtils.leavePolicyDefaults.finalApprovalAuthority
});

const formatActiveLeaveType = (leaveType: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
}): ActiveLeaveType => ({
  id: leaveType.id,
  code: leaveType.code,
  name: leaveType.name,
  description: leaveType.description,
  isPaid: leaveType.isPaid,
  countsTowardBalance: leaveType.countsTowardBalance,
  defaultColor: leaveType.defaultColor
});

const getEffectiveLeavePolicy = async (tenantId: string) =>
  formatLeavePolicySummary(
    await prisma.leavePolicySettings.findUnique({
      where: {
        tenantId
      }
    })
  );

const getActiveLeaveTypes = async (tenantId: string) =>
  (
    await prisma.leaveType.findMany({
      where: {
        tenantId,
        status: LeaveTypeStatus.active
      },
      orderBy: [{ name: 'asc' }]
    })
  ).map(formatActiveLeaveType);

const getApprovalFlowLabel = (policy: LeavePolicySummary) => {
  switch (policy.approvalMode) {
    case 'manager_only':
      return 'Reporting manager approval only';
    case 'hr_only':
      return 'HR approval only';
    case 'manager_then_hr':
      return 'Reporting manager first, then HR';
    default:
      return 'Reporting manager and HR review in parallel';
  }
};

const getLopPolicyLabel = (policy: LeavePolicySummary) => {
  if (policy.blockRequestWhenBalanceZero) {
    return 'Requests can be blocked when paid leave balance reaches zero.';
  }

  if (policy.allowLossOfPay) {
    return policy.warnWhenLopApplies
      ? 'Loss of Pay is allowed and the employee should see a warning when it applies.'
      : 'Loss of Pay is allowed when paid balance is exhausted.';
  }

  return 'Loss of Pay fallback is disabled in this tenant policy.';
};

const getDateKeysBetween = (startDate: Date, endDate: Date) => {
  const dates: { key: string; date: Date }[] = [];
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    dates.push({
      key: cursor.toISOString().slice(0, 10),
      date: new Date(cursor)
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
};

const getServiceDays = (joinDate: Date | null, startDate: Date) => {
  if (!joinDate) {
    return null;
  }

  const diffMs = startDate.getTime() - joinDate.getTime();
  return Math.floor(diffMs / 86_400_000);
};

const isWeekendDate = (date: Date) => {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
};

const findMatchingLeaveType = (
  leaveTypes: ActiveLeaveType[],
  requestedValue: string
) => {
  const normalized = requestedValue.trim().toLowerCase();
  return (
    leaveTypes.find((leaveType) => leaveType.code.toLowerCase() === normalized) ??
    leaveTypes.find((leaveType) => leaveType.name.toLowerCase() === normalized)
  );
};

const buildEmployeeLeaveWorkspace = async (
  tenantId: string,
  session: TenantScopedSession
): Promise<EmployeeLeaveWorkspace> => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true,
      employeeStatus: true,
      joinDate: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  const [policy, leaveTypes] = await Promise.all([
    getEffectiveLeavePolicy(tenantId),
    getActiveLeaveTypes(tenantId)
  ]);

  return {
    policy,
    leaveTypes,
    employeeContext: {
      employeeId: employee.id,
      employeeStatus: employee.employeeStatus,
      joinDateKey: employee.joinDate?.toISOString().slice(0, 10) ?? null,
      serviceDays: employee.joinDate ? getServiceDays(employee.joinDate, new Date()) : null,
      isOnProbation: employee.employeeStatus === 'probation'
    },
    guidance: {
      approvalFlow: getApprovalFlowLabel(policy),
      lopPolicy: getLopPolicyLabel(policy)
    }
  };
};

const evaluateLeaveRequest = async (
  parsedInput: z.infer<typeof previewLeaveRequestSchema>,
  session: TenantScopedSession
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      membershipId: session.membershipId
    },
    select: {
      id: true,
      employmentStatus: true,
      employeeStatus: true,
      joinDate: true,
      departmentId: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Terminated employees cannot submit leave requests');
  }

  const [policy, leaveTypes, tenantTimezone] = await Promise.all([
    getEffectiveLeavePolicy(parsedInput.tenantId),
    getActiveLeaveTypes(parsedInput.tenantId),
    getTenantDefaultTimezone(parsedInput.tenantId)
  ]);

  const leaveType = findMatchingLeaveType(leaveTypes, parsedInput.leaveType);

  if (!leaveType) {
    throw new ValidationError('Select an active leave type from tenant settings');
  }

  const { date: startDate, key: startDateKey } = normalizeBusinessDateInput(parsedInput.startDate);
  const { date: endDate, key: endDateKey } = normalizeBusinessDateInput(parsedInput.endDate);

  if (startDateKey > endDateKey) {
    throw new ValidationError('Start date must be on or before end date');
  }

  const dateRange = getDateKeysBetween(startDate, endDate);
  const holidayEntries = await Promise.all(
    dateRange.map(async ({ date, key }) => {
      const holiday = await resolveHolidayForDepartment(employee.departmentId, date, {
        tenantId: parsedInput.tenantId,
        timeZone: tenantTimezone
      });
      return {
        key,
        date,
        holiday
      };
    })
  );

  const serviceDays = getServiceDays(employee.joinDate, startDate);
  const isOnProbation = employee.employeeStatus === 'probation';
  const requestLeadDays = Math.max(
    0,
    Math.floor((startDate.getTime() - Date.now()) / 86_400_000)
  );

  const weekendExcludedDays = holidayEntries.filter(
    ({ date }) => policy.excludeWeekends && isWeekendDate(date)
  );
  const holidayExcludedDays = holidayEntries.filter(
    ({ holiday }) => policy.excludeHolidays && Boolean(holiday)
  );
  const standardIncludedDays = holidayEntries.filter(({ date, holiday }) => {
    if (policy.excludeWeekends && isWeekendDate(date)) {
      return false;
    }

    if (policy.excludeHolidays && holiday) {
      return false;
    }

    return true;
  });

  let sandwichDays = 0;
  let sandwichWarning = false;
  if (
    policy.sandwichRuleEnabled &&
    requestLeadDays < policy.sandwichAdvanceNoticeExemptionDays &&
    standardIncludedDays.length >= 2
  ) {
    const firstIncludedKey = standardIncludedDays[0]?.key ?? null;
    const lastIncludedKey = standardIncludedDays[standardIncludedDays.length - 1]?.key ?? null;

    sandwichDays = holidayEntries.filter(({ key, date, holiday }) => {
      if (!firstIncludedKey || !lastIncludedKey || key <= firstIncludedKey || key >= lastIncludedKey) {
        return false;
      }

      if (policy.sandwichAppliesToWeekends && isWeekendDate(date)) {
        return true;
      }

      if (policy.sandwichAppliesToHolidays && holiday) {
        return true;
      }

      return false;
    }).length;

    sandwichWarning = sandwichDays > 0;
  }

  const warnings: string[] = [];
  const blocks: string[] = [];

  if (isOnProbation && !policy.probationLeaveAllowed) {
    blocks.push('Leave cannot be requested during probation under the current tenant policy.');
  }

  if (
    isOnProbation &&
    leaveType.isPaid &&
    !policy.paidLeaveDuringProbation
  ) {
    blocks.push('Paid leave is not allowed during probation for this tenant policy.');
  }

  if (
    serviceDays !== null &&
    serviceDays < policy.minimumServiceDaysBeforeLeave
  ) {
    blocks.push(
      `Leave can be requested only after ${policy.minimumServiceDaysBeforeLeave} service days.`
    );
  }

  if (
    policy.sandwichRuleEnabled &&
    requestLeadDays >= policy.sandwichAdvanceNoticeExemptionDays &&
    sandwichDays > 0
  ) {
    warnings.push(
      `Sandwich rule is skipped because this request is being applied ${policy.sandwichAdvanceNoticeExemptionDays} or more days in advance.`
    );
  } else if (sandwichWarning) {
    warnings.push(
      policy.sandwichMode === 'count_as_leave'
        ? `${sandwichDays} non-working day${sandwichDays === 1 ? '' : 's'} will also count because of the sandwich rule.`
        : `${sandwichDays} non-working day${sandwichDays === 1 ? '' : 's'} fall inside a sandwich pattern.`
    );
  }

  if (!policy.autoCalculateDays) {
    warnings.push('Auto-calculation is disabled in settings, but this v1 screen still previews the day count for clarity.');
  }

  if (policy.allowLossOfPay && policy.warnWhenLopApplies) {
    warnings.push('Loss of Pay can apply when paid balance is exhausted, subject to balance rules.');
  }

  const countedLeaveDays =
    standardIncludedDays.length +
    (policy.sandwichMode === 'count_as_leave' ? sandwichDays : 0);

  return {
    employee,
    leaveType,
    policy,
    tenantTimezone,
    preview: {
      startDateKey,
      endDateKey,
      totalCalendarDays: holidayEntries.length,
      countedLeaveDays,
      excludedWeekendDays: weekendExcludedDays.length,
      excludedHolidayDays: holidayExcludedDays.length,
      sandwichDays:
        policy.sandwichMode === 'count_as_leave' && sandwichWarning ? sandwichDays : 0,
      requestLeadDays,
      warnings,
      blocks,
      approvalFlow: getApprovalFlowLabel(policy),
      holidayNames: holidayEntries
        .filter(({ holiday }) => Boolean(holiday))
        .map(({ holiday, key }) => `${key} - ${holiday?.name}`),
      leaveType
    }
  };
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'leave',
    auditEvent: true,
    message,
    ...payload
  });
};

export const submitLeaveRequest = async (
  input: z.input<typeof submitLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = submitLeaveRequestSchema.parse(input);
  const { employee, leaveType, preview, tenantTimezone } = await evaluateLeaveRequest(
    parsedInput,
    session
  );

  if (preview.blocks.length > 0) {
    throw new ValidationError(preview.blocks[0] ?? 'Leave request is blocked by current policy');
  }

  const { date: startDate } = normalizeBusinessDateInput(parsedInput.startDate);
  const { date: endDate } = normalizeBusinessDateInput(parsedInput.endDate);

  const request = await prisma.leaveRequest.create({
    data: {
      tenantId: parsedInput.tenantId,
      employeeId: employee.id,
      leaveType: leaveType.name,
      startDate,
      endDate,
      reason: parsedInput.reason?.trim() || null
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  logAuditEvent('Leave request submitted', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: employee.id,
    leaveRequestId: request.id,
    tenantTimezone
  });

  return formatLeaveRequest(request);
};

export const listEmployeeLeaveRequests = async (
  tenantId: string,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(tenantId, ctx);
  const employee = await getEmployeeForSession(session);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      employeeId: employee.id
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    },
    orderBy: [{ createdAt: 'desc' }, { startDate: 'desc' }]
  });

  return requests.map(formatLeaveRequest);
};

export const getEmployeeLeaveWorkspaceState = async (
  tenantId: string,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(tenantId, ctx);

  return buildEmployeeLeaveWorkspace(tenantId, session);
};

export const previewEmployeeLeaveRequest = async (
  input: z.input<typeof previewLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = previewLeaveRequestSchema.parse(input);

  return (await evaluateLeaveRequest(parsedInput, session)).preview;
};

export const listTenantLeaveRequests = async (
  input: z.input<typeof listTenantLeaveRequestsSchema>,
  ctx: LeaveContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = listTenantLeaveRequestsSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId: parsedInput.tenantId,
      status: parsedInput.status,
      employeeId: parsedInput.employeeId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }]
  });

  return requests.map(formatLeaveRequest);
};

export const reviewLeaveRequest = async (
  input: z.input<typeof reviewLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = reviewLeaveRequestSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: parsedInput.requestId,
      tenantId: parsedInput.tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  if (!request) {
    throw new NotFoundError('Leave request', parsedInput.requestId);
  }

  if (request.status !== 'pending') {
    throw new ConflictError('Only pending leave requests can be reviewed');
  }

  if (ctx.scope !== 'platform' && !ctx.membershipId) {
    throw new ForbiddenError('Reviewer membership is required');
  }

  const updatedRequest = await prisma.leaveRequest.update({
    where: {
      id: request.id
    },
    data: {
      status: parsedInput.status,
      reviewReason: parsedInput.reviewReason?.trim() || null,
      reviewedAt: new Date(),
      reviewedByMembershipId: ctx.scope === 'platform' ? null : ctx.membershipId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  logAuditEvent('Leave request reviewed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveRequestId: request.id,
    status: parsedInput.status
  });

  return formatLeaveRequest(updatedRequest);
};

export const cancelLeaveRequest = async (
  input: {
    requestId: string;
    tenantId: string;
  },
  ctx: LeaveContext
) => {
  const session = ensureEmployeeOrTenantAdminSession(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: input.requestId,
      tenantId: input.tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          membershipId: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  if (!request) {
    throw new NotFoundError('Leave request', input.requestId);
  }

  if (request.status !== 'pending') {
    throw new ConflictError('Only pending leave requests can be cancelled');
  }

  if (
    session.role === 'employee' &&
    request.employee?.membershipId !== session.membershipId
  ) {
    throw new ForbiddenError('Employees can cancel only their own leave requests');
  }

  const cancelledRequest = await prisma.leaveRequest.update({
    where: {
      id: request.id
    },
    data: {
      status: 'cancelled',
      reviewReason: request.reviewReason ?? 'Cancelled by employee',
      reviewedAt: new Date(),
      reviewedByMembershipId: session.membershipId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      },
      reviewedByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  logAuditEvent('Leave request cancelled', {
    actorUserId: ctx.userId,
    tenantId: input.tenantId,
    leaveRequestId: request.id
  });

  return formatLeaveRequest(cancelledRequest);
};

export const getEmployeePendingLeaveCount = async (
  tenantId: string,
  membershipId: string
) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId,
      membershipId
    },
    select: {
      id: true
    }
  });

  if (!employee) {
    return 0;
  }

  return prisma.leaveRequest.count({
    where: {
      tenantId,
      employeeId: employee.id,
      status: 'pending'
    }
  });
};
