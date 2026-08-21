import { HireCandidateRequisitionStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  assertHireCapability,
  resolveHireCapabilities,
  getCandidateVisibilityScope
} from '@/modules/hire/hire-authorization.service';
import {
  ensureHireTenantScope,
  recordHireActivity,
  writeHireAudit,
  countActiveAcceptedHirePaths
} from '@/modules/hire/hire-foundation.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError, ForbiddenError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const nullableString = (max = 240) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));
const requiredString = (max = 240) => z.string().trim().min(1).max(max);

export const normalizeCandidatePhone = (value: string | null | undefined) => {
  const digits = (value ?? '').replace(/\D/g, '');

  if (!digits) {
    return null;
  }

  const normalized = digits.length > 10 && digits.startsWith('91')
    ? digits.slice(digits.length - 10)
    : digits;

  if (normalized.length !== 10) {
    throw new ValidationError('Candidate phone must be a 10-digit number');
  }

  return normalized;
};

const optionalPhoneSchema = z
  .string()
  .optional()
  .nullable()
  .transform((value) => normalizeCandidatePhone(value));

const optionalEmailSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value?.trim() ? value.toLowerCase() : null))
  .pipe(z.string().email().nullable());

const candidateInputSchema = z.object({
  fullName: requiredString(180),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  positionTitle: nullableString(180),
  candidateDate: z.coerce.date().optional().nullable(),
  defaultSourceChannelId: nullableString(64),
  remarks: nullableString(2000),
  currentCityId: nullableString(64),
  currentCtcMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  expectedCtcMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  totalExperienceYears: z.coerce.number().min(0).max(80).optional().nullable(),
  relevantExperienceYears: z.coerce.number().min(0).max(80).optional().nullable(),
  noticePeriodId: nullableString(64),
  ownerMembershipId: nullableString(64),
  resumeFileRef: nullableString(500),
  skillIds: z.array(z.string().trim().min(1)).default([]),
  isFlagged: z.boolean().default(false),
  allowDuplicate: z.boolean().default(false),
  duplicateOverrideJustification: nullableString(500)
});

const candidateUpdateSchema = candidateInputSchema.partial();

const linkCandidateInputSchema = z.object({
  requisitionId: requiredString(64),
  sourceChannelId: nullableString(64),
  sourceSubValue: nullableString(180),
  ownerMembershipId: nullableString(64),
  applicationDate: z.coerce.date().optional().nullable()
});

const toDecimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

const ensureCandidateAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const assertCandidateVisibility = async (
  tenantId: string,
  candidateOwnerMembershipId: string | null,
  ctx: HireContext
) => {
  const visibilityScope = await getCandidateVisibilityScope(tenantId, ctx);
  if (
    visibilityScope !== null &&
    candidateOwnerMembershipId &&
    !visibilityScope.includes(candidateOwnerMembershipId)
  ) {
    throw new ForbiddenError('You do not have permission to access this candidate');
  }
};

const duplicateLookbackDate = () => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date;
};

const assertMembershipBelongsToTenant = async (
  tenantId: string,
  membershipId: string | null | undefined
) => {
  if (!membershipId) {
    return;
  }

  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!membership) {
    throw new NotFoundError('Membership', membershipId);
  }
};

const assertActiveMaster = async (
  modelName: 'hireCity' | 'hireNoticePeriod' | 'hireSourceChannel',
  tenantId: string,
  id: string | null | undefined,
  label: string
) => {
  if (!id) {
    return;
  }

  const record =
    modelName === 'hireCity'
      ? await prisma.hireCity.findFirst({
          where: { id, tenantId, status: 'active' },
          select: { id: true }
        })
      : modelName === 'hireNoticePeriod'
        ? await prisma.hireNoticePeriod.findFirst({
            where: { id, tenantId, status: 'active' },
            select: { id: true }
          })
        : await prisma.hireSourceChannel.findFirst({
            where: { id, tenantId, status: 'active' },
            select: { id: true }
          });

  if (!record) {
    throw new NotFoundError(label, id);
  }
};

const hireActivityInclude = {
  actorMembership: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  }
} satisfies Prisma.HireActivityEventInclude;

const hireOfferInclude = {
  createdBy: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  approvedBy: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  releasedBy: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  respondedBy: {
    select: {
      id: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  onboardingCase: {
    include: {
      startedBy: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      prejoining: true
    }
  }
} satisfies Prisma.HireOfferInclude;

type CandidateLinkStatusCarrier = {
  status: string;
  screenings?: Array<{ outcome: string }>;
  submissions?: Array<{ status: string }>;
  interviewRounds?: Array<{ status: string }>;
  selection?: { decision: string } | null;
  offers?: Array<{ status: string }>;
  onboardingCases?: Array<{ overallStatus: string }>;
  placement?: { status: string } | null;
};

const resolveEffectiveCandidateRequisitionStatus = <T extends CandidateLinkStatusCarrier>(link: T) => {
  if (link.placement?.status === 'active' || link.placement?.status === 'converted') {
    return 'joined';
  }

  const onboardingStatus = link.onboardingCases?.[0]?.overallStatus ?? null;
  if (onboardingStatus === 'joined' || onboardingStatus === 'completed') {
    return 'joined';
  }

  if (onboardingStatus === 'withdrawn') {
    return 'withdrawn';
  }

  const offerStatus = link.offers?.[0]?.status ?? null;
  if (
    offerStatus &&
    ['draft', 'pending_approval', 'approved', 'released', 'accepted'].includes(offerStatus)
  ) {
    return 'offer';
  }

  if (offerStatus && ['declined', 'expired'].includes(offerStatus)) {
    return 'rejected';
  }

  if (link.selection?.decision === 'approved') {
    return 'offer';
  }

  if (link.selection?.decision === 'not_approved') {
    return 'rejected';
  }

  if (link.selection?.decision === 'recommended') {
    return 'selected';
  }

  const latestInterviewStatus = link.interviewRounds?.[0]?.status ?? null;
  if (latestInterviewStatus === 'rejected') {
    return 'rejected';
  }

  if (latestInterviewStatus === 'hold') {
    return 'on_hold';
  }

  if (link.interviewRounds && link.interviewRounds.length > 0) {
    return 'in_interview';
  }

  const latestSubmissionStatus = link.submissions?.[0]?.status ?? null;
  if (latestSubmissionStatus === 'rejected') {
    return 'rejected';
  }

  if (latestSubmissionStatus === 'hold') {
    return 'on_hold';
  }

  if (latestSubmissionStatus === 'withdrawn') {
    return 'withdrawn';
  }

  if (latestSubmissionStatus === 'shortlisted') {
    return 'screening';
  }

  if (latestSubmissionStatus) {
    return 'submitted_to_client';
  }

  const latestScreeningOutcome = link.screenings?.[0]?.outcome ?? null;
  if (
    latestScreeningOutcome &&
    ['rejected', 'not_interested', 'not_reachable'].includes(latestScreeningOutcome)
  ) {
    return 'rejected';
  }

  if (latestScreeningOutcome === 'on_hold_requirement') {
    return 'on_hold';
  }

  if (latestScreeningOutcome) {
    return 'screening';
  }

  return link.status;
};

const withEffectiveCandidateLinkStatuses = <
  T extends {
    requisitionLinks: CandidateLinkStatusCarrier[];
  }
>(
  candidates: T[]
) =>
  candidates.map((candidate) => ({
    ...candidate,
    requisitionLinks: candidate.requisitionLinks.map((link) => ({
      ...link,
      status: resolveEffectiveCandidateRequisitionStatus(link)
    }))
  }));

const attachCandidateActivityEvents = async <
  T extends {
    id: string;
    requisitionLinks: Array<{ id: string; interviewRounds?: Array<{ id: string }> }>;
  }
>(
  tenantId: string,
  candidates: T[]
) => {
  if (candidates.length === 0) {
    return candidates.map((candidate) => ({ ...candidate, activityEvents: [] }));
  }

  const candidateIds = candidates.map((candidate) => candidate.id);
  const linkIds = candidates.flatMap((candidate) =>
    candidate.requisitionLinks.map((link) => link.id)
  );
  const interviewRoundIds = candidates.flatMap((candidate) =>
    candidate.requisitionLinks.flatMap((link) =>
      (link.interviewRounds ?? []).map((round) => round.id)
    )
  );

  const events = await prisma.hireActivityEvent.findMany({
    where: {
      tenantId,
      OR: [
        { entityType: 'hire_candidate', entityId: { in: candidateIds } },
        ...(linkIds.length > 0
          ? [{ entityType: 'hire_candidate_requisition', entityId: { in: linkIds } }]
          : []),
        ...(interviewRoundIds.length > 0
          ? [{ entityType: 'hire_interview_round', entityId: { in: interviewRoundIds } }]
          : [])
      ]
    },
    orderBy: { createdAt: 'desc' },
    include: hireActivityInclude
  });

  const eventsByEntityId = new Map<string, typeof events>();
  for (const event of events) {
    const entityEvents = eventsByEntityId.get(event.entityId) ?? [];
    entityEvents.push(event);
    eventsByEntityId.set(event.entityId, entityEvents);
  }

  return candidates.map((candidate) => ({
    ...candidate,
    activityEvents: eventsByEntityId.get(candidate.id) ?? [],
    requisitionLinks: candidate.requisitionLinks.map((link) => ({
      ...link,
      activityEvents: eventsByEntityId.get(link.id) ?? [],
      interviewRounds: (link.interviewRounds ?? []).map((round) => ({
        ...round,
        activityEvents: eventsByEntityId.get(round.id) ?? []
      }))
    }))
  }));
};

const withLiveRequisitionPositionsFilled = async <
  T extends {
    requisitionLinks: Array<{
      requisition: {
        id: string;
        tenantId: string;
        numberOfPositions: number;
        positionsFilled: number;
      };
    }>;
  }
>(
  candidates: T[]
) =>
  Promise.all(
    candidates.map(async (candidate) => ({
      ...candidate,
      requisitionLinks: await Promise.all(
        candidate.requisitionLinks.map(async (link) => ({
          ...link,
          requisition: {
            ...link.requisition,
            positionsFilled: await countActiveAcceptedHirePaths(
              link.requisition.tenantId,
              link.requisition.id
            )
          }
        }))
      )
    }))
  );

const findCandidateOrThrow = async (tenantId: string, candidateId: string) => {
  const candidate = await prisma.hireCandidate.findFirst({
    where: { id: candidateId, tenantId },
    include: {
      currentCity: true,
      noticePeriod: true,
      owner: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      defaultSourceChannel: true,
      createdBy: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      updatedBy: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      skills: {
        orderBy: { createdAt: 'asc' },
        include: { skill: true }
      },
      requisitionLinks: {
        orderBy: { createdAt: 'desc' },
        include: {
          requisition: {
            select: {
              id: true,
              tenantId: true,
              requisitionCode: true,
              positionTitle: true,
              roleFamilyId: true,
              hiringStream: true,
              status: true,
              numberOfPositions: true,
              positionsFilled: true,
              shift: true,
              workModel: true,
              targetJoiningDate: true,
              budgetOrRateMonthlyInr: true,
              payrollRelationship: true,
              commercialModel: true,
              derivedEmployeeCategory: true,
              conversionClause: true,
              contractTerm: true,
              skills: { include: { skill: true } },
              rounds: { orderBy: { sequence: 'asc' }, include: { roundType: true } },
              client: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  roundConfigs: {
                    where: { status: 'active' }
                  }
                }
              }
            }
          },
          sourceChannel: true,
          owner: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          screenings: {
            orderBy: { screeningDate: 'desc' },
            take: 1,
            include: { reason: true }
          },
          interviewRounds: {
            orderBy: { sequence: 'asc' },
            include: {
              roundType: true,
              mode: true,
              outcomeReason: true,
              scheduledBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              }
            }
          },
          selection: {
            include: {
              recommendedBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              },
              approvedBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              }
            }
          },
          offers: {
            orderBy: { version: 'desc' },
            include: hireOfferInclude
          },
          onboardingCases: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              overallStatus: true
            }
          },
          placement: {
            select: {
              id: true,
              status: true
            }
          },
          submissions: {
            orderBy: { submittedAt: 'desc' },
            take: 1,
            include: {
              clientContact: true,
              submittedBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!candidate) {
    throw new NotFoundError('Hire candidate', candidateId);
  }

  const [candidateWithEvents] = await attachCandidateActivityEvents(
    tenantId,
    withEffectiveCandidateLinkStatuses(await withLiveRequisitionPositionsFilled([candidate]))
  );

  return candidateWithEvents;
};

const findRequisitionOrThrow = async (tenantId: string, requisitionId: string) => {
  const requisition = await prisma.hireRequisition.findFirst({
    where: { id: requisitionId, tenantId },
    select: { id: true, status: true, requisitionCode: true }
  });

  if (!requisition) {
    throw new NotFoundError('Hire requisition', requisitionId);
  }

  return requisition;
};

const assertNoRecentDuplicate = async (
  tenantId: string,
  payload: z.infer<typeof candidateInputSchema> | z.infer<typeof candidateUpdateSchema>,
  existingCandidateId?: string
) => {
  const contactFilters = [
    payload.email ? { email: payload.email } : null,
    payload.phone ? { phone: payload.phone } : null
  ].filter(Boolean) as Array<{ email: string } | { phone: string }>;

  if (contactFilters.length === 0) {
    return [];
  }

  const duplicates = await prisma.hireCandidate.findMany({
    where: {
      tenantId,
      createdAt: { gte: duplicateLookbackDate() },
      ...(existingCandidateId ? { id: { not: existingCandidateId } } : {}),
      OR: contactFilters
    },
    select: { id: true, fullName: true, email: true, phone: true, createdAt: true },
    take: 10,
    orderBy: { createdAt: 'desc' }
  });

  if (duplicates.length === 0) {
    return [];
  }

  if (!payload.allowDuplicate || !payload.duplicateOverrideJustification?.trim()) {
    const firstDuplicate = duplicates[0];
    const emailMatch = payload.email && firstDuplicate.email?.toLowerCase() === payload.email.toLowerCase();
    const phoneMatch = payload.phone && firstDuplicate.phone === payload.phone;

    let reason = 'contact details already exist';
    if (emailMatch && phoneMatch) {
      reason = `email (${firstDuplicate.email}) and phone number (${firstDuplicate.phone}) already exist under candidate ${firstDuplicate.fullName}`;
    } else if (emailMatch) {
      reason = `email (${firstDuplicate.email}) already exists under candidate ${firstDuplicate.fullName}`;
    } else if (phoneMatch) {
      reason = `phone number (${firstDuplicate.phone}) already exists under candidate ${firstDuplicate.fullName}`;
    }

    throw new ConflictError(`Duplicate candidate: ${reason}. Please justify override to proceed.`, {
      duplicates
    });
  }

  return duplicates;
};

const validateCandidatePayload = async (
  tenantId: string,
  payload: z.infer<typeof candidateInputSchema> | z.infer<typeof candidateUpdateSchema>
) => {
  const skillIds = [...new Set(payload.skillIds ?? [])];
  await Promise.all([
    assertMembershipBelongsToTenant(tenantId, payload.ownerMembershipId),
    assertActiveMaster('hireCity', tenantId, payload.currentCityId, 'Hire city'),
    assertActiveMaster('hireNoticePeriod', tenantId, payload.noticePeriodId, 'Hire notice period'),
    assertActiveMaster('hireSourceChannel', tenantId, payload.defaultSourceChannelId, 'Hire source channel')
  ]);

  if (!payload.email && !payload.phone) {
    throw new ValidationError('Candidate email or phone is required');
  }

  if (skillIds.length > 0) {
    const count = await prisma.hireSkill.count({
      where: { tenantId, status: 'active', id: { in: skillIds } }
    });

    if (count !== skillIds.length) {
      throw new ValidationError('All candidate skills must be active Hire skills');
    }
  }
};

export const listHireCandidateReferenceData = async (tenantId: string, ctx: HireContext) => {
  await ensureCandidateAccess(tenantId, ctx);

  const [
    cities,
    noticePeriods,
    sourceChannels,
    requisitions,
    rejectionReasons,
    holdReasons,
    skills,
    roundTypes,
    interviewModes,
    clientContacts,
    memberships
  ] = await Promise.all([
    prisma.hireCity.findMany({
      where: { tenantId, status: 'active' },
      orderBy: [{ city: 'asc' }, { state: 'asc' }]
    }),
    prisma.hireNoticePeriod.findMany({
      where: { tenantId, status: 'active' },
      orderBy: [{ approxDays: 'asc' }, { label: 'asc' }]
    }),
    prisma.hireSourceChannel.findMany({
      where: { tenantId, status: 'active' },
      orderBy: { channel: 'asc' }
    }),
    prisma.hireRequisition.findMany({
      where: { tenantId, status: { in: ['open', 'on_hold'] } },
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        requisitionCode: true,
        positionTitle: true,
        status: true,
        shift: true,
        workModel: true,
        targetJoiningDate: true,
        budgetOrRateMonthlyInr: true,
        skills: { include: { skill: true } },
        client: { select: { id: true, name: true, code: true } }
      }
    }),
    prisma.hireReason.findMany({
      where: { tenantId, reasonKind: 'rejection', status: 'active' },
      orderBy: [{ category: 'asc' }, { value: 'asc' }]
    }),
    prisma.hireReason.findMany({
      where: { tenantId, reasonKind: 'hold', status: 'active' },
      orderBy: [{ category: 'asc' }, { value: 'asc' }]
    }),
    prisma.hireSkill.findMany({
      where: { tenantId, status: 'active' },
      orderBy: [{ family: 'asc' }, { name: 'asc' }]
    }),
    prisma.hireRoundType.findMany({
      where: { tenantId, status: 'active' },
      orderBy: { name: 'asc' }
    }),
    prisma.hireInterviewMode.findMany({
      where: { tenantId, status: 'active' },
      orderBy: { mode: 'asc' }
    }),
    prisma.hireClientContact.findMany({
      where: { tenantId, status: 'active' },
      orderBy: [{ clientId: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        clientId: true,
        name: true,
        roleTitle: true,
        email: true
      }
    }),
    prisma.membership.findMany({
      where: { tenantId, status: 'active' },
      orderBy: [{ user: { displayName: 'asc' } }, { user: { email: 'asc' } }],
      select: {
        id: true,
        user: { select: { displayName: true, email: true } }
      }
    })
  ]);

  return {
    cities,
    noticePeriods,
    sourceChannels,
    requisitions,
    rejectionReasons,
    holdReasons,
    skills,
    roundTypes,
    interviewModes,
    clientContacts,
    memberships
  };
};

type HireCandidateListFilters = {
  search?: string;
  ownerMembershipId?: string;
  sourceChannelId?: string;
  requisitionId?: string;
  status?: string;
  position?: string;
  cityId?: string;
  skillId?: string;
  dateFrom?: string;
  dateTo?: string;
  flagged?: boolean;
  includeFlagged?: boolean;
};

export const listHireCandidates = async (
  tenantId: string,
  ctx: HireContext,
  filters: HireCandidateListFilters = {}
) => {
  await ensureCandidateAccess(tenantId, ctx);

  const visibilityScope = await getCandidateVisibilityScope(tenantId, ctx);
  let allowedOwnerIds: string[] | undefined = undefined;

  if (visibilityScope !== null) {
    if (filters.ownerMembershipId) {
      if (!visibilityScope.includes(filters.ownerMembershipId)) {
        return { candidates: [] };
      }
      allowedOwnerIds = [filters.ownerMembershipId];
    } else {
      allowedOwnerIds = visibilityScope;
    }
  } else if (filters.ownerMembershipId) {
    allowedOwnerIds = [filters.ownerMembershipId];
  }

  const search = filters.search?.trim();
  const position = filters.position?.trim();
  const dateFrom = filters.dateFrom ? new Date(filters.dateFrom) : null;
  const dateTo = filters.dateTo ? new Date(filters.dateTo) : null;
  if (dateTo && !Number.isNaN(dateTo.getTime())) {
    dateTo.setHours(23, 59, 59, 999);
  }

  const candidates = await prisma.hireCandidate.findMany({
    where: {
      tenantId,
      ...(allowedOwnerIds ? { ownerMembershipId: { in: allowedOwnerIds } } : {}),
      ...(filters.sourceChannelId ? { defaultSourceChannelId: filters.sourceChannelId } : {}),
      ...(filters.cityId ? { currentCityId: filters.cityId } : {}),
      ...(typeof filters.flagged === 'boolean' ? { isFlagged: filters.flagged } : {}),
      ...(position ? { positionTitle: { contains: position, mode: 'insensitive' } } : {}),
      ...(dateFrom && !Number.isNaN(dateFrom.getTime()) || dateTo && !Number.isNaN(dateTo.getTime())
        ? {
            candidateDate: {
              ...(dateFrom && !Number.isNaN(dateFrom.getTime()) ? { gte: dateFrom } : {}),
              ...(dateTo && !Number.isNaN(dateTo.getTime()) ? { lte: dateTo } : {})
            }
          }
        : {}),
      ...(filters.skillId ? { skills: { some: { skillId: filters.skillId } } } : {}),
      ...(filters.requisitionId
        ? {
            requisitionLinks: {
              some: {
                requisitionId: filters.requisitionId
              }
            }
          }
        : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { positionTitle: { contains: search, mode: 'insensitive' } },
              { remarks: { contains: search, mode: 'insensitive' } },
              { currentCity: { city: { contains: search, mode: 'insensitive' } } },
              { defaultSourceChannel: { channel: { contains: search, mode: 'insensitive' } } },
              { owner: { user: { displayName: { contains: search, mode: 'insensitive' } } } },
              { skills: { some: { skill: { name: { contains: search, mode: 'insensitive' } } } } },
              { requisitionLinks: { some: { requisition: { positionTitle: { contains: search, mode: 'insensitive' } } } } }
            ]
          }
        : {})
    },
    orderBy: { candidateDate: 'desc' },
    take: 100,
    include: {
      currentCity: true,
      noticePeriod: true,
      owner: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      defaultSourceChannel: true,
      createdBy: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      updatedBy: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      },
      skills: {
        orderBy: { createdAt: 'asc' },
        include: { skill: true }
      },
      requisitionLinks: {
        orderBy: { createdAt: 'desc' },
            include: {
              requisition: {
                select: {
              id: true,
              tenantId: true,
              requisitionCode: true,
              positionTitle: true,
              hiringStream: true,
              status: true,
              numberOfPositions: true,
              positionsFilled: true,
              shift: true,
              workModel: true,
              targetJoiningDate: true,
              budgetOrRateMonthlyInr: true,
              payrollRelationship: true,
              commercialModel: true,
              derivedEmployeeCategory: true,
              conversionClause: true,
              contractTerm: true,
              skills: { include: { skill: true } },
              rounds: { orderBy: { sequence: 'asc' }, include: { roundType: true } },
              client: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  roundConfigs: {
                    where: { status: 'active' }
                  }
                }
              }
                }
              },
              sourceChannel: true,
          owner: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          },
          screenings: {
            orderBy: { screeningDate: 'desc' },
            take: 1,
            include: { reason: true }
          },
              interviewRounds: {
                orderBy: { sequence: 'asc' },
                include: {
                  roundType: true,
                  mode: true,
              outcomeReason: true,
              scheduledBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
                  }
                }
              },
              selection: {
                include: {
                  recommendedBy: {
                    select: {
                      id: true,
                      user: { select: { displayName: true, email: true } }
                    }
                  },
                  approvedBy: {
                    select: {
                      id: true,
                      user: { select: { displayName: true, email: true } }
                    }
                  }
                }
              },
              offers: {
                orderBy: { version: 'desc' },
                include: hireOfferInclude
              },
              onboardingCases: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: {
                  id: true,
                  overallStatus: true
                }
              },
              placement: {
                select: {
                  id: true,
                  status: true
                }
              },
              submissions: {
                orderBy: { submittedAt: 'desc' },
                take: 1,
            include: {
              clientContact: true,
              submittedBy: {
                select: {
                  id: true,
                  user: { select: { displayName: true, email: true } }
                }
              }
            }
          }
        }
      },
      _count: { select: { requisitionLinks: true } }
    }
  });

  const hydratedCandidates = withEffectiveCandidateLinkStatuses(
    await withLiveRequisitionPositionsFilled(candidates)
  );

  return {
    candidates: (await attachCandidateActivityEvents(tenantId, hydratedCandidates)).filter((candidate) =>
      filters.status
        ? candidate.requisitionLinks.some(
            (link) => link.status === (filters.status as HireCandidateRequisitionStatus)
          )
        : true
    )
  };
};

export const getHireCandidate = async (
  tenantId: string,
  candidateId: string,
  ctx: HireContext
) => {
  await ensureCandidateAccess(tenantId, ctx);
  const candidate = await findCandidateOrThrow(tenantId, candidateId);
  await assertCandidateVisibility(tenantId, candidate.ownerMembershipId, ctx);

  return { candidate };
};

export const createHireCandidate = async (
  tenantId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureCandidateAccess(tenantId, ctx);
  const payload = candidateInputSchema.parse(input);
  await validateCandidatePayload(tenantId, payload);
  const duplicates = await assertNoRecentDuplicate(tenantId, payload);

  const candidate = await prisma.$transaction(async (tx) => {
    const created = await tx.hireCandidate.create({
      data: {
        tenantId,
        fullName: payload.fullName,
        phone: payload.phone,
        email: payload.email,
        positionTitle: payload.positionTitle,
        candidateDate: payload.candidateDate ?? new Date(),
        defaultSourceChannelId: payload.defaultSourceChannelId,
        remarks: payload.remarks,
        currentCityId: payload.currentCityId,
        currentCtcMonthlyInr: toDecimalOrNull(payload.currentCtcMonthlyInr),
        expectedCtcMonthlyInr: toDecimalOrNull(payload.expectedCtcMonthlyInr),
        totalExperienceYears: toDecimalOrNull(payload.totalExperienceYears),
        relevantExperienceYears: toDecimalOrNull(payload.relevantExperienceYears),
        noticePeriodId: payload.noticePeriodId,
        ownerMembershipId: payload.ownerMembershipId ?? (ctx.scope === 'tenant' ? ctx.membershipId : null),
        createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        updatedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        resumeFileRef: payload.resumeFileRef,
        isFlagged: payload.isFlagged,
        duplicateOverrideJustification:
          duplicates.length > 0 ? payload.duplicateOverrideJustification : null
      }
    });

    const skillIds = [...new Set(payload.skillIds)];
    if (skillIds.length > 0) {
      await tx.hireCandidateSkill.createMany({
        data: skillIds.map((skillId, index) => ({
          tenantId,
          candidateId: created.id,
          skillId,
          isPrimary: index === 0
        }))
      });
    }

    return created;
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate',
      entityId: candidate.id,
      eventType: 'hire_candidate_created',
      metadata: {
        hasDuplicateOverride: duplicates.length > 0,
        duplicateCandidateIds: duplicates.map((duplicate) => duplicate.id)
      }
    },
    ctx
  );

  return { candidate: await findCandidateOrThrow(tenantId, candidate.id), duplicates };
};

export const updateHireCandidate = async (
  tenantId: string,
  candidateId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureCandidateAccess(tenantId, ctx);
  const existing = await findCandidateOrThrow(tenantId, candidateId);
  const patch = candidateUpdateSchema.parse(input);
  const payload = candidateInputSchema.parse({
    fullName: existing.fullName,
    phone: existing.phone,
    email: existing.email,
    positionTitle: existing.positionTitle,
    candidateDate: existing.candidateDate,
    defaultSourceChannelId: existing.defaultSourceChannelId,
    remarks: existing.remarks,
    currentCityId: existing.currentCityId,
    currentCtcMonthlyInr: existing.currentCtcMonthlyInr,
    expectedCtcMonthlyInr: existing.expectedCtcMonthlyInr,
    totalExperienceYears: existing.totalExperienceYears,
    relevantExperienceYears: existing.relevantExperienceYears,
    noticePeriodId: existing.noticePeriodId,
    ownerMembershipId: existing.ownerMembershipId,
    resumeFileRef: existing.resumeFileRef,
    skillIds: existing.skills.map((candidateSkill) => candidateSkill.skillId),
    isFlagged: existing.isFlagged,
    allowDuplicate: false,
    duplicateOverrideJustification: existing.duplicateOverrideJustification,
    ...patch
  });

  await validateCandidatePayload(tenantId, payload);
  const duplicates = await assertNoRecentDuplicate(tenantId, payload, candidateId);
  const changedFields: string[] = [
    ['Full name', existing.fullName, payload.fullName],
    ['Phone', existing.phone, payload.phone],
    ['Email', existing.email, payload.email],
    ['Target position', existing.positionTitle, payload.positionTitle],
    ['Candidate date', existing.candidateDate?.toISOString(), payload.candidateDate?.toISOString()],
    ['Source', existing.defaultSourceChannelId, payload.defaultSourceChannelId],
    ['Current city', existing.currentCityId, payload.currentCityId],
    ['Current CTC', String(existing.currentCtcMonthlyInr ?? ''), String(payload.currentCtcMonthlyInr ?? '')],
    ['Expected CTC', String(existing.expectedCtcMonthlyInr ?? ''), String(payload.expectedCtcMonthlyInr ?? '')],
    ['Total experience', String(existing.totalExperienceYears ?? ''), String(payload.totalExperienceYears ?? '')],
    ['Relevant experience', String(existing.relevantExperienceYears ?? ''), String(payload.relevantExperienceYears ?? '')],
    ['Notice period', existing.noticePeriodId, payload.noticePeriodId],
    ['Recruiter', existing.ownerMembershipId, payload.ownerMembershipId],
    ['Remarks', existing.remarks, payload.remarks],
    ['Flagged status', String(existing.isFlagged), String(payload.isFlagged)],
    ['Skills', existing.skills.map((skill) => skill.skillId).sort().join(','), [...new Set(payload.skillIds)].sort().join(',')]
  ].filter(([, before, after]) => String(before ?? '') !== String(after ?? '')).map(([label]) => String(label));

  await prisma.$transaction(async (tx) => {
    await tx.hireCandidate.update({
      where: { id: candidateId },
      data: {
        fullName: payload.fullName,
        phone: payload.phone,
        email: payload.email,
        positionTitle: payload.positionTitle,
        candidateDate: payload.candidateDate ?? existing.candidateDate,
        defaultSourceChannelId: payload.defaultSourceChannelId,
        remarks: payload.remarks,
        currentCityId: payload.currentCityId,
        currentCtcMonthlyInr: toDecimalOrNull(payload.currentCtcMonthlyInr),
        expectedCtcMonthlyInr: toDecimalOrNull(payload.expectedCtcMonthlyInr),
        totalExperienceYears: toDecimalOrNull(payload.totalExperienceYears),
        relevantExperienceYears: toDecimalOrNull(payload.relevantExperienceYears),
        noticePeriodId: payload.noticePeriodId,
        ownerMembershipId: payload.ownerMembershipId,
        updatedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : existing.updatedByMembershipId,
        resumeFileRef: payload.resumeFileRef,
        isFlagged: payload.isFlagged,
        duplicateOverrideJustification:
          duplicates.length > 0 ? payload.duplicateOverrideJustification : existing.duplicateOverrideJustification
      }
    });

    await tx.hireCandidateSkill.deleteMany({ where: { tenantId, candidateId } });
    const skillIds = [...new Set(payload.skillIds)];
    if (skillIds.length > 0) {
      await tx.hireCandidateSkill.createMany({
        data: skillIds.map((skillId, index) => ({
          tenantId,
          candidateId,
          skillId,
          isPrimary: index === 0
        }))
      });
    }
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_candidate_updated',
      entityType: 'hire_candidate',
      entityId: candidateId,
      metadata: { hasDuplicateOverride: duplicates.length > 0, changedFields }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate',
      entityId: candidateId,
      eventType: 'hire_candidate_updated',
      metadata: { hasDuplicateOverride: duplicates.length > 0, changedFields }
    },
    ctx
  );

  return { candidate: await findCandidateOrThrow(tenantId, candidateId), duplicates };
};

export const linkCandidateToRequisition = async (
  tenantId: string,
  candidateId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureCandidateAccess(tenantId, ctx);
  const payload = linkCandidateInputSchema.parse(input);
  await Promise.all([
    findCandidateOrThrow(tenantId, candidateId),
    findRequisitionOrThrow(tenantId, payload.requisitionId),
    assertMembershipBelongsToTenant(tenantId, payload.ownerMembershipId),
    assertActiveMaster('hireSourceChannel', tenantId, payload.sourceChannelId, 'Hire source channel')
  ]);

  const existing = await prisma.hireCandidateRequisition.findFirst({
    where: { tenantId, candidateId, requisitionId: payload.requisitionId },
    select: { id: true }
  });

  if (existing) {
    throw new ConflictError('Candidate is already linked to this requisition');
  }

  const link = await prisma.hireCandidateRequisition.create({
    data: {
      tenantId,
      candidateId,
      requisitionId: payload.requisitionId,
      sourceChannelId: payload.sourceChannelId,
      sourceSubValue: payload.sourceSubValue,
      ownerMembershipId: payload.ownerMembershipId ?? (ctx.scope === 'tenant' ? ctx.membershipId : null),
      applicationDate: payload.applicationDate ?? new Date()
    },
    include: {
      candidate: true,
      requisition: {
        select: {
          id: true,
          requisitionCode: true,
          positionTitle: true,
        status: true,
        shift: true,
        workModel: true,
        targetJoiningDate: true,
        budgetOrRateMonthlyInr: true,
        payrollRelationship: true,
        commercialModel: true,
        derivedEmployeeCategory: true,
        conversionClause: true,
        contractTerm: true,
        skills: { include: { skill: true } },
        client: { select: { id: true, name: true, code: true } }
      }
      },
      sourceChannel: true
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: link.id,
      eventType: 'hire_candidate_linked_to_requisition',
      metadata: {
        candidateId,
        requisitionId: payload.requisitionId,
        sourceChannelId: payload.sourceChannelId
      }
    },
    ctx
  );

  return { candidateRequisition: link };
};

export const listRequisitionCandidates = async (
  tenantId: string,
  requisitionId: string,
  ctx: HireContext
) => {
  await ensureCandidateAccess(tenantId, ctx);
  await findRequisitionOrThrow(tenantId, requisitionId);

  const visibilityScope = await getCandidateVisibilityScope(tenantId, ctx);

  const candidateRequisitions = await prisma.hireCandidateRequisition.findMany({
    where: {
      tenantId,
      requisitionId,
      ...(visibilityScope !== null
        ? {
            candidate: {
              ownerMembershipId: { in: visibilityScope }
            }
          }
        : {})
    },
    orderBy: { createdAt: 'desc' },
    include: {
      candidate: {
        include: {
          currentCity: true,
          noticePeriod: true
        }
      },
      sourceChannel: true,
      screenings: {
        orderBy: { screeningDate: 'desc' },
        include: { reason: true }
      },
      interviewRounds: {
        orderBy: { sequence: 'asc' },
        include: { roundType: true, mode: true, outcomeReason: true }
      },
      submissions: {
        orderBy: { submittedAt: 'desc' },
        include: {
          clientContact: true,
          submittedBy: {
            select: {
              id: true,
              user: { select: { displayName: true, email: true } }
            }
          }
        }
      },
      owner: {
        select: {
          id: true,
          user: { select: { displayName: true, email: true } }
        }
      }
    }
  });

  return { candidateRequisitions };
};

export const hireCandidateUtils = {
  candidateInputSchema,
  candidateUpdateSchema,
  linkCandidateInputSchema,
  normalizeCandidatePhone
};
