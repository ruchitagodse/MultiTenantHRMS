import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  assertHireCapability,
  type HireCapabilitySnapshot,
  resolveHireCapabilities
} from '@/modules/hire/hire-authorization.service';
import { computeConversionWindowRemaining } from '@/modules/hire/hire-contracts.service';
import {
  ensureHireTenantScope,
  recordHireActivity,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const hireReportsFilterSchema = z.object({
  clientId: z.string().trim().min(1).optional(),
  requisitionId: z.string().trim().min(1).optional(),
  recruiterMembershipId: z.string().trim().min(1).optional(),
  hiringStream: z.enum(['internal', 'external']).optional(),
  scope: z.enum(['ess', 'tenant']).optional()
});

type FunnelSummary = {
  sourced: number;
  screened: number;
  submitted: number;
  interviewing: number;
  selected: number;
  offered: number;
  accepted: number;
  joined: number;
};

type TimeMetrics = {
  avgDaysToScreen: number | null;
  avgDaysToSubmit: number | null;
  avgDaysToOffer: number | null;
  avgDaysToJoin: number | null;
  submissionSlaTargetDays: number;
  submissionSlaMetCount: number;
  submissionSlaMeasuredCount: number;
  submissionSlaMetPercent: number | null;
};

type GroupRow = {
  id: string;
  label: string;
  secondary: string;
  requisitionsCount: number;
  candidatesCount: number;
  funnel: FunnelSummary;
  conversionFromSourcedPercent: {
    screened: number | null;
    submitted: number | null;
    interviewing: number | null;
    selected: number | null;
    offered: number | null;
    accepted: number | null;
    joined: number | null;
  };
  metrics: TimeMetrics;
};

type BreakdownRow = {
  key: string;
  label: string;
  count: number;
  percent: number | null;
};

type RecruiterProductivityRow = {
  id: string;
  label: string;
  email: string;
  sourced: number;
  submitted: number;
  interviewed: number;
  selected: number;
  offered: number;
  joined: number;
  joinedConversionPercent: number | null;
  avgDaysToSubmit: number | null;
  avgDaysToJoin: number | null;
};

type HireReportScopeMode =
  | 'tenant_wide'
  | 'finance_wide'
  | 'hr_wide'
  | 'account_owned'
  | 'recruiter_owned'
  | 'ess_personal'
  | 'ess_team';

type HireReportAccessProfile = {
  scopeMode: HireReportScopeMode;
  scopeLabel: string;
  canExportSensitive: boolean;
  visibleSections: {
    pipeline: boolean;
    contracts: boolean;
    finance: boolean;
    requisitionHealth: boolean;
  };
};

type ContractBookRow = {
  id: string;
  placementId: string;
  candidateName: string;
  clientName: string;
  clientCode: string;
  requisitionCode: string;
  positionTitle: string;
  placementType: string;
  payrollRelationship: string;
  contractStatus: string;
  currentTermVersion: number | null;
  termStartDate: string | null;
  termEndDate: string | null;
  daysToTermEnd: number | null;
  monthlyBillingRateInr: string | null;
  monthlyCostInr: string | null;
  conversionEligible: boolean;
  conversionWindowEndDate: string | null;
  conversionWindowDaysRemaining: number | null;
  replacementGuaranteeEndDate: string | null;
};

type FinanceBreakdownRow = {
  key: string;
  label: string;
  secondary: string;
  feeEventsTotalInr: string;
  invoicedTotalInr: string;
  collectedTotalInr: string;
  outstandingTotalInr: string;
  creditedTotalInr: string;
};

type RequisitionHealthRow = {
  id: string;
  label: string;
  secondary: string;
  status: string;
  healthStatus: 'on_track' | 'at_risk' | 'stalled' | 'overdue' | 'filled' | 'closed';
  healthReason: string;
  numberOfPositions: number;
  positionsFilled: number;
  openPositionsRemaining: number;
  ageDays: number;
  targetJoiningDate: string | null;
  daysToTarget: number | null;
  sourcedCount: number;
  submittedCount: number;
  interviewingCount: number;
  selectedCount: number;
  offeredCount: number;
  acceptedCount: number;
  joinedCount: number;
};

const DEFAULT_SUBMISSION_SLA_DAYS = 4;
const decimalZero = new Prisma.Decimal(0);
const HIRE_REPORT_EXPORT_WINDOW_MINUTES = 15;
const HIRE_REPORT_EXPORT_MAX_ATTEMPTS = 5;

const ensureHireReportsAccess = async (tenantId: string, ctx: HireContext, isEss = false) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  if (
    !isEss &&
    !capabilities.isTenantAdmin &&
    capabilities.roles.length === 0
  ) {
    assertHireCapability(capabilities, 'canViewHireManagement');
  }

  return capabilities;
};

const buildHireReportAccessProfile = (
  ctx: HireContext,
  capabilities: HireCapabilitySnapshot,
  isEss = false,
  isManager = false
): HireReportAccessProfile => {
  if (isEss) {
    return {
      scopeMode: isManager ? 'ess_team' : 'ess_personal',
      scopeLabel: isManager ? 'Team recruitment view' : 'Personal recruitment view',
      canExportSensitive: false,
      visibleSections: {
        pipeline: true,
        contracts: false,
        finance: false,
        requisitionHealth: true
      }
    };
  }

  if (capabilities.isTenantAdmin || capabilities.canViewHireManagement) {
    return {
      scopeMode: 'tenant_wide',
      scopeLabel: 'Tenant-wide view',
      canExportSensitive: true,
      visibleSections: {
        pipeline: true,
        contracts: true,
        finance: true,
        requisitionHealth: true
      }
    };
  }

  if (capabilities.canRunHireFinance) {
    return {
      scopeMode: 'finance_wide',
      scopeLabel: 'Finance-wide operational view',
      canExportSensitive: false,
      visibleSections: {
        pipeline: false,
        contracts: true,
        finance: true,
        requisitionHealth: false
      }
    };
  }

  if (capabilities.canManageHireOnboarding && !capabilities.canManageHireRecruitment) {
    return {
      scopeMode: 'hr_wide',
      scopeLabel: 'HR-wide operational view',
      canExportSensitive: false,
      visibleSections: {
        pipeline: false,
        contracts: true,
        finance: false,
        requisitionHealth: true
      }
    };
  }

  if (ctx.scope === 'tenant' && capabilities.roles.includes('account_manager')) {
    return {
      scopeMode: 'account_owned',
      scopeLabel: 'Assigned account view',
      canExportSensitive: false,
      visibleSections: {
        pipeline: true,
        contracts: true,
        finance: false,
        requisitionHealth: true
      }
    };
  }

  return {
    scopeMode: 'recruiter_owned',
    scopeLabel: 'Owned recruitment view',
    canExportSensitive: false,
    visibleSections: {
      pipeline: true,
      contracts: false,
      finance: false,
      requisitionHealth: true
    }
  };
};

const differenceInDays = (start: Date | null | undefined, end: Date | null | undefined) => {
  if (!start || !end) {
    return null;
  }

  const startAt = new Date(start);
  const endAt = new Date(end);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return null;
  }

  return Math.max(0, Math.round((endAt.getTime() - startAt.getTime()) / (1000 * 60 * 60 * 24)));
};

const average = (values: Array<number | null | undefined>) => {
  const normalized = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (normalized.length === 0) {
    return null;
  }

  return Number((normalized.reduce((sum, value) => sum + value, 0) / normalized.length).toFixed(1));
};

const percent = (value: number, base: number) => {
  if (base <= 0) {
    return null;
  }

  return Number(((value / base) * 100).toFixed(1));
};

const startOfDay = (value: Date) => {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
};

const addDays = (value: Date, days: number) => {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
};

const signedDayDifference = (from: Date | null | undefined, to: Date | null | undefined) => {
  if (!from || !to) {
    return null;
  }

  const left = startOfDay(new Date(from));
  const right = startOfDay(new Date(to));
  if (Number.isNaN(left.getTime()) || Number.isNaN(right.getTime())) {
    return null;
  }

  return Math.round((right.getTime() - left.getTime()) / (1000 * 60 * 60 * 24));
};

const decimalFrom = (value: Prisma.Decimal | string | number | null | undefined) => {
  if (value === null || value === undefined) {
    return decimalZero;
  }

  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
};

const decimalString = (value: Prisma.Decimal | string | number | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  return decimalFrom(value).toFixed(2);
};

const bucketForAging = (dueDate: Date, today = startOfDay(new Date())) => {
  const diffDays = signedDayDifference(dueDate, today);
  if (diffDays === null || diffDays <= 0) {
    return 'current' as const;
  }
  if (diffDays <= 30) {
    return '1_30' as const;
  }
  if (diffDays <= 60) {
    return '31_60' as const;
  }
  if (diffDays <= 90) {
    return '61_90' as const;
  }
  return '90_plus' as const;
};

const allocateInvoicePortion = (
  total: Prisma.Decimal | string | number | null | undefined,
  lineAmount: Prisma.Decimal | string | number | null | undefined,
  subtotal: Prisma.Decimal | string | number | null | undefined
) => {
  const normalizedSubtotal = decimalFrom(subtotal);
  if (normalizedSubtotal.lte(decimalZero)) {
    return decimalZero;
  }

  return decimalFrom(total).mul(decimalFrom(lineAmount)).div(normalizedSubtotal);
};

const resolveRequisitionHealthStatus = ({
  requisitionStatus,
  openPositionsRemaining,
  ageDays,
  daysToTarget,
  sourcedCount,
  submittedCount,
  interviewingCount,
  joinedCount
}: {
  requisitionStatus: string;
  openPositionsRemaining: number;
  ageDays: number;
  daysToTarget: number | null;
  sourcedCount: number;
  submittedCount: number;
  interviewingCount: number;
  joinedCount: number;
}) => {
  if (requisitionStatus === 'closed' || requisitionStatus === 'cancelled') {
    return {
      healthStatus: 'closed' as const,
      healthReason: requisitionStatus === 'closed' ? 'Closed by team' : 'Cancelled before fulfillment'
    };
  }

  if (openPositionsRemaining <= 0) {
    return {
      healthStatus: 'filled' as const,
      healthReason: joinedCount > 0 ? 'Target fulfilled with joined candidates' : 'Positions filled'
    };
  }

  if (daysToTarget !== null && daysToTarget < 0) {
    return {
      healthStatus: 'overdue' as const,
      healthReason: 'Target joining date has passed with open positions remaining'
    };
  }

  if (submittedCount === 0 && ageDays >= 10) {
    return {
      healthStatus: 'stalled' as const,
      healthReason: sourcedCount === 0 ? 'No sourcing movement yet' : 'No submissions after prolonged sourcing'
    };
  }

  if (interviewingCount === 0 && submittedCount > 0 && ageDays >= 14) {
    return {
      healthStatus: 'stalled' as const,
      healthReason: 'Submitted profiles are not progressing to interview rounds'
    };
  }

  if ((daysToTarget !== null && daysToTarget <= 7 && openPositionsRemaining > 0) || submittedCount < openPositionsRemaining) {
    return {
      healthStatus: 'at_risk' as const,
      healthReason: 'Pipeline depth looks thin against the remaining positions'
    };
  }

  return {
    healthStatus: 'on_track' as const,
    healthReason: 'Pipeline is moving and target dates are still workable'
  };
};

const buildEmptyFunnel = (): FunnelSummary => ({
  sourced: 0,
  screened: 0,
  submitted: 0,
  interviewing: 0,
  selected: 0,
  offered: 0,
  accepted: 0,
  joined: 0
});

const funnelFromLinks = (
  links: Array<{
    screenings: Array<{ screeningDate: Date }>;
    submissions: Array<{ submittedAt: Date }>;
    interviewRounds: Array<{ id: string }>;
    selection: { decision: string } | null;
    offers: Array<{ status: string }>;
    onboardingCases: Array<{ overallStatus: string; joining: { joiningDate: Date; status: string } | null }>;
    placement: { id: string } | null;
  }>
) => {
  const funnel = buildEmptyFunnel();

  links.forEach((link) => {
    funnel.sourced += 1;

    if (link.screenings.length > 0) {
      funnel.screened += 1;
    }

    if (link.submissions.length > 0) {
      funnel.submitted += 1;
    }

    if (link.interviewRounds.length > 0) {
      funnel.interviewing += 1;
    }

    if (link.selection?.decision === 'recommended' || link.selection?.decision === 'approved') {
      funnel.selected += 1;
    }

    if (link.offers.some((offer) => offer.status !== 'superseded')) {
      funnel.offered += 1;
    }

    if (link.offers.some((offer) => offer.status === 'accepted')) {
      funnel.accepted += 1;
    }

    if (
      link.placement ||
      link.onboardingCases.some(
        (onboardingCase) =>
          onboardingCase.joining?.status === 'joined' ||
          onboardingCase.overallStatus === 'joined' ||
          onboardingCase.overallStatus === 'completed'
      )
    ) {
      funnel.joined += 1;
    }
  });

  return funnel;
};

const buildTimeMetrics = (
  links: Array<{
    applicationDate: Date;
    screenings: Array<{ screeningDate: Date }>;
    submissions: Array<{ submittedAt: Date }>;
    offers: Array<{ createdAt: Date; approvedAt: Date | null; releasedAt: Date | null; status: string }>;
    onboardingCases: Array<{ joining: { joiningDate: Date; status: string } | null }>;
  }>
): TimeMetrics => {
  const screenDays = links.map((link) => differenceInDays(link.applicationDate, link.screenings[0]?.screeningDate));
  const submitDays = links.map((link) => differenceInDays(link.applicationDate, link.submissions[0]?.submittedAt));
  const offerDays = links.map((link) => {
    const firstOffer = link.offers[0];
    const issuedAt = firstOffer?.releasedAt ?? firstOffer?.approvedAt ?? firstOffer?.createdAt ?? null;
    return differenceInDays(link.applicationDate, issuedAt);
  });
  const joinDays = links.map((link) =>
    differenceInDays(link.applicationDate, link.onboardingCases.find((entry) => entry.joining?.joiningDate)?.joining?.joiningDate)
  );

  const measuredSubmitDays = submitDays.filter((value): value is number => typeof value === 'number');

  return {
    avgDaysToScreen: average(screenDays),
    avgDaysToSubmit: average(submitDays),
    avgDaysToOffer: average(offerDays),
    avgDaysToJoin: average(joinDays),
    submissionSlaTargetDays: DEFAULT_SUBMISSION_SLA_DAYS,
    submissionSlaMetCount: measuredSubmitDays.filter((value) => value <= DEFAULT_SUBMISSION_SLA_DAYS).length,
    submissionSlaMeasuredCount: measuredSubmitDays.length,
    submissionSlaMetPercent: percent(
      measuredSubmitDays.filter((value) => value <= DEFAULT_SUBMISSION_SLA_DAYS).length,
      measuredSubmitDays.length
    )
  };
};

const buildGroupRow = ({
  id,
  label,
  secondary,
  requisitionsCount,
  links
}: {
  id: string;
  label: string;
  secondary: string;
  requisitionsCount: number;
  links: Array<{
    applicationDate: Date;
    screenings: Array<{ screeningDate: Date }>;
    submissions: Array<{ submittedAt: Date }>;
    interviewRounds: Array<{ id: string }>;
    selection: { decision: string } | null;
    offers: Array<{ createdAt: Date; approvedAt: Date | null; releasedAt: Date | null; status: string }>;
    onboardingCases: Array<{ overallStatus: string; joining: { joiningDate: Date; status: string } | null }>;
    placement: { id: string } | null;
  }>;
}): GroupRow => {
  const funnel = funnelFromLinks(links);
  const metrics = buildTimeMetrics(links);

  return {
    id,
    label,
    secondary,
    requisitionsCount,
    candidatesCount: links.length,
    funnel,
    conversionFromSourcedPercent: {
      screened: percent(funnel.screened, funnel.sourced),
      submitted: percent(funnel.submitted, funnel.sourced),
      interviewing: percent(funnel.interviewing, funnel.sourced),
      selected: percent(funnel.selected, funnel.sourced),
      offered: percent(funnel.offered, funnel.sourced),
      accepted: percent(funnel.accepted, funnel.sourced),
      joined: percent(funnel.joined, funnel.sourced)
    },
    metrics
  };
};

const sortGroupRows = (rows: GroupRow[]) =>
  [...rows].sort((left, right) => {
    if (right.candidatesCount !== left.candidatesCount) {
      return right.candidatesCount - left.candidatesCount;
    }

    return left.label.localeCompare(right.label);
  });

export const listHirePipelineReports = async (
  tenantId: string,
  ctx: HireContext,
  filters: z.input<typeof hireReportsFilterSchema> = {}
) => {
  const parsedFilters = hireReportsFilterSchema.parse(filters);
  const isEss = parsedFilters.scope === 'ess';

  let isManager = false;
  let employee: {
    id: string;
    departmentId: string | null;
    directReports: Array<{ id: string; membershipId: string | null }>;
  } | null = null;

  if (ctx.scope === 'tenant') {
    if (isEss) {
      employee = await prisma.employee.findFirst({
        where: {
          tenantId,
          membershipId: ctx.membershipId
        },
        include: {
          directReports: {
            where: {
              employmentStatus: { not: 'terminated' }
            }
          }
        }
      });
      if (!employee) {
        throw new ForbiddenError('Active employee record required to access ESS reports');
      }
      isManager = employee.directReports.length > 0;
    }
  }

  const capabilities = await ensureHireReportsAccess(tenantId, ctx, isEss);
  const accessProfile = buildHireReportAccessProfile(ctx, capabilities, isEss, isManager);

  let scopedClientIds: string[] | null = null;
  let scopedRequisitionIds: string[] | null = null;
  let scopedRecruiterMembershipId: string | null = null;

  if (ctx.scope === 'tenant') {
    if (isEss) {
      if (accessProfile.scopeMode === 'ess_personal') {
        const ownedRequisitions = await prisma.hireRequisition.findMany({
          where: {
            tenantId,
            OR: [
              { createdByMembershipId: ctx.membershipId },
              { accountOwnerMembershipId: ctx.membershipId },
              { reportingManagerEmployeeId: employee!.id },
              {
                candidateLinks: {
                  some: {
                    ownerMembershipId: ctx.membershipId
                  }
                }
              }
            ]
          },
          select: {
            id: true
          }
        });
        scopedRequisitionIds = ownedRequisitions.map((requisition) => requisition.id);
      } else if (accessProfile.scopeMode === 'ess_team') {
        const teamEmployeeIds = [employee!.id, ...employee!.directReports.map((dr: { id: string }) => dr.id)];
        const teamMembershipIds = [
          ctx.membershipId,
          ...employee!.directReports.filter((dr: { membershipId: string | null }) => dr.membershipId).map((dr: { membershipId: string | null }) => dr.membershipId as string)
        ];
        const ownedRequisitions = await prisma.hireRequisition.findMany({
          where: {
            tenantId,
            OR: [
              { createdByMembershipId: { in: teamMembershipIds } },
              { accountOwnerMembershipId: { in: teamMembershipIds } },
              { reportingManagerEmployeeId: { in: teamEmployeeIds } },
              ...(employee!.departmentId ? [{ departmentId: employee!.departmentId }] : []),
              {
                candidateLinks: {
                  some: {
                    ownerMembershipId: { in: teamMembershipIds }
                  }
                }
              }
            ]
          },
          select: {
            id: true
          }
        });
        scopedRequisitionIds = ownedRequisitions.map((requisition) => requisition.id);
      }
    } else {
      if (accessProfile.scopeMode === 'account_owned') {
        const ownedClients = await prisma.hireClient.findMany({
          where: {
            tenantId,
            accountOwnerMembershipId: ctx.membershipId
          },
          select: {
            id: true
          }
        });
        scopedClientIds = ownedClients.map((client) => client.id);
      } else if (accessProfile.scopeMode === 'recruiter_owned') {
        scopedRecruiterMembershipId = ctx.membershipId;
        const ownedRequisitions = await prisma.hireRequisition.findMany({
          where: {
            tenantId,
            OR: [
              {
                createdByMembershipId: ctx.membershipId
              },
              {
                accountOwnerMembershipId: ctx.membershipId
              },
              {
                candidateLinks: {
                  some: {
                    ownerMembershipId: ctx.membershipId
                  }
                }
              }
            ]
          },
          select: {
            id: true
          }
        });
        scopedRequisitionIds = ownedRequisitions.map((requisition) => requisition.id);
      }
    }
  }

  const requisitions = await prisma.hireRequisition.findMany({
    where: {
      tenantId,
      ...(parsedFilters.clientId ? { clientId: parsedFilters.clientId } : {}),
      ...(parsedFilters.requisitionId ? { id: parsedFilters.requisitionId } : {}),
      ...(parsedFilters.hiringStream ? { hiringStream: parsedFilters.hiringStream } : {}),
      ...(scopedClientIds ? { clientId: { in: scopedClientIds.length > 0 ? scopedClientIds : ['__none__'] } } : {}),
      ...(scopedRequisitionIds ? { id: { in: scopedRequisitionIds.length > 0 ? scopedRequisitionIds : ['__none__'] } } : {})
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      accountOwner: {
        select: {
          id: true,
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      candidateLinks: {
        where:
          parsedFilters.recruiterMembershipId || scopedRecruiterMembershipId
            ? {
                ownerMembershipId: parsedFilters.recruiterMembershipId ?? scopedRecruiterMembershipId ?? undefined
              }
            : undefined,
        include: {
          sourceChannel: {
            select: {
              id: true,
              channel: true
            }
          },
          owner: {
            select: {
              id: true,
              user: {
                select: {
                  displayName: true,
                  email: true
                }
              }
            }
          },
          screenings: {
            orderBy: {
              screeningDate: 'asc'
            },
            select: {
              screeningDate: true,
              outcome: true,
              reason: {
                select: {
                  id: true,
                  value: true,
                  category: true,
                  reasonKind: true
                }
              }
            }
          },
          submissions: {
            orderBy: {
              submittedAt: 'asc'
            },
            select: {
              submittedAt: true
            }
          },
          interviewRounds: {
            select: {
              id: true,
              status: true,
              outcomeReason: {
                select: {
                  id: true,
                  value: true,
                  category: true,
                  reasonKind: true
                }
              }
            }
          },
          selection: {
            select: {
              decision: true,
              clientConfirmationStatus: true
            }
          },
          offers: {
            orderBy: {
              createdAt: 'asc'
            },
            select: {
              status: true,
              createdAt: true,
              approvedAt: true,
              releasedAt: true,
              respondedAt: true
            }
          },
          onboardingCases: {
            select: {
              overallStatus: true,
              joining: {
                select: {
                  joiningDate: true,
                  status: true
                }
              }
            }
          },
          placement: {
            select: {
              id: true
            }
          }
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  const visibleRequisitions = parsedFilters.recruiterMembershipId
    ? requisitions.filter((requisition) => requisition.candidateLinks.length > 0)
    : requisitions;

  const allLinks = visibleRequisitions.flatMap((requisition) => requisition.candidateLinks);
  const summaryRow = buildGroupRow({
    id: 'summary',
    label: 'Tenant total',
    secondary: 'All visible requisitions in scope',
    requisitionsCount: visibleRequisitions.length,
    links: allLinks
  });

  const byRequisition = sortGroupRows(
    visibleRequisitions.map((requisition) =>
      buildGroupRow({
        id: requisition.id,
        label: `${requisition.requisitionCode} / ${requisition.positionTitle}`,
        secondary: `${requisition.client.name} (${requisition.client.code})`,
        requisitionsCount: 1,
        links: requisition.candidateLinks
      })
    )
  );

  const clientGroups = new Map<
    string,
    {
      label: string;
      secondary: string;
      requisitionIds: Set<string>;
      links: typeof allLinks;
    }
  >();

  const recruiterGroups = new Map<
    string,
    {
      label: string;
      secondary: string;
      requisitionIds: Set<string>;
      links: typeof allLinks;
    }
  >();

  visibleRequisitions.forEach((requisition) => {
    const clientEntry = clientGroups.get(requisition.client.id) ?? {
      label: requisition.client.name,
      secondary: requisition.client.code,
      requisitionIds: new Set<string>(),
      links: []
    };
    clientEntry.requisitionIds.add(requisition.id);
    clientEntry.links.push(...requisition.candidateLinks);
    clientGroups.set(requisition.client.id, clientEntry);

    requisition.candidateLinks.forEach((link) => {
      const recruiterId = link.owner?.id ?? 'unassigned';
      const recruiterLabel = link.owner?.user.displayName?.trim() || link.owner?.user.email?.trim() || 'Unassigned';
      const recruiterSecondary = link.owner?.user.email?.trim() || 'No recruiter owner assigned';
      const recruiterEntry = recruiterGroups.get(recruiterId) ?? {
        label: recruiterLabel,
        secondary: recruiterSecondary,
        requisitionIds: new Set<string>(),
        links: []
      };
      recruiterEntry.requisitionIds.add(requisition.id);
      recruiterEntry.links.push(link);
      recruiterGroups.set(recruiterId, recruiterEntry);
    });
  });

  const byClient = sortGroupRows(
    Array.from(clientGroups.entries()).map(([clientId, entry]) =>
      buildGroupRow({
        id: clientId,
        label: entry.label,
        secondary: entry.secondary,
        requisitionsCount: entry.requisitionIds.size,
        links: entry.links
      })
    )
  );

  const byRecruiter = sortGroupRows(
    Array.from(recruiterGroups.entries()).map(([recruiterId, entry]) =>
      buildGroupRow({
        id: recruiterId,
        label: entry.label,
        secondary: entry.secondary,
        requisitionsCount: entry.requisitionIds.size,
        links: entry.links
      })
    )
  );

  const allScreenings = allLinks.flatMap((link) => link.screenings);
  const allInterviewRounds = allLinks.flatMap((link) => link.interviewRounds);

  const rejectionReasonMap = new Map<string, { label: string; category: string | null; count: number }>();
  const addReason = (reason: { value?: string | null; category?: string | null } | null | undefined) => {
    const label = reason?.value?.trim();
    if (!label) {
      return;
    }
    const key = `${reason?.category ?? ''}::${label}`;
    const existing = rejectionReasonMap.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    rejectionReasonMap.set(key, {
      label,
      category: reason?.category ?? null,
      count: 1
    });
  };

  allScreenings.forEach((screening) => {
    if (screening.outcome === 'rejected') {
      addReason(screening.reason);
    }
  });
  allInterviewRounds.forEach((round) => {
    if (round.status === 'rejected') {
      addReason(round.outcomeReason);
    }
  });
  const totalRejections =
    allScreenings.filter((screening) => screening.outcome === 'rejected').length +
    allInterviewRounds.filter((round) => round.status === 'rejected').length;

  const rejectionReasons: Array<BreakdownRow & { category: string | null }> = [...rejectionReasonMap.entries()]
    .map(([key, value]) => ({
      key,
      label: value.label,
      category: value.category,
      count: value.count,
      percent: percent(value.count, totalRejections)
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));

  const sourceMap = new Map<string, { label: string; sourced: number; joined: number; submitted: number }>();
  allLinks.forEach((link) => {
    const key = link.sourceChannel?.id ?? 'unknown';
    const label = link.sourceChannel?.channel?.trim() || 'Source not set';
    const existing = sourceMap.get(key) ?? { label, sourced: 0, joined: 0, submitted: 0 };
    existing.sourced += 1;
    if (link.submissions.length > 0) {
      existing.submitted += 1;
    }
    if (
      link.placement ||
      link.onboardingCases.some(
        (entry) =>
          entry.joining?.status === 'joined' ||
          entry.overallStatus === 'joined' ||
          entry.overallStatus === 'completed'
      )
    ) {
      existing.joined += 1;
    }
    sourceMap.set(key, existing);
  });

  const sourceEffectiveness: Array<
    BreakdownRow & {
      submittedCount: number;
      joinedCount: number;
    }
  > = [...sourceMap.entries()]
    .map(([key, value]) => ({
      key,
      label: value.label,
      count: value.sourced,
      percent: percent(value.joined, value.sourced),
      submittedCount: value.submitted,
      joinedCount: value.joined
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));

  const recruiterProductivity: RecruiterProductivityRow[] = Array.from(recruiterGroups.entries())
    .filter(([id]) => id !== 'unassigned')
    .map(([id, entry]) => {
      const funnel = funnelFromLinks(entry.links);
      const metrics = buildTimeMetrics(entry.links);
      return {
        id,
        label: entry.label,
        email: entry.secondary,
        sourced: funnel.sourced,
        submitted: funnel.submitted,
        interviewed: funnel.interviewing,
        selected: funnel.selected,
        offered: funnel.offered,
        joined: funnel.joined,
        joinedConversionPercent: percent(funnel.joined, funnel.sourced),
        avgDaysToSubmit: metrics.avgDaysToSubmit,
        avgDaysToJoin: metrics.avgDaysToJoin
      };
    })
    .sort((left, right) => right.joined - left.joined || right.sourced - left.sourced || left.label.localeCompare(right.label));

  const internalRejectedCount = visibleRequisitions
    .filter((req) => req.hiringStream === 'internal')
    .flatMap((req) => req.candidateLinks)
    .filter((link) => link.selection?.decision === 'not_approved' || link.status === 'rejected').length;
  const externalRejectedCount = visibleRequisitions
    .filter((req) => req.hiringStream === 'external')
    .flatMap((req) => req.candidateLinks)
    .filter((link) => link.selection?.decision === 'not_approved' || link.status === 'rejected').length;

  const scopedVisibleRequisitionIds = visibleRequisitions.map((requisition) => requisition.id);

  const [contracts, feeEvents] = await Promise.all([
    accessProfile.visibleSections.contracts
      ? prisma.hireContract.findMany({
      where: {
        tenantId,
        ...(parsedFilters.clientId ? { clientId: parsedFilters.clientId } : {}),
        placement: {
          candidateRequisition: {
            requisitionId: {
              in: scopedVisibleRequisitionIds.length > 0 ? scopedVisibleRequisitionIds : ['__none__']
            }
          }
        }
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            code: true
          }
        },
        currentTerm: true,
        placement: {
          select: {
            id: true,
            placementType: true,
            payrollRelationship: true,
            placementDate: true,
            replacementGuaranteeStartDate: true,
            replacementGuaranteeDays: true,
            offer: {
              select: {
                respondedAt: true
              }
            },
            candidateRequisition: {
              select: {
                candidate: {
                  select: {
                    fullName: true
                  }
                },
                requisition: {
                  select: {
                    requisitionCode: true,
                    positionTitle: true
                  }
                }
              }
            }
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    })
      : Promise.resolve([]),
    accessProfile.visibleSections.finance
      ? prisma.hireFeeEvent.findMany({
      where: {
        tenantId,
        ...(parsedFilters.clientId ? { clientId: parsedFilters.clientId } : {}),
        placement: {
          candidateRequisition: {
            requisitionId: {
              in: scopedVisibleRequisitionIds.length > 0 ? scopedVisibleRequisitionIds : ['__none__']
            }
          }
        }
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            code: true
          }
        },
        placement: {
          select: {
            placementType: true,
            candidateRequisition: {
              select: {
                requisition: {
                  select: {
                    id: true,
                    requisitionCode: true,
                    positionTitle: true
                  }
                }
              }
            }
          }
        },
        invoiceLines: {
          select: {
            amountInr: true,
            invoice: {
              select: {
                id: true,
                invoiceNumber: true,
                dueDate: true,
                subtotalInr: true,
                balanceInr: true,
                payments: {
                  select: {
                    amountInr: true
                  }
                },
                creditNotes: {
                  select: {
                    amountInr: true
                  }
                }
              }
            }
          }
        }
      }
    })
      : Promise.resolve([])
  ]);

  const today = startOfDay(new Date());
  const contractBook: ContractBookRow[] = contracts.map((contract) => {
    const termEndDate = contract.currentTerm?.endDate ?? null;
    const conversionWindow = computeConversionWindowRemaining(
      {
        id: contract.id,
        conversionEligible: contract.conversionEligible,
        windowBasis: contract.windowBasis,
        windowDays: contract.windowDays,
        placement: {
          placementDate: contract.placement.placementDate,
          offer: {
            respondedAt: contract.placement.offer?.respondedAt ?? null
          }
        },
        currentTerm: contract.currentTerm
          ? {
              startDate: contract.currentTerm.startDate,
              endDate: contract.currentTerm.endDate
            }
          : null
      },
      today
    );
    const guaranteeEndDate =
      contract.placement.replacementGuaranteeStartDate && contract.placement.replacementGuaranteeDays !== null
        ? addDays(contract.placement.replacementGuaranteeStartDate, contract.placement.replacementGuaranteeDays)
        : null;

    return {
      id: contract.id,
      placementId: contract.placement.id,
      candidateName: contract.placement.candidateRequisition.candidate.fullName,
      clientName: contract.client.name,
      clientCode: contract.client.code,
      requisitionCode: contract.placement.candidateRequisition.requisition.requisitionCode,
      positionTitle: contract.placement.candidateRequisition.requisition.positionTitle,
      placementType: contract.placement.placementType,
      payrollRelationship: contract.placement.payrollRelationship,
      contractStatus: contract.status,
      currentTermVersion: contract.currentTerm?.version ?? null,
      termStartDate: contract.currentTerm?.startDate.toISOString() ?? null,
      termEndDate: termEndDate?.toISOString() ?? null,
      daysToTermEnd: signedDayDifference(today, termEndDate),
      monthlyBillingRateInr: decimalString(contract.clientBillingRateMonthlyInr),
      monthlyCostInr: decimalString(contract.candidateCostMonthlyInr),
      conversionEligible: contract.conversionEligible,
      conversionWindowEndDate: conversionWindow.windowEndDate?.toISOString() ?? null,
      conversionWindowDaysRemaining: conversionWindow.daysRemaining,
      replacementGuaranteeEndDate: guaranteeEndDate?.toISOString() ?? null
    };
  });

  const contractSummary = {
    totalContracts: contractBook.length,
    activeContracts: contractBook.filter((contract) => contract.contractStatus === 'active').length,
    endingIn30Days: contractBook.filter(
      (contract) => contract.daysToTermEnd !== null && contract.daysToTermEnd >= 0 && contract.daysToTermEnd <= 30
    ).length,
    onHoldContracts: contractBook.filter((contract) => contract.contractStatus === 'on_hold').length,
    conversionDueIn30Days: contractBook.filter(
      (contract) =>
        contract.conversionEligible &&
        contract.conversionWindowDaysRemaining !== null &&
        contract.conversionWindowDaysRemaining >= 0 &&
        contract.conversionWindowDaysRemaining <= 30
    ).length
  };

  const financeSummary = {
    feeEventsTotalInr: decimalZero,
    invoicedTotalInr: decimalZero,
    collectedTotalInr: decimalZero,
    outstandingTotalInr: decimalZero,
    creditedTotalInr: decimalZero,
    aging: {
      current: decimalZero,
      days1To30: decimalZero,
      days31To60: decimalZero,
      days61To90: decimalZero,
      days90Plus: decimalZero
    }
  };
  const financeByClient = new Map<string, { label: string; secondary: string; feeEventsTotalInr: Prisma.Decimal; invoicedTotalInr: Prisma.Decimal; collectedTotalInr: Prisma.Decimal; outstandingTotalInr: Prisma.Decimal; creditedTotalInr: Prisma.Decimal }>();
  const financeByModel = new Map<string, { label: string; secondary: string; feeEventsTotalInr: Prisma.Decimal; invoicedTotalInr: Prisma.Decimal; collectedTotalInr: Prisma.Decimal; outstandingTotalInr: Prisma.Decimal; creditedTotalInr: Prisma.Decimal }>();

  feeEvents.forEach((event) => {
    const feeAmount = decimalFrom(event.computedAmountInr);
    let invoicedAmount = decimalZero;
    let collectedAmount = decimalZero;
    let outstandingAmount = decimalZero;
    let creditedAmount = decimalZero;

    event.invoiceLines.forEach((line) => {
      const lineAmount = decimalFrom(line.amountInr);
      const invoiceSubtotal = line.invoice.subtotalInr;
      invoicedAmount = invoicedAmount.plus(lineAmount);

      const invoicePaymentsTotal = line.invoice.payments.reduce(
        (sum, payment) => sum.plus(decimalFrom(payment.amountInr)),
        decimalZero
      );
      const invoiceCreditsTotal = line.invoice.creditNotes.reduce(
        (sum, creditNote) => sum.plus(decimalFrom(creditNote.amountInr)),
        decimalZero
      );

      const allocatedCollected = allocateInvoicePortion(invoicePaymentsTotal, lineAmount, invoiceSubtotal);
      const allocatedOutstanding = allocateInvoicePortion(line.invoice.balanceInr, lineAmount, invoiceSubtotal);
      const allocatedCredited = allocateInvoicePortion(invoiceCreditsTotal, lineAmount, invoiceSubtotal);

      collectedAmount = collectedAmount.plus(allocatedCollected);
      outstandingAmount = outstandingAmount.plus(allocatedOutstanding);
      creditedAmount = creditedAmount.plus(allocatedCredited);

      const bucket = bucketForAging(line.invoice.dueDate, today);
      if (bucket === 'current') {
        financeSummary.aging.current = financeSummary.aging.current.plus(allocatedOutstanding);
      } else if (bucket === '1_30') {
        financeSummary.aging.days1To30 = financeSummary.aging.days1To30.plus(allocatedOutstanding);
      } else if (bucket === '31_60') {
        financeSummary.aging.days31To60 = financeSummary.aging.days31To60.plus(allocatedOutstanding);
      } else if (bucket === '61_90') {
        financeSummary.aging.days61To90 = financeSummary.aging.days61To90.plus(allocatedOutstanding);
      } else {
        financeSummary.aging.days90Plus = financeSummary.aging.days90Plus.plus(allocatedOutstanding);
      }
    });

    financeSummary.feeEventsTotalInr = financeSummary.feeEventsTotalInr.plus(feeAmount);
    financeSummary.invoicedTotalInr = financeSummary.invoicedTotalInr.plus(invoicedAmount);
    financeSummary.collectedTotalInr = financeSummary.collectedTotalInr.plus(collectedAmount);
    financeSummary.outstandingTotalInr = financeSummary.outstandingTotalInr.plus(outstandingAmount);
    financeSummary.creditedTotalInr = financeSummary.creditedTotalInr.plus(creditedAmount);

    const clientEntry = financeByClient.get(event.client.id) ?? {
      label: event.client.name,
      secondary: event.client.code,
      feeEventsTotalInr: decimalZero,
      invoicedTotalInr: decimalZero,
      collectedTotalInr: decimalZero,
      outstandingTotalInr: decimalZero,
      creditedTotalInr: decimalZero
    };
    clientEntry.feeEventsTotalInr = clientEntry.feeEventsTotalInr.plus(feeAmount);
    clientEntry.invoicedTotalInr = clientEntry.invoicedTotalInr.plus(invoicedAmount);
    clientEntry.collectedTotalInr = clientEntry.collectedTotalInr.plus(collectedAmount);
    clientEntry.outstandingTotalInr = clientEntry.outstandingTotalInr.plus(outstandingAmount);
    clientEntry.creditedTotalInr = clientEntry.creditedTotalInr.plus(creditedAmount);
    financeByClient.set(event.client.id, clientEntry);

    const modelKey = event.placement.placementType;
    const modelEntry = financeByModel.get(modelKey) ?? {
      label: modelKey,
      secondary: 'Commercial model',
      feeEventsTotalInr: decimalZero,
      invoicedTotalInr: decimalZero,
      collectedTotalInr: decimalZero,
      outstandingTotalInr: decimalZero,
      creditedTotalInr: decimalZero
    };
    modelEntry.feeEventsTotalInr = modelEntry.feeEventsTotalInr.plus(feeAmount);
    modelEntry.invoicedTotalInr = modelEntry.invoicedTotalInr.plus(invoicedAmount);
    modelEntry.collectedTotalInr = modelEntry.collectedTotalInr.plus(collectedAmount);
    modelEntry.outstandingTotalInr = modelEntry.outstandingTotalInr.plus(outstandingAmount);
    modelEntry.creditedTotalInr = modelEntry.creditedTotalInr.plus(creditedAmount);
    financeByModel.set(modelKey, modelEntry);
  });

  const financeByClientRows: FinanceBreakdownRow[] = Array.from(financeByClient.entries())
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      secondary: entry.secondary,
      feeEventsTotalInr: entry.feeEventsTotalInr.toFixed(2),
      invoicedTotalInr: entry.invoicedTotalInr.toFixed(2),
      collectedTotalInr: entry.collectedTotalInr.toFixed(2),
      outstandingTotalInr: entry.outstandingTotalInr.toFixed(2),
      creditedTotalInr: entry.creditedTotalInr.toFixed(2)
    }))
    .sort((left, right) => Number(right.feeEventsTotalInr) - Number(left.feeEventsTotalInr) || left.label.localeCompare(right.label));

  const financeByModelRows: FinanceBreakdownRow[] = Array.from(financeByModel.entries())
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      secondary: entry.secondary,
      feeEventsTotalInr: entry.feeEventsTotalInr.toFixed(2),
      invoicedTotalInr: entry.invoicedTotalInr.toFixed(2),
      collectedTotalInr: entry.collectedTotalInr.toFixed(2),
      outstandingTotalInr: entry.outstandingTotalInr.toFixed(2),
      creditedTotalInr: entry.creditedTotalInr.toFixed(2)
    }))
    .sort((left, right) => Number(right.feeEventsTotalInr) - Number(left.feeEventsTotalInr) || left.label.localeCompare(right.label));

  const requisitionHealth: RequisitionHealthRow[] = visibleRequisitions.map((requisition) => {
    const funnel = funnelFromLinks(requisition.candidateLinks);
    const ageDays = Math.max(0, signedDayDifference(requisition.createdAt, today) ?? 0);
    const daysToTarget = signedDayDifference(today, requisition.targetJoiningDate);
    const openPositionsRemaining = Math.max(0, requisition.numberOfPositions - requisition.positionsFilled);
    const health = resolveRequisitionHealthStatus({
      requisitionStatus: requisition.status,
      openPositionsRemaining,
      ageDays,
      daysToTarget,
      sourcedCount: funnel.sourced,
      submittedCount: funnel.submitted,
      interviewingCount: funnel.interviewing,
      joinedCount: funnel.joined
    });

    return {
      id: requisition.id,
      label: `${requisition.requisitionCode} / ${requisition.positionTitle}`,
      secondary: `${requisition.client.name} (${requisition.client.code})`,
      status: requisition.status,
      healthStatus: health.healthStatus,
      healthReason: health.healthReason,
      numberOfPositions: requisition.numberOfPositions,
      positionsFilled: requisition.positionsFilled,
      openPositionsRemaining,
      ageDays,
      targetJoiningDate: requisition.targetJoiningDate?.toISOString() ?? null,
      daysToTarget,
      sourcedCount: funnel.sourced,
      submittedCount: funnel.submitted,
      interviewingCount: funnel.interviewing,
      selectedCount: funnel.selected,
      offeredCount: funnel.offered,
      acceptedCount: funnel.accepted,
      joinedCount: funnel.joined
    };
  });

  return {
    access: {
      ...accessProfile
    },
    filters: {
      applied: parsedFilters,
      options: {
        clients: visibleRequisitions
          .map((requisition) => ({
            id: requisition.client.id,
            name: requisition.client.name,
            code: requisition.client.code
          }))
          .filter(
            (value, index, values) => values.findIndex((entry) => entry.id === value.id) === index
          )
          .sort((left, right) => left.name.localeCompare(right.name)),
        requisitions: visibleRequisitions
          .map((requisition) => ({
            id: requisition.id,
            requisitionCode: requisition.requisitionCode,
            positionTitle: requisition.positionTitle,
            clientName: requisition.client.name
          }))
          .sort((left, right) => left.requisitionCode.localeCompare(right.requisitionCode)),
        recruiters: Array.from(recruiterGroups.entries())
          .filter(([recruiterId]) => recruiterId !== 'unassigned')
          .map(([recruiterId, entry]) => ({
            id: recruiterId,
            label: entry.label,
            email: entry.secondary
          }))
          .sort((left, right) => left.label.localeCompare(right.label))
      }
    },
    summary: {
      requisitionsCount: visibleRequisitions.length,
      candidatesCount: allLinks.length,
      funnel: summaryRow.funnel,
      metrics: summaryRow.metrics,
      internalRejectedCount,
      externalRejectedCount
    },
    groups: {
      byRequisition: accessProfile.visibleSections.pipeline ? byRequisition : [],
      byClient: accessProfile.visibleSections.pipeline ? byClient : [],
      byRecruiter: accessProfile.visibleSections.pipeline ? byRecruiter : []
    },
    analytics: {
      rejectionReasons: accessProfile.visibleSections.pipeline ? rejectionReasons : [],
      sourceEffectiveness: accessProfile.visibleSections.pipeline ? sourceEffectiveness : [],
      recruiterProductivity: accessProfile.visibleSections.pipeline ? recruiterProductivity : []
    },
    contracts: {
      summary: accessProfile.visibleSections.contracts
        ? contractSummary
        : {
            totalContracts: 0,
            activeContracts: 0,
            endingIn30Days: 0,
            onHoldContracts: 0,
            conversionDueIn30Days: 0
          },
      contractBook: accessProfile.visibleSections.contracts ? contractBook : []
    },
    finance: {
      summary: accessProfile.visibleSections.finance
        ? {
            feeEventsTotalInr: financeSummary.feeEventsTotalInr.toFixed(2),
            invoicedTotalInr: financeSummary.invoicedTotalInr.toFixed(2),
            collectedTotalInr: financeSummary.collectedTotalInr.toFixed(2),
            outstandingTotalInr: financeSummary.outstandingTotalInr.toFixed(2),
            creditedTotalInr: financeSummary.creditedTotalInr.toFixed(2),
            aging: {
              currentInr: financeSummary.aging.current.toFixed(2),
              days1To30Inr: financeSummary.aging.days1To30.toFixed(2),
              days31To60Inr: financeSummary.aging.days31To60.toFixed(2),
              days61To90Inr: financeSummary.aging.days61To90.toFixed(2),
              days90PlusInr: financeSummary.aging.days90Plus.toFixed(2)
            }
          }
        : {
            feeEventsTotalInr: '0.00',
            invoicedTotalInr: '0.00',
            collectedTotalInr: '0.00',
            outstandingTotalInr: '0.00',
            creditedTotalInr: '0.00',
            aging: {
              currentInr: '0.00',
              days1To30Inr: '0.00',
              days31To60Inr: '0.00',
              days61To90Inr: '0.00',
              days90PlusInr: '0.00'
            }
          },
      byClient: accessProfile.visibleSections.finance ? financeByClientRows : [],
      byModel: accessProfile.visibleSections.finance ? financeByModelRows : []
    },
    requisitionHealth: {
      summary: accessProfile.visibleSections.requisitionHealth
        ? {
            total: requisitionHealth.length,
            onTrack: requisitionHealth.filter((row) => row.healthStatus === 'on_track').length,
            atRisk: requisitionHealth.filter((row) => row.healthStatus === 'at_risk').length,
            stalled: requisitionHealth.filter((row) => row.healthStatus === 'stalled').length,
            overdue: requisitionHealth.filter((row) => row.healthStatus === 'overdue').length,
            filled: requisitionHealth.filter((row) => row.healthStatus === 'filled').length
          }
        : {
            total: 0,
            onTrack: 0,
            atRisk: 0,
            stalled: 0,
            overdue: 0,
            filled: 0
          },
      rows: accessProfile.visibleSections.requisitionHealth
        ? requisitionHealth.sort((left, right) => {
        const priority = {
          overdue: 0,
          stalled: 1,
          at_risk: 2,
          on_track: 3,
          filled: 4,
          closed: 5
        } as const;
            return (
              priority[left.healthStatus] - priority[right.healthStatus] ||
              right.openPositionsRemaining - left.openPositionsRemaining ||
              left.label.localeCompare(right.label)
            );
          })
        : []
    }
  };
};

const escapeCsvValue = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) {
    return '';
  }

  const normalized = String(value);
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
};

const assertHireReportExportAllowed = async (
  tenantId: string,
  ctx: HireContext,
  accessProfile: HireReportAccessProfile,
  section: string
) => {
  let isVisible = false;
  if (section === 'pipeline' && accessProfile.visibleSections.pipeline) isVisible = true;
  if (section === 'contracts' && accessProfile.visibleSections.contracts) isVisible = true;
  if ((section === 'finance_clients' || section === 'finance_models') && accessProfile.visibleSections.finance) isVisible = true;
  if (section === 'requisition_health' && accessProfile.visibleSections.requisitionHealth) isVisible = true;

  if (!isVisible) {
    throw new ForbiddenError('You do not have access to export this section');
  }

  if ((section === 'contracts' || section === 'finance_clients' || section === 'finance_models') && !accessProfile.canExportSensitive) {
    throw new ConflictError('Sensitive Hire exports are limited to tenant-wide report roles');
  }

  if (ctx.scope !== 'tenant') {
    return;
  }

  const windowStart = new Date(Date.now() - HIRE_REPORT_EXPORT_WINDOW_MINUTES * 60 * 1000);
  const recentExports = await prisma.hireActivityEvent.count({
    where: {
      tenantId,
      entityType: 'hire_reports',
      eventType: 'hire_reports_exported',
      actorMembershipId: ctx.membershipId,
      createdAt: {
        gte: windowStart
      }
    }
  });

  if (recentExports >= HIRE_REPORT_EXPORT_MAX_ATTEMPTS) {
    throw new ConflictError(
      `Hire report export limit reached. Try again after ${String(HIRE_REPORT_EXPORT_WINDOW_MINUTES)} minutes.`
    );
  }
};

export const exportHireReportsCsv = async (
  tenantId: string,
  ctx: HireContext,
  filters: z.input<typeof hireReportsFilterSchema> = {},
  section: 'pipeline' | 'contracts' | 'finance_clients' | 'finance_models' | 'requisition_health' = 'pipeline'
) => {
  const payload = await listHirePipelineReports(tenantId, ctx, filters);
  await assertHireReportExportAllowed(tenantId, ctx, payload.access, section);

  let headers: string[] = [];
  let rows: string[][] = [];

  if (section === 'pipeline') {
    headers = ['Scope', 'Secondary', 'Candidates', 'Requisitions', 'Sourced', 'Screened', 'Submitted', 'Interviewing', 'Selected', 'Offered', 'Accepted', 'Joined', 'Avg days to screen', 'Avg days to submit', 'Avg days to offer', 'Avg days to join'];
    rows = payload.groups.byRequisition.map((row) => [
      row.label,
      row.secondary,
      row.candidatesCount,
      row.requisitionsCount,
      row.funnel.sourced,
      row.funnel.screened,
      row.funnel.submitted,
      row.funnel.interviewing,
      row.funnel.selected,
      row.funnel.offered,
      row.funnel.accepted,
      row.funnel.joined,
      row.metrics.avgDaysToScreen ?? '',
      row.metrics.avgDaysToSubmit ?? '',
      row.metrics.avgDaysToOffer ?? '',
      row.metrics.avgDaysToJoin ?? ''
    ].map((value) => String(value)));
  } else if (section === 'contracts') {
    headers = ['Candidate', 'Client', 'Requisition', 'Position', 'Placement type', 'Payroll', 'Contract status', 'Term version', 'Term start', 'Term end', 'Days to term end', 'Conversion eligible', 'Conversion window end', 'Conversion days remaining', 'Monthly billing', 'Monthly cost', 'Guarantee end'];
    rows = payload.contracts.contractBook.map((row) => [
      row.candidateName,
      `${row.clientName} (${row.clientCode})`,
      row.requisitionCode,
      row.positionTitle,
      row.placementType,
      row.payrollRelationship,
      row.contractStatus,
      row.currentTermVersion ?? '',
      row.termStartDate ?? '',
      row.termEndDate ?? '',
      row.daysToTermEnd ?? '',
      row.conversionEligible ? 'yes' : 'no',
      row.conversionWindowEndDate ?? '',
      row.conversionWindowDaysRemaining ?? '',
      row.monthlyBillingRateInr ?? '',
      row.monthlyCostInr ?? '',
      row.replacementGuaranteeEndDate ?? ''
    ].map((value) => String(value)));
  } else if (section === 'finance_clients' || section === 'finance_models') {
    headers = ['Label', 'Secondary', 'Fee value INR', 'Invoiced INR', 'Collected INR', 'Outstanding INR', 'Credited INR'];
    const source = section === 'finance_clients' ? payload.finance.byClient : payload.finance.byModel;
    rows = source.map((row) => [
      row.label,
      row.secondary,
      row.feeEventsTotalInr,
      row.invoicedTotalInr,
      row.collectedTotalInr,
      row.outstandingTotalInr,
      row.creditedTotalInr
    ]);
  } else {
    headers = ['Requisition', 'Secondary', 'Status', 'Health', 'Reason', 'Positions', 'Filled', 'Remaining', 'Age days', 'Target joining', 'Days to target', 'Sourced', 'Submitted', 'Interviewing', 'Selected', 'Offered', 'Accepted', 'Joined'];
    rows = payload.requisitionHealth.rows.map((row) => [
      row.label,
      row.secondary,
      row.status,
      row.healthStatus,
      row.healthReason,
      row.numberOfPositions,
      row.positionsFilled,
      row.openPositionsRemaining,
      row.ageDays,
      row.targetJoiningDate ?? '',
      row.daysToTarget ?? '',
      row.sourcedCount,
      row.submittedCount,
      row.interviewingCount,
      row.selectedCount,
      row.offeredCount,
      row.acceptedCount,
      row.joinedCount
    ].map((value) => String(value)));
  }

  const csv = [headers.map(escapeCsvValue).join(','), ...rows.map((row) => row.map(escapeCsvValue).join(','))].join('\n');

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_reports',
      entityId: section,
      eventType: 'hire_reports_exported',
      metadata: {
        section,
        filters
      }
    },
    ctx
  );
  await writeHireAudit(
    {
      tenantId,
      action: 'hire.reports.export',
      entityType: 'hire_reports',
      entityId: section,
      metadata: {
        section,
        filters,
        scopeMode: payload.access.scopeMode
      }
    },
    ctx
  );

  return {
    fileName: `hire-${section}-report.csv`,
    csv,
    contentType: 'text/csv; charset=utf-8'
  };
};

export const hireReportsUtils = {
  average,
  percent,
  differenceInDays,
  signedDayDifference,
  allocateInvoicePortion,
  resolveRequisitionHealthStatus,
  buildHireReportAccessProfile,
  funnelFromLinks,
  buildTimeMetrics
};
