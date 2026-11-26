import {
  EmailTemplateCategory,
  EmailTemplateVariant,
  LeaveCancellationSource,
  LeaveApprovalStageStatus,
  LeaveRequestAllocationStatus,
  LeaveRequestStatus,
  LeaveTypeStatus
} from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import { attendanceUtils } from '@/modules/attendance/attendance.service';
import { resolveHolidayForDepartment } from '@/modules/holidays';
import {
  buildLeaveAccountingPlan,
  createLeaveRequestAccounting,
  getEmployeeLeaveBucketBalanceSnapshot,
  getEmployeeLeaveBucketBalanceSnapshots,
  getPolicyLeaveYear,
  markLeaveRequestAccountingConsumed,
  refreshEmployeeLeaveBalanceSnapshot,
  releaseLeaveRequestAccounting,
  type LeaveBalanceSummary,
  type LeaveBucketBalanceSnapshot,
  type LeaveDayFractionPlacement
} from '@/modules/leave-balance/leave-balance.service';
import { ensureTenantLeaveBuckets } from '@/modules/leave-buckets/leave-buckets.service';
import { leaveSettingsUtils } from '@/modules/leave-settings/leave-settings.service';
import { resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import {
  notifyLeaveCancelled,
  notifyLeaveReviewed,
  notifyLeaveSubmitted
} from '@/modules/notifications';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { isNotificationChannelEnabled } from '@/modules/notification-preferences';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { withEmployeeReportRefresh } from '@/modules/attendance/attendance-report-flag';

type LeaveContext = TenantScopedSession | PlatformAdminSession;
type LeavePolicySummary = {
  accrualSlabs: Array<{
    startDay: number;
    endDay: number | null;
    accrualAmount: number;
    sortOrder: number;
    isActive: boolean;
  }>;
  paidLeavesPerMonth: number;
  accrualEnabled: boolean;
  accrualStartsAfterProbation: boolean;
  accrualYearStartMonth: number;
  accrualYearStartDay: number;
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
  bucketId: string | null;
  bucketCode: string | null;
  bucketName: string | null;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: number | null;
  yearlyUsedDays: number | null;
  yearlyRemainingDays: number | null;
  minDaysPerRequest: number | null;
  maxDaysPerRequest: number | null;
  minimumAdvanceNoticeDays: number | null;
};

type EmployeeLeaveBucketWorkspace = {
  bucketId: string;
  bucketCode: string;
  bucketName: string;
  availablePaid: number;
  carryForward: number;
  accrued: number;
  pendingReserved: number;
  approvedConsumed: number;
  released: number;
};

type EmployeeLeaveWorkspace = {
  todayDateKey: string;
  policy: LeavePolicySummary;
  leaveTypes: ActiveLeaveType[];
  balance: LeaveBalanceSummary;
  bucketBalances: EmployeeLeaveBucketWorkspace[];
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
type ApprovalStageSummary = {
  status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
  label: string;
  required: boolean;
  reviewReason: string | null;
  reviewedAt: string | null;
  reviewedBy: {
    membershipId: string;
    displayName: string;
    email: string;
  } | null;
};
type LeaveAccountingSummary = {
  totalDays: number;
  paidDays: number;
  lopDays: number;
  label: string;
};
type LeaveRequestEmployeeRecord = {
  id: string;
  tenantId: string;
  employeeStatus: string;
  employmentStatus: string;
  joinDate: Date | null;
  actualConfirmationDate: Date | null;
  departmentId: string | null;
  officeId: string | null;
  office: string | null;
};
type ManagerApprovalWorkspace = {
  todayDateKey: string;
  policy: Pick<
    LeavePolicySummary,
    'approvalMode' | 'finalApprovalAuthority'
  >;
  canManagerReview: boolean;
  actionLabel: string;
  summary: {
    directReportsCount: number;
    pendingCount: number;
    approvedCount: number;
    declinedCount: number;
    cancelledCount: number;
  };
  leaveRequests: ReturnType<typeof formatLeaveRequest>[];
};

const getApprovalStageLabel = (status: LeaveApprovalStageStatus) => {
  switch (status) {
    case 'not_required':
      return 'Not required';
    case 'waiting':
      return 'Waiting';
    case 'pending':
      return 'Pending';
    case 'approved':
      return 'Approved';
    case 'declined':
      return 'Declined';
  }
};

const submitLeaveRequestSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().trim().min(1).optional().nullable(),
  leaveType: z.string().trim().min(2).max(80),
  startDate: z.string().trim().min(10),
  endDate: z.string().trim().min(10),
  createdAt: z.string().trim().min(10).optional().nullable(),
  halfDayPlacement: z.enum(['none', 'start', 'end']).optional(),
  isBackdated: z.boolean().optional(),
  approveNow: z.boolean().optional(),
  reason: z.string().trim().max(500).optional().nullable()
}).superRefine((value, ctx) => {
  if (value.isBackdated && !value.createdAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['createdAt'],
      message: 'Applied date is required for backdated entries'
    });
  }
});

const listTenantLeaveRequestsSchema = z.object({
  tenantId: z.string().min(1),
  status: z.nativeEnum(LeaveRequestStatus).optional(),
  employeeId: z.string().min(1).optional(),
  search: z.string().trim().max(100).optional(),
  leaveType: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), {
    message: 'Page size must be 10, 25, or 50'
  }).default(25),
  sort: z.enum(['createdAt', 'startDate', 'status']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc')
});

const reviewLeaveRequestSchema = z.object({
  requestId: z.string().min(1),
  tenantId: z.string().min(1),
  status: z.enum(['approved', 'declined']),
  reviewReason: z.string().trim().max(500).optional().nullable()
});
const cancelLeaveRequestSchema = z.object({
  requestId: z.string().min(1),
  tenantId: z.string().min(1),
  reason: z.string().trim().max(500).optional().nullable()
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

const ensureTenantSession = (ctx: LeaveContext) => {
  if (ctx.scope !== 'tenant') {
    throw new ForbiddenError('Tenant session required for this leave action');
  }
  return ctx;
};

const getManagerRecordForSession = async (session: TenantScopedSession) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId,
      employmentStatus: {
        not: 'terminated'
      }
    },
    select: {
      id: true,
      tenantId: true,
      directReports: {
        where: {
          employmentStatus: {
            not: 'terminated'
          }
        },
        select: {
          id: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

const getInitialApprovalStages = (policy: LeavePolicySummary) => {
  switch (policy.approvalMode) {
    case 'manager_only':
      return {
        managerApprovalStatus: 'pending' as const,
        hrApprovalStatus: 'not_required' as const
      };
    case 'hr_only':
      return {
        managerApprovalStatus: 'not_required' as const,
        hrApprovalStatus: 'pending' as const
      };
    case 'manager_then_hr':
      return {
        managerApprovalStatus: 'pending' as const,
        hrApprovalStatus: 'waiting' as const
      };
    default:
      return {
        managerApprovalStatus: 'pending' as const,
        hrApprovalStatus: 'pending' as const
      };
  }
};

const resolveFinalLeaveStatus = (
  managerApprovalStatus: LeaveApprovalStageStatus,
  hrApprovalStatus: LeaveApprovalStageStatus
): LeaveRequestStatus => {
  if (managerApprovalStatus === 'declined' || hrApprovalStatus === 'declined') {
    return 'declined';
  }

  const managerDone =
    managerApprovalStatus === 'approved' || managerApprovalStatus === 'not_required';
  const hrDone = hrApprovalStatus === 'approved' || hrApprovalStatus === 'not_required';

  if (managerDone && hrDone) {
    return 'approved';
  }

  return 'pending';
};

const canManagerActOnRequest = (request: {
  status: LeaveRequestStatus;
  managerApprovalStatus: LeaveApprovalStageStatus;
}) => request.status === 'pending' && request.managerApprovalStatus === 'pending';

const canHrActOnRequest = (request: {
  status: LeaveRequestStatus;
  hrApprovalStatus: LeaveApprovalStageStatus;
}) => request.status === 'pending' && request.hrApprovalStatus === 'pending';

const canCancelLeaveRequest = (status: LeaveRequestStatus) =>
  status === 'pending' || status === 'approved';

const getDateKey = (value: Date) => value.toISOString().slice(0, 10);

const getDateKeyInTimezone = (value: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(value);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    return getDateKey(value);
  }

  return `${year}-${month}-${day}`;
};

const addDaysToDateKey = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const canCancelLeaveRequestForSource = (
  request: {
    status: LeaveRequestStatus;
    startDate: Date;
    createdAt?: Date;
    reviewedAt?: Date | null;
    isBackdated?: boolean;
    createdByMembership?: {
      role: string;
    } | null;
  },
  cancelSource: LeaveCancellationSource,
  referenceNow: Date = new Date(),
  timeZone = 'UTC'
) => {
  if (!canCancelLeaveRequest(request.status)) {
    return false;
  }

  const todayKey = getDateKeyInTimezone(referenceNow, timeZone);
  const startDateKey = getDateKey(request.startDate);

  if (cancelSource === LeaveCancellationSource.employee) {
    return todayKey < startDateKey;
  }

  const cancellationAnchorKey =
    cancelSource === LeaveCancellationSource.hr_admin &&
    request.isBackdated &&
    request.createdByMembership?.role === 'tenant_admin' &&
    (request.reviewedAt || request.createdAt)
      ? getDateKeyInTimezone(request.reviewedAt ?? request.createdAt!, timeZone)
      : startDateKey;
  const graceEndKey = addDaysToDateKey(cancellationAnchorKey, 7);

  return todayKey >= cancellationAnchorKey && todayKey <= graceEndKey;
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

const toAccountingNumber = (value: { toNumber(): number } | number) =>
  typeof value === 'number' ? value : value.toNumber();

const formatLeaveRequest = (request: {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId?: string | null;
  leaveType: string;
  startDate: Date;
  endDate: Date;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string | null;
  createdByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  isBackdated?: boolean;
  status: LeaveRequestStatus;
  managerApprovalStatus: LeaveApprovalStageStatus;
  managerReviewReason: string | null;
  managerReviewedAt: Date | null;
  hrApprovalStatus: LeaveApprovalStageStatus;
  hrReviewReason: string | null;
  hrReviewedAt: Date | null;
  reviewReason: string | null;
  reviewedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  cancelSource: LeaveCancellationSource | null;
  createdAt: Date;
  updatedAt: Date;
  employee?: {
    id: string;
    displayName: string;
    email: string;
    employeeCode?: string | null;
    department?: {
      name: string;
    } | null;
  } | null;
  reviewedByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  managerReviewedByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  hrReviewedByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  cancelledByMembership?: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  } | null;
  allocations?: Array<{
    totalDays: { toNumber(): number } | number;
    paidDays: { toNumber(): number } | number;
    lopDays: { toNumber(): number } | number;
  }>;
}) => {
  const totalDays = (request.allocations ?? []).reduce(
    (total, allocation) => total + toAccountingNumber(allocation.totalDays),
    0
  );
  const paidDays = (request.allocations ?? []).reduce(
    (total, allocation) => total + toAccountingNumber(allocation.paidDays),
    0
  );
  const lopDays = (request.allocations ?? []).reduce(
    (total, allocation) => total + toAccountingNumber(allocation.lopDays),
    0
  );

  const accounting: LeaveAccountingSummary = {
    totalDays,
    paidDays,
    lopDays,
    label:
      lopDays > 0
        ? paidDays > 0
          ? 'Split into paid leave and LOP'
          : 'Converted to LOP'
        : 'Fully paid leave'
  };

  return {
  id: request.id,
  tenantId: request.tenantId,
  employeeId: request.employeeId,
  leaveTypeId: request.leaveTypeId ?? null,
  leaveType: request.leaveType,
  startDate: request.startDate.toISOString(),
  startDateKey: request.startDate.toISOString().slice(0, 10),
  endDate: request.endDate.toISOString(),
  endDateKey: request.endDate.toISOString().slice(0, 10),
  halfDayPlacement: request.halfDayPlacement,
  reason: request.reason,
  createdByMembership: request.createdByMembership
    ? {
        membershipId: request.createdByMembership.id,
        role: request.createdByMembership.role,
        displayName: request.createdByMembership.user.displayName,
        email: request.createdByMembership.user.email
      }
    : null,
  isBackdated: request.isBackdated ?? false,
  status: request.status,
  approvals: {
    manager: {
      status: request.managerApprovalStatus,
      label: getApprovalStageLabel(request.managerApprovalStatus),
      required: request.managerApprovalStatus !== 'not_required',
      reviewReason: request.managerReviewReason,
      reviewedAt: request.managerReviewedAt?.toISOString() ?? null,
      reviewedBy: request.managerReviewedByMembership
        ? {
            membershipId: request.managerReviewedByMembership.id,
            displayName: request.managerReviewedByMembership.user.displayName,
            email: request.managerReviewedByMembership.user.email
          }
        : null
    } satisfies ApprovalStageSummary,
    hr: {
      status: request.hrApprovalStatus,
      label: getApprovalStageLabel(request.hrApprovalStatus),
      required: request.hrApprovalStatus !== 'not_required',
      reviewReason: request.hrReviewReason,
      reviewedAt: request.hrReviewedAt?.toISOString() ?? null,
      reviewedBy: request.hrReviewedByMembership
        ? {
            membershipId: request.hrReviewedByMembership.id,
            displayName: request.hrReviewedByMembership.user.displayName,
            email: request.hrReviewedByMembership.user.email
          }
        : null
    } satisfies ApprovalStageSummary
  },
  reviewReason: request.reviewReason,
  reviewedAt: request.reviewedAt?.toISOString() ?? null,
  cancelledAt: request.cancelledAt?.toISOString() ?? null,
  cancelReason: request.cancelReason,
  cancelSource: request.cancelSource,
  createdAt: request.createdAt.toISOString(),
  updatedAt: request.updatedAt.toISOString(),
  accounting,
  employee: request.employee
    ? {
        id: request.employee.id,
        displayName: request.employee.displayName,
        email: request.employee.email,
        employeeCode: request.employee.employeeCode ?? null,
        departmentName: request.employee.department?.name ?? null
      }
    : null,
  reviewedBy: request.reviewedByMembership
    ? {
        membershipId: request.reviewedByMembership.id,
        displayName: request.reviewedByMembership.user.displayName,
        email: request.reviewedByMembership.user.email
      }
    : null,
  cancelledBy: request.cancelledByMembership
    ? {
        membershipId: request.cancelledByMembership.id,
        displayName: request.cancelledByMembership.user.displayName,
        email: request.cancelledByMembership.user.email
      }
    : null
  };
};

const leaveRequestInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true,
      department: {
        select: {
          name: true
        }
      },
      membershipId: true
    }
  },
  createdByMembership: {
    include: {
      user: true
    }
  },
  reviewedByMembership: {
    include: {
      user: true
    }
  },
  managerReviewedByMembership: {
    include: {
      user: true
    }
  },
  hrReviewedByMembership: {
    include: {
      user: true
    }
  },
  cancelledByMembership: {
    include: {
      user: true
    }
  },
  allocations: {
    select: {
      totalDays: true,
      paidDays: true,
      lopDays: true
    }
  }
} as const;

const leaveRequestListInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true,
      department: {
        select: {
          name: true
        }
      }
    }
  },
  allocations: {
    select: {
      totalDays: true,
      paidDays: true,
      lopDays: true
    }
  }
} as const;

const getLeaveRequestEmployee = async (input: {
  tenantId: string;
  ctx: LeaveContext;
  employeeId?: string | null;
}): Promise<LeaveRequestEmployeeRecord> => {
  const { tenantId, ctx, employeeId } = input;
  const where =
    ctx.scope === 'tenant' && ctx.role === 'employee'
      ? {
          tenantId,
          membershipId: ctx.membershipId
        }
      : employeeId
        ? {
            tenantId,
            id: employeeId
          }
        : null;

  if (!where) {
    throw new ValidationError('Employee selection is required for tenant-created leave');
  }

  const employee = await prisma.employee.findFirst({
    where,
    select: {
      id: true,
      tenantId: true,
      employeeStatus: true,
      employmentStatus: true,
      joinDate: true,
      actualConfirmationDate: true,
      departmentId: true,
      officeId: true,
      office: true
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
        sandwichMode: 'warning_only' | 'count_as_leave';
        approvalMode: 'manager_only' | 'hr_only' | 'manager_then_hr' | 'manager_and_hr_parallel';
        finalApprovalAuthority: string;
      }
    | null
): LeavePolicySummary => ({
  accrualSlabs: [],
  paidLeavesPerMonth:
    policy?.paidLeavesPerMonth.toNumber() ?? leaveSettingsUtils.leavePolicyDefaults.paidLeavesPerMonth,
  accrualEnabled: policy?.accrualEnabled ?? leaveSettingsUtils.leavePolicyDefaults.accrualEnabled,
  accrualStartsAfterProbation:
    policy?.accrualStartsAfterProbation ??
    leaveSettingsUtils.leavePolicyDefaults.accrualStartsAfterProbation,
  accrualYearStartMonth:
    policy?.accrualYearStartMonth ?? leaveSettingsUtils.leavePolicyDefaults.accrualYearStartMonth,
  accrualYearStartDay:
    policy?.accrualYearStartDay ?? leaveSettingsUtils.leavePolicyDefaults.accrualYearStartDay,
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
    (policy?.finalApprovalAuthority as LeavePolicySummary['finalApprovalAuthority'] | undefined) ??
    leaveSettingsUtils.leavePolicyDefaults.finalApprovalAuthority
});

const formatActiveLeaveType = (leaveType: {
  id: string;
  bucketId: string | null;
  bucket?: {
    code: string;
    name: string;
  } | null;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  countsTowardBalance: boolean;
  defaultColor: string | null;
  yearlyAllocatedDays: { toNumber(): number } | null;
  minDaysPerRequest: { toNumber(): number } | null;
  maxDaysPerRequest: { toNumber(): number } | null;
  minimumAdvanceNoticeDays: number | null;
  yearlyUsedDays?: number | null;
  yearlyRemainingDays?: number | null;
}): ActiveLeaveType => ({
  id: leaveType.id,
  bucketId: leaveType.bucketId,
  bucketCode: leaveType.bucket?.code ?? null,
  bucketName: leaveType.bucket?.name ?? null,
  code: leaveType.code,
  name: leaveType.name,
  description: leaveType.description,
  isPaid: leaveType.isPaid,
  countsTowardBalance: leaveType.countsTowardBalance,
  defaultColor: leaveType.defaultColor,
  yearlyAllocatedDays: leaveType.yearlyAllocatedDays?.toNumber() ?? null,
  yearlyUsedDays: leaveType.yearlyUsedDays ?? null,
  yearlyRemainingDays: leaveType.yearlyRemainingDays ?? null,
  minDaysPerRequest: leaveType.minDaysPerRequest?.toNumber() ?? null,
  maxDaysPerRequest: leaveType.maxDaysPerRequest?.toNumber() ?? null,
  minimumAdvanceNoticeDays: leaveType.minimumAdvanceNoticeDays
});

const getEffectiveLeavePolicy = async (tenantId: string) =>
  {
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
      ...formatLeavePolicySummary(policy),
      accrualSlabs: accrualSlabs.map((slab) => ({
        startDay: slab.startDay,
        endDay: slab.endDay,
        accrualAmount: slab.accrualAmount.toNumber(),
        sortOrder: slab.sortOrder,
        isActive: slab.isActive
      }))
    };
  };

const getActiveLeaveTypes = async (tenantId: string) => {
  await ensureTenantLeaveBuckets(prisma, tenantId);

  return (
    await prisma.leaveType.findMany({
      where: {
        tenantId,
        status: LeaveTypeStatus.active
      },
      include: {
        bucket: {
          select: {
            code: true,
            name: true
          }
        }
      },
      orderBy: [{ name: 'asc' }]
    })
  ).map((leaveType) =>
    formatActiveLeaveType(leaveType as unknown as Parameters<typeof formatActiveLeaveType>[0])
  );
};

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
  const blockRequestWhenBalanceZero = policy.blockRequestWhenBalanceZero;
  const allowLossOfPay = policy.allowLossOfPay;
  const warnWhenLopApplies = policy.warnWhenLopApplies;

  if (blockRequestWhenBalanceZero) {
    return 'Requests can be blocked when paid leave balance reaches zero.';
  }

  if (!allowLossOfPay) {
    return 'Loss of Pay fallback is disabled in this tenant policy.';
  }

  if (warnWhenLopApplies) {
    return 'Loss of Pay is allowed and the employee should see a warning when it applies.';
  }

  return 'Loss of Pay is allowed when paid balance is exhausted.';
};

const formatBucketWorkspaceBalance = (
  snapshot: LeaveBucketBalanceSnapshot
): EmployeeLeaveBucketWorkspace => ({
  bucketId: snapshot.bucketId,
  bucketCode: snapshot.bucketCode,
  bucketName: snapshot.bucketName,
  availablePaid: snapshot.availablePaid,
  carryForward: snapshot.carryForward,
  accrued: snapshot.accrued,
  pendingReserved: snapshot.pendingReserved,
  approvedConsumed: snapshot.approvedConsumed,
  released: snapshot.released
});

const normalizeHalfDayPlacement = (
  placement: LeaveDayFractionPlacement | undefined
): LeaveDayFractionPlacement => placement ?? 'none';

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

const getRequestedFullDayLeaveDateKeys = (
  accountingDays: Array<{ dateKey: string; weight: number }>
) =>
  accountingDays
    .filter((day) => day.weight >= 0.9999)
    .map((day) => day.dateKey);

const getRequestedFullDayDatesWithPresentAttendance = async (input: {
  tenantId: string;
  employeeId: string;
  businessDateKeys: string[];
  ctx: LeaveContext;
}) => {
  if (input.businessDateKeys.length === 0) {
    return [];
  }

  const attendanceDays = await prisma.attendanceDay.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      businessDateKey: {
        in: input.businessDateKeys
      },
      sessions: {
        some: {}
      }
    },
    include: {
      sessions: {
        include: {
          breaks: true,
          breakSkipLogs: true
        },
        orderBy: {
          loginAt: 'asc'
        }
      }
    }
  });

  const blockedDateKeys: string[] = [];

  for (const attendanceDay of attendanceDays) {
    const resolution = await resolveWorkScheduleForEmployee(
      input.employeeId,
      attendanceDay.businessDate,
      input.ctx
    ).catch(() => null);

    if (!resolution) {
      continue;
    }

    const scheduleDay = attendanceUtils.getScheduleDaySnapshot(
      {
        source: resolution.source,
        sourceLabel: resolution.sourceLabel,
        assignmentId: resolution.assignmentId,
        effectiveFrom: '',
        effectiveTo: null,
        workSchedule: resolution.workSchedule
      },
      attendanceDay.businessDateKey
    );
    const attendanceState = attendanceUtils.buildAttendanceState(
      attendanceDay,
      new Date(`${attendanceDay.businessDateKey}T23:59:59.999Z`)
    );
    const classification = attendanceUtils.classifyAttendanceDayResult({
      totalWorkedMinutes: attendanceState.totalWorkedMinutes,
      totalBreakMinutes: attendanceState.totalBreakMinutes,
      scheduleDay
    });

    if (classification.dayResult === 'full_day') {
      blockedDateKeys.push(attendanceDay.businessDateKey);
    }
  }

  return blockedDateKeys.sort();
};

const applyHalfDayPlacementToAccountingDays = <
  T extends {
    counted: boolean;
    weight: number;
  }
>(
  days: T[],
  placement: LeaveDayFractionPlacement
) => {
  if (placement === 'none') {
    return days;
  }

  const nextDays = days.map((day) => ({ ...day }));
  const countedIndexes = nextDays
    .map((day, index) => ({ day, index }))
    .filter(({ day }) => day.counted)
    .map(({ index }) => index);

  if (countedIndexes.length === 0) {
    return nextDays;
  }

  const targetIndex =
    placement === 'start' ? countedIndexes[0] : countedIndexes[countedIndexes.length - 1];

  nextDays[targetIndex] = {
    ...nextDays[targetIndex],
    weight: 0.5
  };

  return nextDays;
};

const getServiceDays = (joinDate: Date | null, startDate: Date) => {
  if (!joinDate) {
    return null;
  }

  const diffMs = startDate.getTime() - joinDate.getTime();
  return Math.floor(diffMs / 86_400_000);
};

const isOffDayDate = (date: Date) => {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
};

const getOccurrenceNumberInMonthFromDate = (date: Date) =>
  Math.floor((date.getUTCDate() - 1) / 7) + 1;

const isOffDayByResolvedWorkSchedule = (
  workSchedule: {
    saturdayPattern: string;
    days: Array<{
      dayOfWeek: string;
      enabled: boolean;
    }>;
    occurrenceRules: Array<{
      dayOfWeek: string;
      occurrenceNumber: number;
      enabled: boolean;
    }>;
  },
  date: Date
) => {
  const weekdayIndex = date.getUTCDay();
  const weekdayName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
    weekdayIndex
  ];
  const weekdayConfig = workSchedule.days.find((day) => day.dayOfWeek === weekdayName);

  if (!weekdayConfig) {
    return isOffDayDate(date);
  }

  if (weekdayName !== 'saturday') {
    return !weekdayConfig.enabled;
  }

  const occurrenceNumber = getOccurrenceNumberInMonthFromDate(date);
  const occurrenceRule = workSchedule.occurrenceRules.find(
    (rule) => rule.dayOfWeek === 'saturday' && rule.occurrenceNumber === occurrenceNumber
  );

  const saturdayEnabled =
    workSchedule.saturdayPattern === 'second_fourth'
      ? occurrenceNumber === 2 || occurrenceNumber === 4
      : workSchedule.saturdayPattern === 'second_fourth_fifth'
        ? occurrenceNumber === 2 || occurrenceNumber === 4 || occurrenceNumber === 5
        : occurrenceRule
          ? occurrenceRule.enabled
          : weekdayConfig.enabled;

  return !saturdayEnabled;
};

const resolveOffDayFlagForDate = async ({
  employeeId,
  date,
  session,
  fallbackTimezone
}: {
  employeeId: string;
  date: Date;
  session: TenantScopedSession;
  fallbackTimezone: string;
}) => {
  try {
    const resolution = await resolveWorkScheduleForEmployee(employeeId, date, session);
    return {
      isOffDay: isOffDayByResolvedWorkSchedule(resolution.workSchedule, date),
      timezone: resolution.workSchedule.timezone,
      workScheduleName: resolution.workSchedule.name,
      sourceLabel: resolution.sourceLabel,
      source: resolution.source
    };
  } catch (error) {
    if (
      error instanceof ValidationError &&
      error.message === 'No resolved work schedule is available for this employee and date'
    ) {
      return {
        isOffDay: isOffDayDate(date),
        timezone: fallbackTimezone,
        workScheduleName: null,
        sourceLabel: 'Tenant default schedule',
        source: 'tenant' as const
      };
    }

    throw error;
  }
};

const resolveWorkScheduleSummaryForSource = async ({
  tenantId,
  source,
  assigneeId,
  targetDate,
  officeTimezone
}: {
  tenantId: string;
  source: 'department' | 'office' | 'tenant';
  assigneeId: string | null;
  targetDate: Date;
  officeTimezone: string | null;
}) => {
  if (source === 'tenant') {
    const defaultSchedule = await prisma.workSchedule.findFirst({
      where: {
        tenantId,
        isDefault: true,
        status: 'active'
      },
      select: {
        name: true,
        timezone: true
      }
    });

    return defaultSchedule
      ? {
          source,
          label: 'Tenant default work schedule',
          workScheduleName: defaultSchedule.name,
          timezone: defaultSchedule.timezone
        }
      : {
          source,
          label: 'Tenant default work schedule',
          workScheduleName: null,
          timezone: null
        };
  }

  if (!assigneeId) {
    return {
      source,
      label: source === 'department' ? 'Department direct work schedule' : 'Office direct work schedule',
      workScheduleName: null,
      timezone: null
    };
  }

  const assignment = await prisma.workScheduleAssignment.findFirst({
    where: {
      tenantId,
      assigneeType: source,
      assigneeId,
      effectiveFrom: { lte: targetDate },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: targetDate } }],
      workSchedule: {
        status: 'active'
      }
    },
    orderBy: {
      effectiveFrom: 'desc'
    },
    include: {
      workSchedule: {
        select: {
          name: true,
          timezone: true
        }
      }
    }
  });

  if (!assignment) {
    return {
      source,
      label: source === 'department' ? 'Department direct work schedule' : 'Office direct work schedule',
      workScheduleName: null,
      timezone: null
    };
  }

  return {
    source,
    label: source === 'department' ? 'Department direct work schedule' : 'Office direct work schedule',
    workScheduleName: assignment.workSchedule.name,
    timezone:
      source === 'office' && officeTimezone ? officeTimezone : assignment.workSchedule.timezone
  };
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

const normalizeLeaveTypeValues = (leaveTypeValues: string[]) =>
  [...new Set(leaveTypeValues.map((value) => value.trim()).filter(Boolean))];

const buildLeaveTypeMatchClauses = (
  leaveTypeIds: string[],
  leaveTypeValues: string[]
) => {
  const clauses: Array<
    | {
        leaveTypeId: {
          in: string[];
        };
      }
    | {
        leaveType: {
          equals: string;
          mode: 'insensitive';
        };
      }
  > = [];

  if (leaveTypeIds.length > 0) {
    clauses.push({
      leaveTypeId: {
        in: leaveTypeIds
      }
    });
  }

  for (const value of normalizeLeaveTypeValues(leaveTypeValues)) {
    clauses.push({
      leaveType: {
        equals: value,
        mode: 'insensitive'
      }
    });
  }

  return clauses;
};

const formatLeaveDayCount = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/\.0+$/, '');
};

const getLeaveTypeUsageAmount = (
  leaveType: Pick<ActiveLeaveType, 'isPaid' | 'countsTowardBalance'>,
  allocation: {
    totalDays: { toNumber(): number } | number;
    paidDays: { toNumber(): number } | number;
  }
) =>
  leaveType.isPaid && leaveType.countsTowardBalance
    ? toAccountingNumber(allocation.paidDays)
    : toAccountingNumber(allocation.totalDays);

const getYearlyLeaveTypeUsage = async (
  tenantId: string,
  employeeId: string,
  leaveType: Pick<ActiveLeaveType, 'id' | 'code' | 'name' | 'isPaid' | 'countsTowardBalance'>,
  leaveYears: number[]
) => {
  if (leaveYears.length === 0) {
    return new Map<number, number>();
  }

  const leaveTypeMatchClauses = buildLeaveTypeMatchClauses(
    [leaveType.id],
    [leaveType.name, leaveType.code]
  );

  const allocations = await prisma.leaveRequestAllocation.findMany({
    where: {
      tenantId,
      employeeId,
      leaveYear: {
        in: leaveYears
      },
      status: {
        in: [LeaveRequestAllocationStatus.reserved, LeaveRequestAllocationStatus.consumed]
      },
      request:
        leaveTypeMatchClauses.length === 0
          ? undefined
          : {
              is: {
                OR: leaveTypeMatchClauses
              }
            }
    },
    select: {
      leaveYear: true,
      totalDays: true,
      paidDays: true
    }
  });

  return allocations.reduce((usage, allocation) => {
    usage.set(
      allocation.leaveYear,
      (usage.get(allocation.leaveYear) ?? 0) + getLeaveTypeUsageAmount(leaveType, allocation)
    );
    return usage;
  }, new Map<number, number>());
};

const normalizeLeaveTypeLookupKey = (value: string) => value.trim().toLowerCase();

const getCurrentYearLeaveTypeUsage = async (
  tenantId: string,
  employeeId: string,
  leaveTypes: ActiveLeaveType[],
  leaveYear: number
) => {
  const leaveTypeMatchClauses = buildLeaveTypeMatchClauses(
    leaveTypes.map((leaveType) => leaveType.id),
    leaveTypes.flatMap((leaveType) => [leaveType.code, leaveType.name])
  );

  if (leaveTypeMatchClauses.length === 0) {
    return new Map<string, number>();
  }

  const allocations = await prisma.leaveRequestAllocation.findMany({
    where: {
      tenantId,
      employeeId,
      leaveYear,
      status: {
        in: [LeaveRequestAllocationStatus.reserved, LeaveRequestAllocationStatus.consumed]
      },
      request: {
        is: {
          OR: leaveTypeMatchClauses
        }
      }
    },
    select: {
      totalDays: true,
      paidDays: true,
      request: {
        select: {
          leaveTypeId: true,
          leaveType: true
        }
      }
    }
  });

  return allocations.reduce((usage, allocation) => {
    const matchedLeaveType = allocation.request.leaveTypeId
      ? leaveTypes.find((leaveType) => leaveType.id === allocation.request.leaveTypeId) ?? null
      : leaveTypes.find((leaveType) => {
          const requestLeaveTypeKey = normalizeLeaveTypeLookupKey(allocation.request.leaveType);
          return (
            normalizeLeaveTypeLookupKey(leaveType.code) === requestLeaveTypeKey ||
            normalizeLeaveTypeLookupKey(leaveType.name) === requestLeaveTypeKey
          );
        }) ?? null;
    const key = allocation.request.leaveTypeId
      ? allocation.request.leaveTypeId
      : normalizeLeaveTypeLookupKey(allocation.request.leaveType);
    usage.set(
      key,
      (usage.get(key) ?? 0) +
        (matchedLeaveType
          ? getLeaveTypeUsageAmount(matchedLeaveType, allocation)
          : toAccountingNumber(allocation.totalDays))
    );
    return usage;
  }, new Map<string, number>());
};

const decorateLeaveTypesWithUsage = (
  leaveTypes: ActiveLeaveType[],
  usageByLeaveType: Map<string, number>
) =>
  leaveTypes.map((leaveType) => {
    const idKey = leaveType.id;
    const codeKey = normalizeLeaveTypeLookupKey(leaveType.code);
    const nameKey = normalizeLeaveTypeLookupKey(leaveType.name);
    const usedDays =
      (usageByLeaveType.get(idKey) ?? 0) +
      (usageByLeaveType.get(codeKey) ?? 0) +
      (nameKey === codeKey ? 0 : (usageByLeaveType.get(nameKey) ?? 0));

    return {
      ...leaveType,
      yearlyUsedDays: leaveType.yearlyAllocatedDays === null ? null : usedDays,
      yearlyRemainingDays:
        leaveType.yearlyAllocatedDays === null ? null : leaveType.yearlyAllocatedDays - usedDays
    };
  });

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
      joinDate: true,
      actualConfirmationDate: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  const [policy, leaveTypes, tenantTimezone] = await Promise.all([
    getEffectiveLeavePolicy(tenantId),
    getActiveLeaveTypes(tenantId),
    getTenantDefaultTimezone(tenantId)
  ]);
  const { balance, bucketBalances } = await prisma.$transaction(
    async (tx) => {
      const asOfDate = new Date();
      const nextBalance = await refreshEmployeeLeaveBalanceSnapshot(
        tx,
        tenantId,
        employee.id,
        asOfDate,
        policy
      );
      const nextBucketBalances = await getEmployeeLeaveBucketBalanceSnapshots(
        tx,
        tenantId,
        employee.id,
        asOfDate,
        policy
      );

      return {
        balance: nextBalance,
        bucketBalances: nextBucketBalances
      };
    },
    {
      timeout: 20000
    }
  );
  const leaveTypeUsage = await getCurrentYearLeaveTypeUsage(
    tenantId,
    employee.id,
    leaveTypes,
    balance.leaveYear
  );
  const leaveTypesWithUsage = decorateLeaveTypesWithUsage(leaveTypes, leaveTypeUsage);

  return {
    todayDateKey: getDateKeyInTimezone(new Date(), tenantTimezone),
    policy,
    leaveTypes: leaveTypesWithUsage,
    balance,
    bucketBalances: bucketBalances.map(formatBucketWorkspaceBalance),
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

const getManagerApprovalActionLabel = (policy: LeavePolicySummary) => {
  switch (policy.approvalMode) {
    case 'manager_only':
      return 'Manager approval is the only approval stage for this leave policy.';
    case 'hr_only':
      return 'HR approval is the only approval stage for this leave policy.';
    case 'manager_then_hr':
      return 'Manager approval happens first, then HR can act after the manager decision.';
    default:
      return 'Manager and HR approvals can proceed in parallel under this leave policy.';
  }
};

const evaluateLeaveRequest = async (
  parsedInput: z.infer<typeof previewLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  const employee = await getLeaveRequestEmployee({
    tenantId: parsedInput.tenantId,
    ctx,
    employeeId: parsedInput.employeeId
  });

  if (employee.employmentStatus === 'terminated') {
    throw new ForbiddenError('Terminated employees cannot submit leave requests');
  }

  const [policy, leaveTypes, tenantTimezone] = await Promise.all([
    getEffectiveLeavePolicy(parsedInput.tenantId),
    getActiveLeaveTypes(parsedInput.tenantId),
    getTenantDefaultTimezone(parsedInput.tenantId)
  ]);

  const office = employee.officeId
    ? await prisma.office.findFirst({
        where: {
          tenantId: parsedInput.tenantId,
          id: employee.officeId
        },
        select: {
          id: true,
          timezone: true
        }
      })
    : employee.office
      ? await prisma.office.findFirst({
        where: {
          tenantId: parsedInput.tenantId,
          name: {
            equals: employee.office,
            mode: 'insensitive'
          }
        },
        select: {
          id: true,
          timezone: true
        }
      })
      : null;

  const leaveType = findMatchingLeaveType(leaveTypes, parsedInput.leaveType);

  if (!leaveType) {
    throw new ValidationError('Select an active leave type from tenant settings');
  }

  const { date: startDate, key: startDateKey } = normalizeBusinessDateInput(parsedInput.startDate);
  const { date: endDate, key: endDateKey } = normalizeBusinessDateInput(parsedInput.endDate);
  const isBackdated =
    Boolean(parsedInput.isBackdated) ||
    (ctx.scope === 'tenant' && ctx.role === 'tenant_admin' && startDate < new Date());
  const effectiveAppliedDate =
    isBackdated && parsedInput.createdAt
      ? normalizeBusinessDateInput(parsedInput.createdAt).date
      : new Date();

  const resolutionTargetDate = startDate;
  const departmentResolution = await resolveWorkScheduleSummaryForSource({
    tenantId: parsedInput.tenantId,
    source: 'department',
    assigneeId: employee.departmentId,
    targetDate: resolutionTargetDate,
    officeTimezone: office?.timezone ?? null
  });
  const officeResolution = await resolveWorkScheduleSummaryForSource({
    tenantId: parsedInput.tenantId,
    source: 'office',
    assigneeId: office?.id ?? null,
    targetDate: resolutionTargetDate,
    officeTimezone: office?.timezone ?? null
  });
  const tenantResolution = await resolveWorkScheduleSummaryForSource({
    tenantId: parsedInput.tenantId,
    source: 'tenant',
    assigneeId: null,
    targetDate: resolutionTargetDate,
    officeTimezone: office?.timezone ?? null
  });

  const resolutionChain = [
    {
      ...departmentResolution,
      selected: Boolean(departmentResolution.workScheduleName)
    },
    {
      ...officeResolution,
      selected: !departmentResolution.workScheduleName && Boolean(officeResolution.workScheduleName)
    },
    {
      ...tenantResolution,
      selected:
        !departmentResolution.workScheduleName &&
        !officeResolution.workScheduleName &&
        Boolean(tenantResolution.workScheduleName)
    }
  ];

  if (startDateKey > endDateKey) {
    throw new ValidationError('Start date must be on or before end date');
  }

  const halfDayPlacement = normalizeHalfDayPlacement(parsedInput.halfDayPlacement);
  const dateRange = getDateKeysBetween(startDate, endDate);
  const holidayEntries = await Promise.all(
    dateRange.map(async ({ date, key }) => {
      const [holiday, weekendEvaluation] = await Promise.all([
        resolveHolidayForDepartment(employee.departmentId, date, {
          tenantId: parsedInput.tenantId,
          timeZone: tenantTimezone
        }),
        resolveOffDayFlagForDate({
          employeeId: employee.id,
          date,
          session: ctx as TenantScopedSession,
          fallbackTimezone: tenantTimezone
        })
      ]);
      return {
        key,
        date,
        holiday,
        isOffDay: weekendEvaluation.isOffDay,
        timezone: weekendEvaluation.timezone,
        workScheduleName: weekendEvaluation.workScheduleName,
        sourceLabel: weekendEvaluation.sourceLabel,
        source: weekendEvaluation.source
      };
    })
  );
  const previewTimezones = Array.from(new Set(holidayEntries.map((entry) => entry.timezone)));
  const calculationTimezone = previewTimezones[0] ?? tenantTimezone;
  const selectedResolution =
    resolutionChain.find((entry) => entry.selected) ??
    resolutionChain.find((entry) => entry.workScheduleName) ??
    resolutionChain[0];
  const resolvedWorkScheduleName = selectedResolution.workScheduleName;
  const resolvedWorkScheduleSourceLabel = selectedResolution.label;
  const resolvedWorkScheduleSource = selectedResolution.source;

  const serviceDays = getServiceDays(employee.joinDate, startDate);
  const isOnProbation = employee.employeeStatus === 'probation';
  const requestLeadDays = Math.max(
    0,
    Math.floor((startDate.getTime() - effectiveAppliedDate.getTime()) / 86_400_000)
  );

  const offDayExcludedDays = holidayEntries.filter(
    ({ isOffDay }) => policy.excludeWeekends && isOffDay
  );
  const holidayExcludedDays = holidayEntries.filter(
    ({ holiday }) => policy.excludeHolidays && Boolean(holiday)
  );
  const standardIncludedDays = holidayEntries.filter(({ isOffDay, holiday }) => {
    if (policy.excludeWeekends && isOffDay) {
      return false;
    }

    if (policy.excludeHolidays && holiday) {
      return false;
    }

    return true;
  });

  let sandwichDays = 0;
  let sandwichDayKeys: string[] = [];
  let sandwichWarning = false;
  if (
    policy.sandwichRuleEnabled &&
    requestLeadDays < policy.sandwichAdvanceNoticeExemptionDays &&
    standardIncludedDays.length >= 2
  ) {
    const firstIncludedKey = standardIncludedDays[0]?.key ?? null;
    const lastIncludedKey = standardIncludedDays[standardIncludedDays.length - 1]?.key ?? null;

    sandwichDayKeys = holidayEntries
      .filter(({ key, isOffDay, holiday }) => {
        if (!firstIncludedKey || !lastIncludedKey || key <= firstIncludedKey || key >= lastIncludedKey) {
          return false;
        }

        if (policy.sandwichAppliesToWeekends && isOffDay) {
          return true;
        }

        if (policy.sandwichAppliesToHolidays && holiday) {
          return true;
        }

        return false;
      })
      .map(({ key }) => key);
    sandwichDays = sandwichDayKeys.length;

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
      `Leave can be requested only after ${String(policy.minimumServiceDaysBeforeLeave)} service days.`
    );
  }

  if (
    policy.sandwichRuleEnabled &&
    requestLeadDays >= policy.sandwichAdvanceNoticeExemptionDays &&
    sandwichDays > 0
  ) {
    warnings.push(
      `Sandwich rule is skipped because this request is being applied ${String(policy.sandwichAdvanceNoticeExemptionDays)} or more days in advance.`
    );
  } else if (sandwichWarning) {
    warnings.push(
      policy.sandwichMode === 'count_as_leave'
        ? `${String(sandwichDays)} non-working day${sandwichDays === 1 ? '' : 's'} will also count because of the sandwich rule.`
        : `${String(sandwichDays)} non-working day${sandwichDays === 1 ? '' : 's'} fall inside a sandwich pattern.`
    );
  }

  if (!policy.autoCalculateDays) {
    warnings.push('Auto-calculation is disabled in settings, but this v1 screen still previews the day count for clarity.');
  }

  if (policy.allowLossOfPay && policy.warnWhenLopApplies) {
    warnings.push('Loss of Pay can apply when paid balance is exhausted, subject to balance rules.');
  }

  const sandwichDayKeySet = new Set(sandwichDayKeys);
  const accountingDays = applyHalfDayPlacementToAccountingDays(
    holidayEntries
    .map((entry) => {
      const isHoliday = Boolean(entry.holiday);
      const isExcludedOffDay = policy.excludeWeekends && entry.isOffDay;
      const isExcludedHoliday = policy.excludeHolidays && isHoliday;
      const isCountedStandard = !isExcludedOffDay && !isExcludedHoliday;
      const isSandwichCounted =
        sandwichDayKeySet.has(entry.key) &&
        policy.sandwichMode === 'count_as_leave' &&
        sandwichWarning;

      return {
        dateKey: entry.key,
        leaveYear: getPolicyLeaveYear(new Date(`${entry.key}T00:00:00.000Z`), policy),
        counted: isCountedStandard || isSandwichCounted,
        weight: 1
      };
    })
    .filter((day) => day.counted),
    halfDayPlacement
  );
  const countedLeaveDays = accountingDays.reduce((total, day) => total + day.weight, 0);
  const requestedFullDayLeaveDateKeys = getRequestedFullDayLeaveDateKeys(accountingDays);
  const fullDayAttendanceConflicts = await getRequestedFullDayDatesWithPresentAttendance({
    tenantId: parsedInput.tenantId,
    employeeId: employee.id,
    businessDateKeys: requestedFullDayLeaveDateKeys,
    ctx
  });

  if (fullDayAttendanceConflicts.length > 0) {
    blocks.push(
      `Full-day leave cannot be applied on dates already marked Present: ${fullDayAttendanceConflicts.join(', ')}.`
    );
  }

  const balance = await prisma.$transaction(
    (tx) => refreshEmployeeLeaveBalanceSnapshot(tx, parsedInput.tenantId, employee.id, new Date(), policy),
    {
      timeout: 20000
    }
  );
  let bucketBalance: Awaited<ReturnType<typeof getEmployeeLeaveBucketBalanceSnapshot>> | null = null;
  if (leaveType.isPaid && leaveType.countsTowardBalance && leaveType.bucketId) {
    const leaveTypeBucketId = leaveType.bucketId;
    bucketBalance = await prisma.$transaction(
      (tx) =>
        getEmployeeLeaveBucketBalanceSnapshot(
          tx,
          parsedInput.tenantId,
          employee.id,
          leaveTypeBucketId,
          new Date(),
          policy
        ),
      {
        timeout: 20000
      }
    );
  }
  const balanceAvailableForType =
    leaveType.isPaid && leaveType.countsTowardBalance
      ? bucketBalance?.availablePaid ?? 0
      : 0;
  const canUseLossOfPay = policy.allowLossOfPay || !leaveType.isPaid || !leaveType.countsTowardBalance;
  const accountingPlan = buildLeaveAccountingPlan(
    accountingDays,
    balanceAvailableForType,
    canUseLossOfPay,
    policy
  );
  const requestedLeaveYears = [...new Set(accountingPlan.segments.map((segment) => segment.leaveYear))];
  const yearlyUsageByLeaveYear = await getYearlyLeaveTypeUsage(
    parsedInput.tenantId,
    employee.id,
    leaveType,
    requestedLeaveYears
  );
  const leaveTypeUsage = await getCurrentYearLeaveTypeUsage(
    parsedInput.tenantId,
    employee.id,
    leaveTypes,
    balance.leaveYear
  );
  const leaveTypesWithUsage = decorateLeaveTypesWithUsage(leaveTypes, leaveTypeUsage);
  const leaveTypePreview =
    leaveTypesWithUsage.find((value) => value.id === leaveType.id) ?? leaveType;

  if (
    !isBackdated &&
    leaveType.minimumAdvanceNoticeDays !== null &&
    requestLeadDays < leaveType.minimumAdvanceNoticeDays
  ) {
    blocks.push(
      `${leaveType.code} requests must be submitted at least ${String(leaveType.minimumAdvanceNoticeDays)} day${leaveType.minimumAdvanceNoticeDays === 1 ? '' : 's'} in advance.`
    );
  }

  if (leaveType.minDaysPerRequest !== null && countedLeaveDays < leaveType.minDaysPerRequest) {
    blocks.push(
      `${leaveType.code} requests must be at least ${formatLeaveDayCount(leaveType.minDaysPerRequest)} day${leaveType.minDaysPerRequest === 1 ? '' : 's'}.`
    );
  }

  if (leaveType.maxDaysPerRequest !== null && countedLeaveDays > leaveType.maxDaysPerRequest) {
    blocks.push(
      `${leaveType.code} requests cannot exceed ${formatLeaveDayCount(leaveType.maxDaysPerRequest)} day${leaveType.maxDaysPerRequest === 1 ? '' : 's'}.`
    );
  }

  if (leaveType.yearlyAllocatedDays !== null) {
    for (const segment of accountingPlan.segments) {
      const usedDays = yearlyUsageByLeaveYear.get(segment.leaveYear) ?? 0;
      const requestedUsageDays =
        leaveType.isPaid && leaveType.countsTowardBalance ? segment.paidDays : segment.totalDays;

      if (usedDays + requestedUsageDays > leaveType.yearlyAllocatedDays + 0.0001) {
        blocks.push(
          `${leaveType.code} has a yearly allocation of ${formatLeaveDayCount(leaveType.yearlyAllocatedDays)} day${leaveType.yearlyAllocatedDays === 1 ? '' : 's'} for leave year ${String(segment.leaveYear)}. You have already used ${formatLeaveDayCount(usedDays)} day${usedDays === 1 ? '' : 's'}, so this request would exceed the limit.`
        );
        break;
      }
    }
  }

  if (
    policy.blockRequestWhenBalanceZero &&
    leaveType.isPaid &&
    leaveType.countsTowardBalance &&
    balanceAvailableForType <= 0
  ) {
    blocks.push('Leave request is blocked because the paid leave balance is zero.');
  }

  if (halfDayPlacement !== 'none' && accountingDays.length === 0) {
    blocks.push('Half-day leave requires at least one countable leave day.');
  }

  return {
    employee,
    leaveType,
    policy,
    tenantTimezone,
    halfDayPlacement,
    balance,
    accountingPlan,
    preview: {
      startDateKey,
      endDateKey,
      totalCalendarDays: holidayEntries.length,
      countedLeaveDays,
      excludedOffDays: offDayExcludedDays.length,
      excludedHolidayDays: holidayExcludedDays.length,
      sandwichDays:
        policy.sandwichMode === 'count_as_leave' && sandwichWarning ? sandwichDays : 0,
      requestLeadDays,
      warnings,
      blocks,
      approvalFlow: getApprovalFlowLabel(policy),
      calculationTimezone,
      usesMultipleTimezones: previewTimezones.length > 1,
      workScheduleName: resolvedWorkScheduleName,
      workScheduleSourceLabel: resolvedWorkScheduleSourceLabel,
      workScheduleSource: resolvedWorkScheduleSource,
      resolutionChain,
      holidayNames: holidayEntries
        .filter(({ holiday }) => Boolean(holiday))
        .map(({ holiday, key }) => (holiday ? `${key} - ${holiday.name}` : key)),
      leaveType: leaveTypePreview,
      dayBreakdown: holidayEntries.map(({ key, holiday, isOffDay }) => {
        const isHoliday = Boolean(holiday);
        const isExcludedOffDay = policy.excludeWeekends && isOffDay;
        const isExcludedHoliday = policy.excludeHolidays && isHoliday;
        const isCountedStandard = !isExcludedOffDay && !isExcludedHoliday;
        const isSandwichCounted =
          sandwichDayKeySet.has(key) &&
          policy.sandwichMode === 'count_as_leave' &&
          sandwichWarning;

        return {
          dateKey: key,
          isOffDay,
          isHoliday,
          holidayName: holiday?.name ?? null,
          isExcludedOffDay,
          isExcludedHoliday,
          isCountedStandard,
          isSandwichCounted,
          isCountedLeave: isCountedStandard || isSandwichCounted
        };
      }),
      accountingSummary: {
        totalDays: accountingPlan.totalDays,
        paidDays: accountingPlan.totalPaidDays,
        lopDays: accountingPlan.totalLopDays,
        label:
          accountingPlan.totalLopDays > 0
            ? accountingPlan.totalPaidDays > 0
              ? 'This request will be split into paid leave and LOP.'
              : 'This request will be handled fully as LOP.'
            : 'This request is fully covered by paid leave.'
      }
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

const submitLeaveRequestBase = async (
  input: z.input<typeof submitLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  const tenantSession = ensureTenantSession(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const parsedInput = submitLeaveRequestSchema.parse(input);
  const actorMembershipId = tenantSession.membershipId;
  const isTenantAdminRequest = tenantSession.role === 'tenant_admin';
  const shouldApproveNow = isTenantAdminRequest && (parsedInput.approveNow ?? true);
  const {
    employee,
    leaveType,
    policy,
    preview,
    accountingPlan,
    halfDayPlacement,
    tenantTimezone
  } = await evaluateLeaveRequest(
    parsedInput,
    ctx
  );

  if (preview.blocks.length > 0) {
    throw new ValidationError(preview.blocks[0] ?? 'Leave request is blocked by current policy');
  }

  const { date: startDate } = normalizeBusinessDateInput(parsedInput.startDate);
  const { date: endDate } = normalizeBusinessDateInput(parsedInput.endDate);
  const isBackdated =
    Boolean(parsedInput.isBackdated) ||
    (tenantSession.role === 'tenant_admin' && startDate < new Date());
  const effectiveAppliedDate =
    isBackdated && parsedInput.createdAt
      ? normalizeBusinessDateInput(parsedInput.createdAt).date
      : new Date();

  const request = await prisma.$transaction(
    async (tx) => {
    const overlappingRequest = await tx.leaveRequest.findFirst({
      where: {
        tenantId: parsedInput.tenantId,
        employeeId: employee.id,
        status: {
          in: ['pending', 'approved']
        },
        startDate: {
          lte: endDate
        },
        endDate: {
          gte: startDate
        }
      },
      select: {
        id: true
      }
    });

    if (overlappingRequest) {
      throw new ConflictError('You already have a leave request for overlapping dates.');
    }

    const initialApprovalStages = getInitialApprovalStages(policy);
    const createdByNote = isTenantAdminRequest
      ? `Created by tenant admin on behalf of employee${isBackdated ? ' as a backdated entry' : ''}.`
      : null;
    const approvalStatuses = shouldApproveNow
      ? {
          managerApprovalStatus: LeaveApprovalStageStatus.approved,
          hrApprovalStatus: LeaveApprovalStageStatus.approved
        }
      : initialApprovalStages;
    const finalStatus = shouldApproveNow ? LeaveRequestStatus.approved : LeaveRequestStatus.pending;
    const createdRequest = await tx.leaveRequest.create({
      data: {
        tenantId: parsedInput.tenantId,
        employeeId: employee.id,
        leaveTypeId: leaveType.id,
        leaveType: leaveType.name,
        startDate,
        endDate,
        halfDayPlacement,
        reason:
          parsedInput.reason?.trim() ||
          createdByNote ||
          null,
        createdByMembershipId: actorMembershipId,
        isBackdated,
        createdAt: isTenantAdminRequest && isBackdated ? effectiveAppliedDate : undefined,
        status: finalStatus,
        managerApprovalStatus: approvalStatuses.managerApprovalStatus,
        hrApprovalStatus: approvalStatuses.hrApprovalStatus,
        managerReviewReason: shouldApproveNow ? createdByNote : null,
        hrReviewReason: shouldApproveNow ? createdByNote : null,
        reviewReason: shouldApproveNow ? createdByNote : null,
        reviewedByMembershipId: shouldApproveNow ? actorMembershipId : null,
        reviewedAt: shouldApproveNow ? new Date() : null,
        managerReviewedByMembershipId: shouldApproveNow ? actorMembershipId : null,
        managerReviewedAt: shouldApproveNow ? new Date() : null,
        hrReviewedByMembershipId: shouldApproveNow ? actorMembershipId : null,
        hrReviewedAt: shouldApproveNow ? new Date() : null
      },
      include: leaveRequestInclude
    });

    await createLeaveRequestAccounting(tx, {
      tenantId: parsedInput.tenantId,
      employeeId: employee.id,
      requestId: createdRequest.id,
      bucketId: leaveType.bucketId,
      segments: accountingPlan.segments
    });

    if (shouldApproveNow) {
      await markLeaveRequestAccountingConsumed(tx, {
        tenantId: parsedInput.tenantId,
        employeeId: employee.id,
        requestId: createdRequest.id,
        reason: 'Tenant admin created leave as approved'
      });
    }

    await refreshEmployeeLeaveBalanceSnapshot(
      tx,
      parsedInput.tenantId,
      employee.id,
      new Date(),
      policy
    );

    return createdRequest;
    },
    {
      timeout: 20000
    }
  );

  logAuditEvent('Leave request submitted', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    employeeId: employee.id,
    leaveRequestId: request.id,
    tenantTimezone,
    createdByMembershipId: actorMembershipId,
    createdByTenantAdmin: isTenantAdminRequest,
    isBackdated
  });

  await notifyLeaveSubmitted({
    tenantId: parsedInput.tenantId,
    leaveRequestId: request.id,
    actorMembershipId
  });

  const [managerRecipient, hrRecipients] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: employee.id },
      select: {
        manager: {
          select: {
            email: true,
            displayName: true
          }
        }
      }
    }),
    prisma.membership.findMany({
      where: {
        tenantId: parsedInput.tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        user: {
          select: {
            email: true,
            displayName: true
          }
        }
      }
    })
  ]);

  const managerRecipientUser = managerRecipient?.manager ?? null;
  const requestSummary = request as {
    employee: {
      displayName: string;
    };
    leaveType: string;
    startDate: Date;
    endDate: Date;
  };
  const requesterDisplayName = requestSummary.employee.displayName;
  const requestLeaveTypeLabel = requestSummary.leaveType;
  const requestStartDateLabel = requestSummary.startDate.toISOString().slice(0, 10);
  const requestEndDateLabel = requestSummary.endDate.toISOString().slice(0, 10);
  if (managerRecipientUser?.email) {
    const templateData = buildLeaveEmailTemplateData({
      request,
      recipientName: managerRecipientUser.displayName,
      managerName: managerRecipientUser.displayName
    });
    await sendLeaveWorkflowEmail({
      tenantId: parsedInput.tenantId,
      variant: EmailTemplateVariant.manager,
      toEmail: managerRecipientUser.email,
      subjectFallback: 'Leave request submitted',
      body: `${requesterDisplayName} submitted a ${requestLeaveTypeLabel} leave request (${requestStartDateLabel} to ${requestEndDateLabel}).`,
      templateData
    });
  }

  await Promise.all(
    hrRecipients
      .map((membership) => ({
        email: membership.user.email,
        displayName: membership.user.displayName
      }))
      .filter(
        (item): item is { email: string; displayName: string } => Boolean(item.email)
      )
      .map((item) => {
        const templateData = buildLeaveEmailTemplateData({
          request,
          recipientName: item.displayName,
          managerName: managerRecipientUser?.displayName ?? null
        });
        return sendLeaveWorkflowEmail({
          tenantId: parsedInput.tenantId,
          variant: EmailTemplateVariant.hr,
          toEmail: item.email,
          subjectFallback: 'Leave request submitted',
          body: `${requesterDisplayName} submitted a ${requestLeaveTypeLabel} leave request (${requestStartDateLabel} to ${requestEndDateLabel}).`,
          templateData
        });
      })
  );

  return formatLeaveRequest(request);
};

const sendLeaveWorkflowEmail = async (input: {
  tenantId: string;
  variant: EmailTemplateVariant;
  toEmail: string;
  subjectFallback: string;
  body: string;
  templateData?: Record<string, string | number | null | undefined>;
}) =>
  (await isNotificationChannelEnabled(input.tenantId, 'leave_management', 'email'))
    ? sendConfiguredEmail({
        tenantId: input.tenantId,
        category: EmailTemplateCategory.leave_management,
        variant: input.variant,
        toEmail: input.toEmail,
        subjectFallback: input.subjectFallback,
        bodyFallbackHtml: `<p>${input.body}</p>`,
        bodyPlainText: input.body,
        templateData: input.templateData
      })
    : {
        status: 'failed' as const,
        provider: 'emailjs',
        errorMessage: 'Email delivery disabled by tenant preference'
      };

const buildLeaveEmailTemplateData = (input: {
  request: {
    employee?: {
      displayName: string | null;
      id?: string | null;
      employeeCode?: string | null;
      department?: { name: string } | null;
    } | null;
    employeeId: string;
    leaveType: string;
    startDate: Date;
    endDate: Date;
    reason?: string | null;
    status?: LeaveRequestStatus | null;
    managerReviewReason?: string | null;
    hrReviewReason?: string | null;
  };
  managerName?: string | null;
  remarks?: string | null;
  managerRemarks?: string | null;
  hrRemarks?: string | null;
  recipientName?: string | null;
  cancelledBy?: string | null;
  cancelledDate?: Date | null;
  cancellationReason?: string | null;
}) => {
  const request = input.request;
  const employee = request.employee;

  if (!employee) {
    return {
      employee_name: '',
      employee_id: 'Employee does not have code',
      employee_code: 'Employee does not have code',
      department: '',
      leave_type: request.leaveType,
      from_date: request.startDate.toISOString().slice(0, 10),
      to_date: request.endDate.toISOString().slice(0, 10),
      total_days: String(Math.max(1, Math.floor((request.endDate.getTime() - request.startDate.getTime()) / 86_400_000) + 1)),
      reason: request.reason ?? '',
      status: request.status ?? '',
      remarks: input.remarks ?? '',
      manager_remarks: input.managerRemarks ?? request.managerReviewReason ?? '',
      hr_remarks: input.hrRemarks ?? request.hrReviewReason ?? '',
      manager_name: input.managerName ?? '',
      recipient_name: input.recipientName ?? '',
      cancelled_by: input.cancelledBy ?? '',
      cancelled_date: input.cancelledDate?.toISOString().slice(0, 10) ?? '',
      cancellation_reason: input.cancellationReason ?? ''
    };
  }

  const employeeCode = employee.employeeCode?.trim();
  const employeeCodeLabel =
    employeeCode && employeeCode.length > 0
      ? employeeCode
      : 'Employee does not have code';
  const totalDays = Math.max(
    1,
    Math.floor((request.endDate.getTime() - request.startDate.getTime()) / 86_400_000) + 1
  );
  return {
    employee_name: employee.displayName,
    employee_id: employeeCodeLabel,
    employee_code: employeeCodeLabel,
    department: employee.department?.name ?? '',
    leave_type: request.leaveType,
    from_date: request.startDate.toISOString().slice(0, 10),
    to_date: request.endDate.toISOString().slice(0, 10),
    total_days: String(totalDays),
    reason: request.reason ?? '',
    status: request.status ?? '',
    remarks: input.remarks ?? '',
    manager_remarks: input.managerRemarks ?? request.managerReviewReason ?? '',
    hr_remarks: input.hrRemarks ?? request.hrReviewReason ?? '',
    manager_name: input.managerName ?? '',
    recipient_name: input.recipientName ?? '',
    cancelled_by: input.cancelledBy ?? '',
    cancelled_date: input.cancelledDate?.toISOString().slice(0, 10) ?? '',
    cancellation_reason: input.cancellationReason ?? ''
  };
};

export const listEmployeeLeaveRequests = async (
  tenantId: string,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(tenantId, ctx);
  const employee = await getLeaveRequestEmployee({
    tenantId,
    ctx: session
  });

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      employeeId: employee.id
    },
    include: leaveRequestInclude,
    orderBy: [{ createdAt: 'desc' }, { startDate: 'desc' }]
  });

  return requests.map(formatLeaveRequest);
};

export const getLeaveRequestById = async (
  input: {
    tenantId: string;
    requestId: string;
  },
  ctx: LeaveContext
) => {
  const session = ensureTenantSession(ctx);
  ensureTenantScope(input.tenantId, ctx);

  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: input.requestId,
      tenantId: input.tenantId
    },
    include: leaveRequestInclude
  });

  if (!request) {
    throw new NotFoundError('Leave request', input.requestId);
  }

  if (
    session.role === 'employee' &&
    request.employee.membershipId !== session.membershipId
  ) {
    throw new ForbiddenError('Employees can view only their own leave requests');
  }

  return formatLeaveRequest(request);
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
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = previewLeaveRequestSchema.parse(input);

  return (await evaluateLeaveRequest(parsedInput, ctx)).preview;
};

export const listTenantLeaveRequests = async (
  input: z.input<typeof listTenantLeaveRequestsSchema>,
  ctx: LeaveContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = listTenantLeaveRequestsSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);
  const tenantTimezone = await getTenantDefaultTimezone(parsedInput.tenantId);

  const search = parsedInput.search?.toLowerCase();
  const where: Prisma.LeaveRequestWhereInput = {
    tenantId: parsedInput.tenantId,
    status: parsedInput.status,
    employeeId: parsedInput.employeeId,
    leaveType: parsedInput.leaveType
  };

  if (search) {
    where.OR = [
      { leaveType: { contains: search, mode: 'insensitive' } },
      { employee: { displayName: { contains: search, mode: 'insensitive' } } },
      { employee: { email: { contains: search, mode: 'insensitive' } } },
      { employee: { employeeCode: { contains: search, mode: 'insensitive' } } }
    ];
  }

  const orderBy: Prisma.LeaveRequestOrderByWithRelationInput[] = [
    { [parsedInput.sort]: parsedInput.sortDirection },
    { id: 'desc' }
  ];
  const skip = (parsedInput.page - 1) * parsedInput.pageSize;

  const [total, requests, statusGroups, leaveTypeGroups] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({
      where,
      include: leaveRequestListInclude,
      orderBy,
      skip,
      take: parsedInput.pageSize
    }),
    prisma.leaveRequest.groupBy({
      by: ['status'],
      where: {
        tenantId: parsedInput.tenantId
      },
      _count: { _all: true }
    }),
    prisma.leaveRequest.findMany({
      where: { tenantId: parsedInput.tenantId },
      distinct: ['leaveType'],
      select: { leaveType: true },
      orderBy: { leaveType: 'asc' }
    })
  ]);

  return {
    todayDateKey: getDateKeyInTimezone(new Date(), tenantTimezone),
    leaveRequests: requests.map(formatLeaveRequest),
    pagination: {
      page: parsedInput.page,
      pageSize: parsedInput.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / parsedInput.pageSize))
    },
    statusCounts: statusGroups.reduce(
      (counts, group) => ({ ...counts, [group.status]: group._count._all }),
      {
        pending: 0,
        approved: 0,
        declined: 0,
        cancelled: 0
      } as Record<LeaveRequestStatus, number>
    ),
    leaveTypes: leaveTypeGroups.map((group) => group.leaveType)
  };
};

export const getManagerApprovalWorkspace = async (
  tenantId: string,
  ctx: LeaveContext
): Promise<ManagerApprovalWorkspace> => {
  const session = ensureEmployeeSession(ctx);
  ensureTenantScope(tenantId, ctx);

  const [manager, policy, tenantTimezone] = await Promise.all([
    getManagerRecordForSession(session),
    getEffectiveLeavePolicy(tenantId),
    getTenantDefaultTimezone(tenantId)
  ]);
  const directReportIds = manager.directReports.map((report) => report.id);

  if (directReportIds.length === 0) {
    return {
      todayDateKey: getDateKeyInTimezone(new Date(), tenantTimezone),
      policy: {
        approvalMode: policy.approvalMode,
        finalApprovalAuthority: policy.finalApprovalAuthority
      },
      canManagerReview: false,
      actionLabel: 'No direct reports are assigned to this manager yet.',
      summary: {
        directReportsCount: 0,
        pendingCount: 0,
        approvedCount: 0,
        declinedCount: 0,
        cancelledCount: 0
      },
      leaveRequests: []
    };
  }

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      employeeId: {
        in: directReportIds
      }
    },
    include: leaveRequestInclude,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }]
  });

  return {
    todayDateKey: getDateKeyInTimezone(new Date(), tenantTimezone),
    policy: {
      approvalMode: policy.approvalMode,
      finalApprovalAuthority: policy.finalApprovalAuthority
    },
    canManagerReview: true,
    actionLabel: getManagerApprovalActionLabel(policy),
    summary: {
      directReportsCount: directReportIds.length,
      pendingCount: requests.filter((request) => request.status === 'pending').length,
      approvedCount: requests.filter((request) => request.status === 'approved').length,
      declinedCount: requests.filter((request) => request.status === 'declined').length,
      cancelledCount: requests.filter((request) => request.status === 'cancelled').length
    },
    leaveRequests: requests.map(formatLeaveRequest)
  };
};

const reviewManagerApprovalRequestBase = async (
  input: z.input<typeof reviewLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  const session = ensureEmployeeSession(ctx);
  const parsedInput = reviewLeaveRequestSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);

  const [manager, policy] = await Promise.all([
    getManagerRecordForSession(session),
    getEffectiveLeavePolicy(parsedInput.tenantId)
  ]);

  if (!manager.directReports.length) {
    throw new ForbiddenError('Manager approval is available only for users with direct reports');
  }

  const directReportIds = new Set(manager.directReports.map((report) => report.id));
  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: parsedInput.requestId,
      tenantId: parsedInput.tenantId
    },
    include: leaveRequestInclude
  });

  if (!request) {
    throw new NotFoundError('Leave request', parsedInput.requestId);
  }

  if (!directReportIds.has(request.employeeId)) {
    throw new ForbiddenError('Managers can review only leave requests from their direct reports');
  }

  if (!canManagerActOnRequest(request)) {
    throw new ConflictError('Manager approval is not pending for this leave request');
  }

  const nextManagerApprovalStatus =
    parsedInput.status === 'approved'
      ? LeaveApprovalStageStatus.approved
      : LeaveApprovalStageStatus.declined;
  const nextHrApprovalStatus =
    parsedInput.status === 'approved' && policy.approvalMode === 'manager_then_hr'
      ? LeaveApprovalStageStatus.pending
      : request.hrApprovalStatus;
  const finalStatus = resolveFinalLeaveStatus(
    nextManagerApprovalStatus,
    nextHrApprovalStatus
  );
  const managerReviewReason = parsedInput.reviewReason?.trim() || null;
  const finalReviewReason =
    finalStatus === 'declined'
      ? managerReviewReason
      : finalStatus === 'approved'
        ? (request.hrReviewReason ?? managerReviewReason)
        : null;

  const updatedRequest = await prisma.$transaction(async (tx) => {
    const nextRequest = await tx.leaveRequest.update({
      where: {
        id: request.id
      },
      data: {
        status: finalStatus,
        managerApprovalStatus: nextManagerApprovalStatus,
        managerReviewReason: managerReviewReason,
        managerReviewedAt: new Date(),
        managerReviewedByMembershipId: session.membershipId,
        hrApprovalStatus: nextHrApprovalStatus,
        reviewReason: finalReviewReason,
        reviewedAt:
          finalStatus === 'pending'
            ? null
            : new Date(),
        reviewedByMembershipId:
          finalStatus === 'pending'
            ? null
            : session.membershipId
      },
      include: leaveRequestInclude
    });

    if (finalStatus === 'approved') {
      await markLeaveRequestAccountingConsumed(tx, {
        tenantId: parsedInput.tenantId,
        employeeId: request.employeeId,
        requestId: request.id,
        reason: 'Manager approval completed'
      });
    } else if (finalStatus === 'declined') {
      await releaseLeaveRequestAccounting(tx, {
        tenantId: parsedInput.tenantId,
        employeeId: request.employeeId,
        requestId: request.id,
        reason: managerReviewReason,
        source: 'declined'
      });
    }

    await refreshEmployeeLeaveBalanceSnapshot(
      tx,
      parsedInput.tenantId,
      request.employeeId,
      new Date(),
      policy
    );

    return nextRequest;
  });

  logAuditEvent('Leave request reviewed by manager', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveRequestId: request.id,
    status: parsedInput.status
  });

  await notifyLeaveReviewed({
    tenantId: parsedInput.tenantId,
    leaveRequestId: updatedRequest.id,
    actorMembershipId: session.membershipId,
    reviewerRole: 'manager'
  });

  if (updatedRequest.employee.email) {
    const templateData = buildLeaveEmailTemplateData({
      request: updatedRequest,
      recipientName: updatedRequest.employee.displayName,
      remarks: updatedRequest.reviewReason,
      managerName: session.displayName,
      managerRemarks: updatedRequest.managerReviewReason,
      hrRemarks: updatedRequest.hrReviewReason
    });
    await sendLeaveWorkflowEmail({
      tenantId: parsedInput.tenantId,
      variant: EmailTemplateVariant.employee,
      toEmail: updatedRequest.employee.email,
      subjectFallback: 'Leave request updated',
      body: `Your ${updatedRequest.leaveType} leave request was ${updatedRequest.status}.`,
      templateData
    });
  }

  return formatLeaveRequest(updatedRequest);
};

const reviewLeaveRequestBase = async (
  input: z.input<typeof reviewLeaveRequestSchema>,
  ctx: LeaveContext
) => {
  ensureTenantAdmin(ctx);
  const parsedInput = reviewLeaveRequestSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);
  const policy = await getEffectiveLeavePolicy(parsedInput.tenantId);

  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: parsedInput.requestId,
      tenantId: parsedInput.tenantId
    },
    include: leaveRequestInclude
  });

  if (!request) {
    throw new NotFoundError('Leave request', parsedInput.requestId);
  }

  if (!canHrActOnRequest(request)) {
    throw new ConflictError('HR approval is not pending for this leave request');
  }

  if (ctx.scope !== 'platform' && !ctx.membershipId) {
    throw new ForbiddenError('Reviewer membership is required');
  }

  const nextHrApprovalStatus =
    parsedInput.status === 'approved'
      ? LeaveApprovalStageStatus.approved
      : LeaveApprovalStageStatus.declined;
  const finalStatus = resolveFinalLeaveStatus(
    request.managerApprovalStatus,
    nextHrApprovalStatus
  );
  const reviewReason = parsedInput.reviewReason?.trim() || null;

  const updatedRequest = await prisma.$transaction(async (tx) => {
    const nextRequest = await tx.leaveRequest.update({
      where: {
        id: request.id
      },
      data: {
        status: finalStatus,
        hrApprovalStatus: nextHrApprovalStatus,
        hrReviewReason: reviewReason,
        hrReviewedAt: new Date(),
        hrReviewedByMembershipId: ctx.scope === 'platform' ? null : ctx.membershipId,
        reviewReason: finalStatus === 'pending' ? null : reviewReason,
        reviewedAt: finalStatus === 'pending' ? null : new Date(),
        reviewedByMembershipId:
          finalStatus === 'pending'
            ? null
            : ctx.scope === 'platform'
              ? null
              : ctx.membershipId
      },
      include: leaveRequestInclude
    });

    if (finalStatus === 'approved') {
      await markLeaveRequestAccountingConsumed(tx, {
        tenantId: parsedInput.tenantId,
        employeeId: request.employeeId,
        requestId: request.id,
        reason: 'HR approval completed'
      });
    } else if (finalStatus === 'declined') {
      await releaseLeaveRequestAccounting(tx, {
        tenantId: parsedInput.tenantId,
        employeeId: request.employeeId,
        requestId: request.id,
        reason: reviewReason,
        source: 'declined'
      });
    }

    await refreshEmployeeLeaveBalanceSnapshot(
      tx,
      parsedInput.tenantId,
      request.employeeId,
      new Date(),
      policy
    );

    return nextRequest;
  });

  logAuditEvent('Leave request reviewed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveRequestId: request.id,
    status: parsedInput.status
  });

  await notifyLeaveReviewed({
    tenantId: parsedInput.tenantId,
    leaveRequestId: updatedRequest.id,
    actorMembershipId: ctx.scope === 'platform' ? null : ctx.membershipId,
    reviewerRole: 'tenant_admin'
  });

  if (updatedRequest.employee.email) {
    const templateData = buildLeaveEmailTemplateData({
      request: updatedRequest,
      recipientName: updatedRequest.employee.displayName,
      remarks: updatedRequest.reviewReason,
      managerName: updatedRequest.managerReviewedByMembership?.user.displayName ?? null,
      managerRemarks: updatedRequest.managerReviewReason,
      hrRemarks: updatedRequest.hrReviewReason
    });
    await sendLeaveWorkflowEmail({
      tenantId: parsedInput.tenantId,
      variant: EmailTemplateVariant.employee,
      toEmail: updatedRequest.employee.email,
      subjectFallback: 'Leave request updated',
      body: `Your ${updatedRequest.leaveType} leave request was ${updatedRequest.status}.`,
      templateData
    });
  }

  return formatLeaveRequest(updatedRequest);
};

const cancelLeaveRequestBase = async (
  input: z.input<typeof cancelLeaveRequestSchema>,
  ctx: LeaveContext,
  options: {
    actingAs?: 'self' | 'manager';
  } = {}
) => {
  const session = ensureTenantSession(ctx);
  const parsedInput = cancelLeaveRequestSchema.parse(input);
  ensureTenantScope(parsedInput.tenantId, ctx);
  const [policy, tenantTimezone] = await Promise.all([
    getEffectiveLeavePolicy(parsedInput.tenantId),
    getTenantDefaultTimezone(parsedInput.tenantId)
  ]);

  const request = await prisma.leaveRequest.findFirst({
    where: {
      id: parsedInput.requestId,
      tenantId: parsedInput.tenantId
    },
    include: leaveRequestInclude
  });

  if (!request) {
    throw new NotFoundError('Leave request', parsedInput.requestId);
  }

  const now = new Date();
  const isStarted =
    getDateKeyInTimezone(now, tenantTimezone) >= getDateKey(request.startDate);
  let cancelSource: LeaveCancellationSource;

  if (options.actingAs === 'manager') {
    if (session.role !== 'employee') {
      throw new ForbiddenError('Employee manager session required for manager cancellation');
    }
    const manager = await getManagerRecordForSession(session);
    const directReportIds = new Set(manager.directReports.map((report) => report.id));
    if (!directReportIds.has(request.employeeId)) {
      throw new ForbiddenError('Managers can cancel leave only for their direct reports');
    }
    cancelSource = LeaveCancellationSource.manager;
  } else if (session.role === 'employee') {
    if (request.employee.membershipId !== session.membershipId) {
      throw new ForbiddenError('Employees can cancel only their own leave requests');
    }
    cancelSource = LeaveCancellationSource.employee;
  } else if (session.role === 'tenant_admin') {
    cancelSource = LeaveCancellationSource.hr_admin;
  } else {
    throw new ForbiddenError('This session cannot cancel leave requests');
  }

  if (!canCancelLeaveRequestForSource(request, cancelSource, now, tenantTimezone)) {
    throw new ConflictError(
      cancelSource === LeaveCancellationSource.employee
        ? 'Employees can cancel leave only before the leave start date'
        : 'Managers and HR/Admin can cancel leave only from the start date through 7 days after the start date'
    );
  }

  if (isStarted && cancelSource !== LeaveCancellationSource.hr_admin) {
    const overlappingAttendance = await prisma.attendanceDay.findFirst({
      where: {
        tenantId: parsedInput.tenantId,
        employeeId: request.employeeId,
        businessDate: {
          gte: request.startDate,
          lte: request.endDate
        },
        sessions: {
          some: {}
        }
      },
      select: {
        id: true
      }
    });

    if (overlappingAttendance) {
      throw new ConflictError(
        'Attendance is already marked for leave dates. Please correct attendance before cancellation.'
      );
    }
  }

  const cancelReason = parsedInput.reason?.trim() || null;
  if (
    (cancelSource === LeaveCancellationSource.hr_admin ||
      cancelSource === LeaveCancellationSource.manager) &&
    !cancelReason
  ) {
    throw new ValidationError('Cancellation reason is required for manager or HR/Admin');
  }

  const reviewReasonFallback =
    request.reviewReason ??
    (cancelSource === LeaveCancellationSource.employee
      ? 'Cancelled by employee'
      : cancelSource === LeaveCancellationSource.manager
        ? 'Cancelled by manager'
        : 'Cancelled by HR/Admin');
  const cancelledAt = new Date();

  const cancelledRequest = await prisma.$transaction(async (tx) => {
    const transition = await tx.leaveRequest.updateMany({
      where: {
        id: request.id,
        tenantId: parsedInput.tenantId,
        status: {
          in: [LeaveRequestStatus.pending, LeaveRequestStatus.approved]
        }
      },
      data: {
        status: LeaveRequestStatus.cancelled,
        reviewReason: reviewReasonFallback,
        reviewedAt: cancelledAt,
        reviewedByMembershipId: session.membershipId,
        cancelledAt,
        cancelledByMembershipId: session.membershipId,
        cancelReason,
        cancelSource
      }
    });

    if (transition.count !== 1) {
      throw new ConflictError('This leave request has already been reviewed or cancelled');
    }

    await releaseLeaveRequestAccounting(tx, {
      tenantId: parsedInput.tenantId,
      employeeId: request.employeeId,
      requestId: request.id,
      reason: cancelReason,
      source: 'cancelled'
    });

    await refreshEmployeeLeaveBalanceSnapshot(
      tx,
      parsedInput.tenantId,
      request.employeeId,
      new Date(),
      policy
    );

    const nextRequest = await tx.leaveRequest.findUnique({
      where: {
        id: request.id
      },
      include: leaveRequestInclude
    });

    if (!nextRequest) {
      throw new NotFoundError('Leave request', request.id);
    }

    return nextRequest;
  }, {
    timeout: 20000
  });

  logAuditEvent('Leave request cancelled', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    leaveRequestId: request.id,
    cancelSource,
    cancelReason
  });

  await notifyLeaveCancelled({
    tenantId: parsedInput.tenantId,
    leaveRequestId: cancelledRequest.id,
    actorMembershipId: session.membershipId,
    cancelSource
  });

  if (cancelSource === LeaveCancellationSource.employee) {
    const [managerRecipient, hrRecipients] = await Promise.all([
      prisma.employee.findUnique({
        where: { id: request.employeeId },
        select: {
          manager: {
            select: { email: true, displayName: true }
          }
        }
      }),
      prisma.membership.findMany({
        where: {
          tenantId: parsedInput.tenantId,
          role: 'tenant_admin',
          status: 'active'
        },
        select: {
          user: { select: { email: true, displayName: true } }
        }
      })
    ]);

    const managerRecipientUser = managerRecipient?.manager ?? null;
    if (managerRecipientUser?.email) {
      const templateData = buildLeaveEmailTemplateData({
        request: cancelledRequest,
        recipientName: managerRecipientUser.displayName,
        managerName: managerRecipientUser.displayName,
        cancelledBy: session.displayName,
        cancelledDate: cancelledRequest.cancelledAt,
        cancellationReason: cancelledRequest.cancelReason
      });
      await sendLeaveWorkflowEmail({
        tenantId: parsedInput.tenantId,
        variant: EmailTemplateVariant.cancelled,
        toEmail: managerRecipientUser.email,
        subjectFallback: 'Leave request cancelled',
        body: `${cancelledRequest.employee.displayName} cancelled a ${cancelledRequest.leaveType} leave request.`,
        templateData
      });
    }

    await Promise.all(
      hrRecipients
        .map((membership) => ({
          email: membership.user.email,
          displayName: membership.user.displayName
        }))
        .filter((item) => Boolean(item.email))
        .map((item) => {
          const templateData = buildLeaveEmailTemplateData({
            request: cancelledRequest,
            recipientName: item.displayName,
            managerName: managerRecipientUser?.displayName ?? null,
            cancelledBy: session.displayName,
            cancelledDate: cancelledRequest.cancelledAt,
            cancellationReason: cancelledRequest.cancelReason
          });
          return sendLeaveWorkflowEmail({
            tenantId: parsedInput.tenantId,
            variant: EmailTemplateVariant.cancelled,
            toEmail: item.email,
            subjectFallback: 'Leave request cancelled',
            body: `${cancelledRequest.employee.displayName} cancelled a ${cancelledRequest.leaveType} leave request.`,
            templateData
          });
        })
    );
  } else if (cancelledRequest.employee.email) {
    const templateData = buildLeaveEmailTemplateData({
      request: cancelledRequest,
      recipientName: cancelledRequest.employee.displayName,
      cancelledBy: session.displayName,
      cancelledDate: cancelledRequest.cancelledAt,
      cancellationReason: cancelledRequest.cancelReason
    });
    await sendLeaveWorkflowEmail({
      tenantId: parsedInput.tenantId,
      variant: EmailTemplateVariant.cancelled,
      toEmail: cancelledRequest.employee.email,
      subjectFallback: 'Leave request cancelled',
      body: `Your ${cancelledRequest.leaveType} leave request was cancelled.`,
      templateData
    });
  }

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

export const leaveUtils = {
  isOffDayDate,
  getOccurrenceNumberInMonthFromDate,
  isOffDayByResolvedWorkSchedule,
  getLeaveTypeUsageAmount,
  canCancelLeaveRequestForSource
};

// The attendance report only uses approved leave. When a leave request ends up approved, or is cancelled,
// that employee is updated in the saved attendance report for every month the leave covers, right away.
// If that cannot be done the month is marked as changed instead, so the report offers a sync.
const leaveReportRefreshTarget = (
  ctx: LeaveContext,
  request: { tenantId: string; employeeId: string; startDate: string; endDate: string }
) => ({
  tenantId: request.tenantId,
  employeeId: request.employeeId,
  from: request.startDate,
  to: request.endDate,
  membershipId: ctx.scope === 'platform' ? null : ctx.membershipId,
  change: 'leave' as const
});

export const submitLeaveRequest = withEmployeeReportRefresh(submitLeaveRequestBase, (args, request) =>
  request.status === 'approved' ? leaveReportRefreshTarget(args[1], request) : null
);

export const reviewManagerApprovalRequest = withEmployeeReportRefresh(
  reviewManagerApprovalRequestBase,
  (args, request) => (request.status === 'approved' ? leaveReportRefreshTarget(args[1], request) : null)
);

export const reviewLeaveRequest = withEmployeeReportRefresh(reviewLeaveRequestBase, (args, request) =>
  request.status === 'approved' ? leaveReportRefreshTarget(args[1], request) : null
);

export const cancelLeaveRequest = withEmployeeReportRefresh(cancelLeaveRequestBase, (args, request) =>
  leaveReportRefreshTarget(args[1], request)
);
