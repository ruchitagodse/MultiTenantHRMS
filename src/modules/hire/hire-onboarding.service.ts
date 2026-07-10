import { Prisma } from '@prisma/client';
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
import { ConflictError, NotFoundError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const onboardingActorSelect = {
  id: true,
  user: { select: { displayName: true, email: true } }
};

export const hireOnboardingCaseInclude = {
  startedBy: { select: onboardingActorSelect },
  prejoining: true
} satisfies Prisma.HireOnboardingCaseInclude;

const ensureOnboardingAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  if (capabilities.canManageHireOnboarding || capabilities.canManageHireRecruitment) {
    return;
  }
  assertHireCapability(capabilities, 'canManageHireOnboarding');
};

export const resolveOnboardingTrack = (employeeCategory: string, payrollRelationship: string) => {
  if (payrollRelationship === 'client_payroll' || employeeCategory === 'commission_placement') {
    return 'light' as const;
  }

  return 'full' as const;
};

const buildReminderSchedule = (joiningDate: Date | null) => {
  if (!joiningDate) {
    return [];
  }

  return [7, 3, 1].map((daysBefore) => {
    const remindAt = new Date(joiningDate);
    remindAt.setDate(remindAt.getDate() - daysBefore);
    return {
      label: `D-${daysBefore}`,
      remindAt: remindAt.toISOString(),
      status: 'pending'
    };
  });
};

const findAcceptedOfferOrThrow = async (tenantId: string, offerId: string) => {
  const offer = await prisma.hireOffer.findFirst({
    where: { id: offerId, tenantId },
    include: {
      onboardingCase: { include: hireOnboardingCaseInclude },
      candidateRequisition: {
        include: {
          requisition: {
            select: {
              id: true,
              derivedEmployeeCategory: true,
              payrollRelationship: true
            }
          }
        }
      }
    }
  });

  if (!offer) {
    throw new NotFoundError('Hire offer', offerId);
  }

  if (offer.status !== 'accepted') {
    throw new ConflictError('Onboarding can start only from an accepted offer');
  }

  return offer;
};

export const startOnboardingCaseForAcceptedOffer = async (
  tenantId: string,
  offerId: string,
  ctx: HireContext
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  return createOnboardingCaseFromAcceptedOffer(tenantId, offerId, ctx);
};

export const createOnboardingCaseFromAcceptedOffer = async (
  tenantId: string,
  offerId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);
  const offer = await findAcceptedOfferOrThrow(tenantId, offerId);

  if (offer.onboardingCase) {
    return { onboardingCase: offer.onboardingCase, created: false };
  }

  const employeeCategory = offer.candidateRequisition.requisition.derivedEmployeeCategory;
  const track = resolveOnboardingTrack(
    employeeCategory,
    offer.candidateRequisition.requisition.payrollRelationship
  );
  const confirmedJoiningDate = offer.joiningDate ?? null;
  const now = new Date();

  const onboardingCase = await prisma.$transaction(async (tx) => {
    const createdCase = await tx.hireOnboardingCase.create({
      data: {
        tenantId,
        candidateRequisitionId: offer.candidateRequisitionId,
        offerId: offer.id,
        employeeCategory,
        track,
        overallStatus: confirmedJoiningDate ? 'pre_joining' : 'initiated',
        startedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      },
      include: hireOnboardingCaseInclude
    });

    await tx.hirePrejoining.create({
      data: {
        tenantId,
        onboardingCaseId: createdCase.id,
        confirmedJoiningDate,
        checklistRef: `${employeeCategory}:${track}:baseline`,
        bgvRequired: track === 'full',
        bgvStatus: track === 'full' ? 'pending' : 'not_required',
        reminderSchedule: buildReminderSchedule(confirmedJoiningDate) as Prisma.InputJsonValue,
        status: confirmedJoiningDate ? 'initiated' : 'initiated',
        createdAt: now
      }
    });

    return tx.hireOnboardingCase.findUniqueOrThrow({
      where: { id: createdCase.id },
      include: hireOnboardingCaseInclude
    });
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_onboarding_case_started',
      entityType: 'hire_onboarding_case',
      entityId: onboardingCase.id,
      metadata: {
        offerId,
        candidateRequisitionId: offer.candidateRequisitionId,
        employeeCategory,
        track
      }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: offer.candidateRequisitionId,
      eventType: 'hire_onboarding_case_started',
      metadata: {
        offerId,
        onboardingCaseId: onboardingCase.id,
        employeeCategory,
        track,
        confirmedJoiningDate: confirmedJoiningDate?.toISOString() ?? null
      }
    },
    ctx
  );

  return { onboardingCase, created: true };
};

type OnboardingCaseListFilters = {
  status?: string;
  track?: string;
  search?: string;
};

export const listHireOnboardingCases = async (
  tenantId: string,
  ctx: HireContext,
  filters: OnboardingCaseListFilters = {}
) => {
  await ensureOnboardingAccess(tenantId, ctx);
  const search = filters.search?.trim();

  const cases = await prisma.hireOnboardingCase.findMany({
    where: {
      tenantId,
      ...(filters.status ? { overallStatus: filters.status as never } : {}),
      ...(filters.track ? { track: filters.track as never } : {}),
      ...(search
        ? {
            OR: [
              {
                candidateRequisition: {
                  candidate: { fullName: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  candidate: { email: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  requisition: { requisitionCode: { contains: search, mode: 'insensitive' } }
                }
              },
              {
                candidateRequisition: {
                  requisition: { positionTitle: { contains: search, mode: 'insensitive' } }
                }
              }
            ]
          }
        : {})
    },
    orderBy: { createdAt: 'desc' },
    include: {
      ...hireOnboardingCaseInclude,
      offer: {
        select: {
          id: true,
          version: true,
          status: true,
          joiningDate: true,
          respondedAt: true,
          candidateCompMonthlyInr: true,
          candidateAnnualCtcInr: true,
          clientBillingRateMonthlyInr: true
        }
      },
      candidateRequisition: {
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              currentCity: { select: { city: true, state: true } }
            }
          },
          requisition: {
            select: {
              id: true,
              requisitionCode: true,
              positionTitle: true,
              payrollRelationship: true,
              commercialModel: true,
              derivedEmployeeCategory: true,
              client: { select: { id: true, name: true, code: true } }
            }
          }
        }
      }
    }
  });

  return { onboardingCases: cases };
};

export const hireOnboardingUtils = {
  resolveOnboardingTrack,
  buildReminderSchedule
};
