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
import type { HireRole } from '@/modules/hire/hire-authorization.service';
import {
  countActiveAcceptedHirePaths,
  ensureHireTenantScope,
  recordHireActivity,
  syncHireRequisitionPositionsFilled,
  writeHireAudit
} from '@/modules/hire/hire-foundation.service';
import { createOnboardingCaseFromAcceptedOffer } from '@/modules/hire/hire-onboarding.service';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const terminalOfferStatuses = new Set(['accepted', 'declined', 'expired', 'superseded']);
const approverRoles: HireRole[] = ['ta_lead', 'hr_manager', 'hire_admin'];

const nullableString = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

const offerInputSchema = z.object({
  candidateCompMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  candidateAnnualCtcInr: z.coerce.number().min(0).optional().nullable(),
  clientBillingRateMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  joiningDate: z.coerce.date().optional().nullable(),
  expiryAt: z.coerce.date().optional().nullable(),
  releaseRemarks: nullableString(2000),
  approvalRemarks: nullableString(2000),
  revisionReason: nullableString(500)
});

const offerRemarksSchema = z.object({
  remarks: nullableString(2000)
});

const offerRevisionSchema = offerInputSchema.extend({
  revisionReason: z.string().trim().min(1).max(500)
});

const offerResponseSchema = z.object({
  response: z.enum(['accepted', 'declined']),
  declineReasonId: nullableString(64),
  responseRemarks: nullableString(2000)
});

const toDecimalOrNull = (value: number | null | undefined) =>
  value === null || value === undefined ? null : new Prisma.Decimal(value);

const resolveOfferAnnualCtc = (payload: z.infer<typeof offerInputSchema>) =>
  payload.candidateAnnualCtcInr ??
  (payload.candidateCompMonthlyInr !== null && payload.candidateCompMonthlyInr !== undefined
    ? payload.candidateCompMonthlyInr * 12
    : null);

const ensureOfferAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const ensureOfferApprovalAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  const canApprove =
    ctx.scope === 'platform' ||
    capabilities.isTenantAdmin ||
    approverRoles.some((role) => capabilities.roles.includes(role));

  if (!canApprove) {
    throw new ConflictError('Offer approval requires tenant admin, TA lead, HR manager, or Hire admin access');
  }
};

const offerActorSelect = {
  id: true,
  user: { select: { displayName: true, email: true } }
};

const includeOffer = {
  createdBy: { select: offerActorSelect },
  approvedBy: { select: offerActorSelect },
  releasedBy: { select: offerActorSelect },
  respondedBy: { select: offerActorSelect }
} satisfies Prisma.HireOfferInclude;

const addDefaultExpiry = (expiryAt: Date | null | undefined) => {
  if (expiryAt) {
    return expiryAt;
  }

  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date;
};

const assertOfferNumbers = (
  payload: z.infer<typeof offerInputSchema>,
  link: Awaited<ReturnType<typeof findCandidateRequisitionForOfferOrThrow>>
) => {
  if (!payload.candidateCompMonthlyInr && !payload.candidateAnnualCtcInr) {
    throw new ValidationError('Candidate monthly compensation or annual CTC is required for an offer');
  }

  const needsClientBilling =
    link.requisition.commercialModel === 'contract_margin' ||
    link.requisition.commercialModel === 'contract_plus_conversion' ||
    link.requisition.commercialModel === 'management_fee';

  if (needsClientBilling && !payload.clientBillingRateMonthlyInr) {
    throw new ValidationError('Client billing rate is required for this commercial model');
  }
};

const findCandidateRequisitionForOfferOrThrow = async (tenantId: string, linkId: string) => {
  const link = await prisma.hireCandidateRequisition.findFirst({
    where: { id: linkId, tenantId },
    include: {
      selection: true,
      requisition: {
        select: {
          id: true,
          status: true,
          commercialModel: true,
          payrollRelationship: true
        }
      },
      offers: {
        orderBy: { version: 'desc' },
        include: includeOffer
      }
    }
  });

  if (!link) {
    throw new NotFoundError('Hire candidate requisition', linkId);
  }

  return link;
};

const findOfferOrThrow = async (tenantId: string, offerId: string) => {
  const offer = await prisma.hireOffer.findFirst({
    where: { id: offerId, tenantId },
    include: {
      ...includeOffer,
      candidateRequisition: {
        include: {
          selection: true,
          requisition: {
            select: {
              id: true,
              status: true,
              commercialModel: true,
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

  return offer;
};

const assertCanCreateOfferForLink = (
  link: Awaited<ReturnType<typeof findCandidateRequisitionForOfferOrThrow>>
) => {
  if (link.requisition.status === 'closed' || link.requisition.status === 'cancelled') {
    throw new ConflictError('Offer cannot be created for a closed or cancelled requisition');
  }

  if (link.selection?.decision !== 'approved') {
    throw new ConflictError('Offer can be created only after approved selection');
  }

  const activeOffer = link.offers.find((offer) => !terminalOfferStatuses.has(offer.status));
  if (activeOffer) {
    throw new ConflictError('This candidate already has an active offer. Revise the offer instead.');
  }
};

const assertRequisitionHasSeatCapacityForFinalHire = async ({
  tenantId,
  requisitionId,
  currentCandidateRequisitionId
}: {
  tenantId: string;
  requisitionId: string;
  currentCandidateRequisitionId: string;
}) => {
  const requisition = await prisma.hireRequisition.findFirst({
    where: { id: requisitionId, tenantId },
    select: {
      id: true,
      numberOfPositions: true
    }
  });

  if (!requisition) {
    throw new NotFoundError('Hire requisition', requisitionId);
  }

  const otherAcceptedCount = await countActiveAcceptedHirePaths(
    tenantId,
    requisitionId,
    currentCandidateRequisitionId
  );

  if (otherAcceptedCount >= requisition.numberOfPositions) {
    throw new ConflictError('All openings for this requisition are already consumed by accepted hire paths');
  }
};

const buildOfferData = (
  tenantId: string,
  candidateRequisitionId: string,
  version: number,
  payload: z.infer<typeof offerInputSchema>,
  ctx: HireContext
) => ({
  tenantId,
  candidateRequisitionId,
  version,
  status: 'draft' as const,
  candidateCompMonthlyInr: toDecimalOrNull(payload.candidateCompMonthlyInr),
  candidateAnnualCtcInr: toDecimalOrNull(resolveOfferAnnualCtc(payload)),
  clientBillingRateMonthlyInr: toDecimalOrNull(payload.clientBillingRateMonthlyInr),
  joiningDate: payload.joiningDate ?? null,
  expiryAt: addDefaultExpiry(payload.expiryAt),
  releaseRemarks: payload.releaseRemarks,
  approvalRemarks: payload.approvalRemarks,
  revisionReason: payload.revisionReason,
  createdByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
});

const recordOfferEvent = async (
  tenantId: string,
  candidateRequisitionId: string,
  eventType: string,
  offer: { id: string; version: number; status: string },
  ctx: HireContext
) => {
  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: candidateRequisitionId,
      eventType,
      metadata: {
        offerId: offer.id,
        version: offer.version,
        status: offer.status
      }
    },
    ctx
  );
};

export const createHireOffer = async (
  tenantId: string,
  candidateRequisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferAccess(tenantId, ctx);
  const payload = offerInputSchema.parse(input);
  const link = await findCandidateRequisitionForOfferOrThrow(tenantId, candidateRequisitionId);
  assertCanCreateOfferForLink(link);
  assertOfferNumbers(payload, link);

  const latestVersion = link.offers[0]?.version ?? 0;
  const offer = await prisma.hireOffer.create({
    data: buildOfferData(tenantId, candidateRequisitionId, latestVersion + 1, payload, ctx),
    include: includeOffer
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_offer_created',
      entityType: 'hire_offer',
      entityId: offer.id,
      metadata: { candidateRequisitionId, version: offer.version }
    },
    ctx
  );
  await recordOfferEvent(tenantId, candidateRequisitionId, 'hire_offer_created', offer, ctx);

  return { offer };
};

export const submitHireOfferForApproval = async (
  tenantId: string,
  offerId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferAccess(tenantId, ctx);
  const payload = offerRemarksSchema.parse(input);
  const offer = await findOfferOrThrow(tenantId, offerId);

  if (offer.status !== 'draft') {
    throw new ConflictError('Only draft offers can be submitted for approval');
  }

  const updated = await prisma.hireOffer.update({
    where: { id: offerId },
    data: {
      status: 'pending_approval',
      approvalRemarks: payload.remarks ?? offer.approvalRemarks
    },
    include: includeOffer
  });

  await writeHireAudit({ tenantId, action: 'hire_offer_submitted', entityType: 'hire_offer', entityId: offerId }, ctx);
  await recordOfferEvent(tenantId, offer.candidateRequisitionId, 'hire_offer_submitted', updated, ctx);
  return { offer: updated };
};

export const approveHireOffer = async (
  tenantId: string,
  offerId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferApprovalAccess(tenantId, ctx);
  const payload = offerRemarksSchema.parse(input);
  const offer = await findOfferOrThrow(tenantId, offerId);

  if (offer.status !== 'pending_approval' && offer.status !== 'draft') {
    throw new ConflictError('Only draft or pending approval offers can be approved');
  }

  const updated = await prisma.hireOffer.update({
    where: { id: offerId },
    data: {
      status: 'approved',
      approvalRemarks: payload.remarks ?? offer.approvalRemarks,
      approvedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      approvedAt: new Date()
    },
    include: includeOffer
  });

  await writeHireAudit({ tenantId, action: 'hire_offer_approved', entityType: 'hire_offer', entityId: offerId }, ctx);
  await recordOfferEvent(tenantId, offer.candidateRequisitionId, 'hire_offer_approved', updated, ctx);
  return { offer: updated };
};

export const releaseHireOffer = async (
  tenantId: string,
  offerId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferAccess(tenantId, ctx);
  const payload = offerRemarksSchema.parse(input);
  const offer = await findOfferOrThrow(tenantId, offerId);

  if (offer.status !== 'approved') {
    throw new ConflictError('Offer must be approved before release');
  }

  const updated = await prisma.hireOffer.update({
    where: { id: offerId },
    data: {
      status: 'released',
      releaseRemarks: payload.remarks ?? offer.releaseRemarks,
      releasedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      releasedAt: new Date()
    },
    include: includeOffer
  });

  await writeHireAudit({ tenantId, action: 'hire_offer_released', entityType: 'hire_offer', entityId: offerId }, ctx);
  await recordOfferEvent(tenantId, offer.candidateRequisitionId, 'hire_offer_released', updated, ctx);
  return { offer: updated };
};

export const reviseHireOffer = async (
  tenantId: string,
  offerId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferAccess(tenantId, ctx);
  const payload = offerRevisionSchema.parse(input);
  const offer = await findOfferOrThrow(tenantId, offerId);

  if (offer.status === 'accepted') {
    throw new ConflictError('Accepted offers cannot be revised');
  }

  const link = await findCandidateRequisitionForOfferOrThrow(tenantId, offer.candidateRequisitionId);
  assertOfferNumbers(payload, link);
  const nextVersion = (link.offers[0]?.version ?? offer.version) + 1;

  const revised = await prisma.$transaction(async (tx) => {
    await tx.hireOffer.update({
      where: { id: offerId },
      data: { status: 'superseded' }
    });

    return tx.hireOffer.create({
      data: buildOfferData(tenantId, offer.candidateRequisitionId, nextVersion, payload, ctx),
      include: includeOffer
    });
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_offer_revised',
      entityType: 'hire_offer',
      entityId: revised.id,
      metadata: { supersededOfferId: offerId, version: revised.version }
    },
    ctx
  );
  await recordOfferEvent(tenantId, offer.candidateRequisitionId, 'hire_offer_revised', revised, ctx);
  return { offer: revised };
};

export const recordHireOfferResponse = async (
  tenantId: string,
  offerId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureOfferAccess(tenantId, ctx);
  const payload = offerResponseSchema.parse(input);
  const offer = await findOfferOrThrow(tenantId, offerId);

  if (offer.status !== 'released') {
    throw new ConflictError('Only released offers can receive a candidate response');
  }

  if (offer.expiryAt && offer.expiryAt < new Date()) {
    await prisma.hireOffer.update({ where: { id: offerId }, data: { status: 'expired' } });
    throw new ConflictError('Offer has expired and cannot receive a response');
  }

  if (payload.response === 'declined' && !payload.responseRemarks && !payload.declineReasonId) {
    throw new ValidationError('Decline reason or response remarks are required when an offer is declined');
  }

  if (payload.response === 'accepted') {
    await assertRequisitionHasSeatCapacityForFinalHire({
      tenantId,
      requisitionId: offer.candidateRequisition.requisition.id,
      currentCandidateRequisitionId: offer.candidateRequisitionId
    });
  }

  const updated = await prisma.hireOffer.update({
    where: { id: offerId },
    data: {
      status: payload.response,
      declineReasonId: payload.response === 'declined' ? payload.declineReasonId : null,
      responseRemarks: payload.responseRemarks,
      respondedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      respondedAt: new Date()
    },
    include: includeOffer
  });

  await syncHireRequisitionPositionsFilled(
    tenantId,
    offer.candidateRequisition.requisition.id
  );

  await writeHireAudit(
    { tenantId, action: `hire_offer_${payload.response}`, entityType: 'hire_offer', entityId: offerId },
    ctx
  );
  await recordOfferEvent(
    tenantId,
    offer.candidateRequisitionId,
    payload.response === 'accepted' ? 'hire_offer_accepted' : 'hire_offer_declined',
    updated,
    ctx
  );
  const onboarding =
    payload.response === 'accepted'
      ? await createOnboardingCaseFromAcceptedOffer(tenantId, offerId, ctx)
      : null;

  return { offer: updated, onboardingCase: onboarding?.onboardingCase ?? null };
};

export const hireOfferUtils = {
  offerInputSchema,
  offerResponseSchema,
  terminalOfferStatuses,
  resolveOfferAnnualCtc
};
