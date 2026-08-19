import { Prisma } from '@prisma/client';
import { z } from 'zod';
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
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const nullableString = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

const screeningOutcomeSchema = z.enum([
  'pending',
  'shortlisted',
  'rejected',
  'not_reachable',
  'not_interested',
  'on_hold_requirement'
]);

const fitStatusSchema = z.enum(['fit', 'concern', 'not_fit', 'unknown']);

const screeningInputSchema = z.object({
  score: z.coerce.number().int().min(1).max(5),
  screeningDate: z.coerce.date().optional().nullable(),
  confirmedCtcMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  confirmedNoticePeriodId: nullableString(64),
  confirmedAvailabilityDate: z.coerce.date().optional().nullable(),
  confirmedAvailabilityEndDate: z.coerce.date().optional().nullable(),
  skillFit: fitStatusSchema.default('unknown'),
  locationFit: fitStatusSchema.default('unknown'),
  shiftFit: fitStatusSchema.default('unknown'),
  outcome: screeningOutcomeSchema,
  reasonId: nullableString(64),
  remarks: nullableString(1000)
}).superRefine((value, ctx) => {
  if (
    value.confirmedAvailabilityDate &&
    value.confirmedAvailabilityEndDate &&
    value.confirmedAvailabilityEndDate < value.confirmedAvailabilityDate
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['confirmedAvailabilityEndDate'],
      message: 'Available to date cannot be earlier than available from date'
    });
  }
});

const toDecimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

const ensureScreeningAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const linkSelect = {
  id: true,
  tenantId: true,
  status: true,
  onHoldDueToRequirement: true,
  requisitionId: true,
  candidateId: true,
  requisition: {
    select: {
      id: true,
      status: true,
      targetJoiningDate: true,
      budgetOrRateMonthlyInr: true,
      experienceMinYears: true,
      experienceMaxYears: true,
      shift: true,
      workModel: true,
      skills: {
        select: {
          skill: { select: { id: true, name: true } }
        }
      }
    }
  },
  candidate: {
    select: {
      id: true,
      expectedCtcMonthlyInr: true,
      totalExperienceYears: true,
      relevantExperienceYears: true,
      noticePeriod: { select: { id: true, label: true, approxDays: true } },
      currentCity: { select: { id: true, city: true, state: true } }
    }
  }
} satisfies Prisma.HireCandidateRequisitionSelect;

const findCandidateRequisitionOrThrow = async (tenantId: string, linkId: string) => {
  const link = await prisma.hireCandidateRequisition.findFirst({
    where: { id: linkId, tenantId },
    select: linkSelect
  });

  if (!link) {
    throw new NotFoundError('Hire candidate requisition', linkId);
  }

  return link;
};

const assertReasonBelongsToTenant = async (
  tenantId: string,
  reasonId: string | null,
  required: boolean
) => {
  if (!reasonId) {
    if (required) {
      throw new ValidationError('A rejection reason is required for this screening outcome');
    }
    return;
  }

  const reason = await prisma.hireReason.findFirst({
    where: { id: reasonId, tenantId, reasonKind: 'rejection', status: 'active' },
    select: { id: true }
  });

  if (!reason) {
    throw new NotFoundError('Hire rejection reason', reasonId);
  }
};

const assertNoticePeriodBelongsToTenant = async (
  tenantId: string,
  noticePeriodId: string | null
) => {
  if (!noticePeriodId) {
    return;
  }

  const noticePeriod = await prisma.hireNoticePeriod.findFirst({
    where: { id: noticePeriodId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!noticePeriod) {
    throw new NotFoundError('Hire notice period', noticePeriodId);
  }
};

export const resolveScreeningLinkStatus = (
  outcome: z.infer<typeof screeningOutcomeSchema>
) => {
  if (outcome === 'shortlisted') {
    return 'in_interview' as const;
  }

  if (outcome === 'rejected') {
    return 'rejected' as const;
  }

  if (outcome === 'not_interested') {
    return 'withdrawn' as const;
  }

  if (outcome === 'on_hold_requirement') {
    return 'on_hold' as const;
  }

  return 'screening' as const;
};

export const buildScreeningEligibilitySignals = (
  link: Awaited<ReturnType<typeof findCandidateRequisitionOrThrow>>,
  input: z.infer<typeof screeningInputSchema>
) => {
  const confirmedCtc = input.confirmedCtcMonthlyInr ?? null;
  const expectedCtc = link.candidate.expectedCtcMonthlyInr
    ? Number(link.candidate.expectedCtcMonthlyInr)
    : null;
  const budget = link.requisition.budgetOrRateMonthlyInr
    ? Number(link.requisition.budgetOrRateMonthlyInr)
    : null;
  const experience = link.candidate.relevantExperienceYears ?? link.candidate.totalExperienceYears;
  const experienceNumber = experience ? Number(experience) : null;
  const noticeDays = link.candidate.noticePeriod?.approxDays ?? null;
  const targetJoiningDate = link.requisition.targetJoiningDate ?? null;
  const availabilityDate = input.confirmedAvailabilityDate ?? null;

  return {
    score: input.score,
    budgetFit:
      budget === null
        ? 'unknown'
        : (confirmedCtc ?? expectedCtc ?? 0) <= budget
          ? 'fit'
          : 'above_budget',
    experienceFit:
      experienceNumber === null
        ? 'unknown'
        : link.requisition.experienceMinYears && experienceNumber < Number(link.requisition.experienceMinYears)
          ? 'below_minimum'
          : link.requisition.experienceMaxYears && experienceNumber > Number(link.requisition.experienceMaxYears)
            ? 'above_maximum'
            : 'fit',
    noticeFit:
      !targetJoiningDate || !availabilityDate
        ? 'unknown'
        : availabilityDate.getTime() <= targetJoiningDate.getTime()
          ? 'fit'
          : 'after_target',
    noticeDays,
    requiredSkills: link.requisition.skills.map((item) => item.skill.name),
    skillFit: input.skillFit,
    locationFit: input.locationFit,
    shiftFit: input.shiftFit,
    requiredShift: link.requisition.shift,
    requiredWorkModel: link.requisition.workModel,
    candidateLocation: link.candidate.currentCity
      ? `${link.candidate.currentCity.city}, ${link.candidate.currentCity.state}`
      : null
  };
};

export const recordHireScreening = async (
  tenantId: string,
  candidateRequisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureScreeningAccess(tenantId, ctx);
  const link = await findCandidateRequisitionOrThrow(tenantId, candidateRequisitionId);
  const payload = screeningInputSchema.parse(input);
  await Promise.all([
    assertReasonBelongsToTenant(tenantId, payload.reasonId, payload.outcome === 'rejected'),
    assertNoticePeriodBelongsToTenant(tenantId, payload.confirmedNoticePeriodId)
  ]);

  if (link.requisition.status === 'closed' || link.requisition.status === 'cancelled') {
    throw new ConflictError('Screening cannot be recorded for a closed or cancelled requisition');
  }

  const nextStatus = resolveScreeningLinkStatus(payload.outcome);
  const eligibilitySignals = buildScreeningEligibilitySignals(link, payload);

  const screening = await prisma.$transaction(async (tx) => {
    const created = await tx.hireScreening.create({
      // The generated Prisma client gains `confirmedAvailabilityEndDate` when the accompanying migration is applied.
      data: {
        tenantId,
        candidateRequisitionId,
        screeningDate: payload.screeningDate ?? new Date(),
        screenedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
        score: payload.score,
        confirmedCtcMonthlyInr: toDecimalOrNull(payload.confirmedCtcMonthlyInr),
        confirmedNoticePeriodId: payload.confirmedNoticePeriodId,
        confirmedAvailabilityDate: payload.confirmedAvailabilityDate,
        confirmedAvailabilityEndDate: payload.confirmedAvailabilityEndDate,
        skillFit: payload.skillFit,
        locationFit: payload.locationFit,
        shiftFit: payload.shiftFit,
        outcome: payload.outcome,
        reasonId: payload.reasonId,
        remarks: payload.remarks
      } as unknown as Prisma.HireScreeningUncheckedCreateInput
    });

    await tx.hireCandidateRequisition.update({
      where: { id: candidateRequisitionId },
      data: {
        status: nextStatus,
        onHoldDueToRequirement:
          payload.outcome === 'on_hold_requirement' ? true : link.onHoldDueToRequirement
      }
    });

    return created;
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: candidateRequisitionId,
      eventType: 'hire_screening_recorded',
      metadata: {
        candidateRequisitionId,
        screeningId: screening.id,
        outcome: payload.outcome,
        score: payload.score,
        skillFit: payload.skillFit,
        locationFit: payload.locationFit,
        shiftFit: payload.shiftFit,
        remarks: payload.remarks,
        nextCandidateStatus: nextStatus,
        eligibilitySignals
      }
    },
    ctx
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_screening_recorded',
      entityType: 'hire_candidate_requisition',
      entityId: candidateRequisitionId,
      metadata: { outcome: payload.outcome, nextCandidateStatus: nextStatus }
    },
    ctx
  );

  return {
    screening: await prisma.hireScreening.findFirst({
      where: { id: screening.id, tenantId },
      include: {
        reason: true,
        confirmedNoticePeriod: true,
        screenedBy: {
          select: {
            id: true,
            user: { select: { displayName: true, email: true } }
          }
        }
      }
    }),
    candidateRequisition: await prisma.hireCandidateRequisition.findFirst({
      where: { id: candidateRequisitionId, tenantId },
      include: {
        candidate: true,
        requisition: {
          select: {
            id: true,
            requisitionCode: true,
            positionTitle: true,
            status: true,
            client: { select: { name: true, code: true } }
          }
        },
        screenings: { orderBy: { screeningDate: 'desc' }, include: { reason: true } }
      }
    }),
    eligibilitySignals
  };
};

export const hireScreeningUtils = {
  screeningInputSchema,
  resolveScreeningLinkStatus,
  buildScreeningEligibilitySignals
};
