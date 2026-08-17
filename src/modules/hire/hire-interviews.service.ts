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

const idArraySchema = z.array(z.string().trim().min(1)).default([]);

const scheduleInterviewRoundSchema = z.object({
  sequence: z.coerce.number().int().min(1).max(50),
  roundTypeId: z.string().trim().min(1).max(64),
  conductor: z.enum(['internal', 'client']),
  scheduledAt: z.coerce.date().optional().nullable(),
  modeId: nullableString(64),
  modeLinkOrVenue: nullableString(500),
  internalInterviewerMembershipIds: idArraySchema,
  clientPanelContactIds: idArraySchema
});

const interviewOutcomeSchema = z.object({
  status: z.enum(['in_progress', 'cleared', 'rejected', 'hold', 'no_show']),
  outcomeReasonId: nullableString(64),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  panelOrClientFeedback: nullableString(2000),
  candidateExperienceFeedback: nullableString(2000),
  clientFeedbackDate: z.coerce.date().optional().nullable(),
  externalPortalSubmitted: z.boolean().default(false),
  externalPortalReference: nullableString(180),
  externalPortalSubmittedDate: z.coerce.date().optional().nullable(),
  followUpDate: z.coerce.date().optional().nullable()
});

const rescheduleInterviewRoundSchema = z.object({
  scheduledAt: z.coerce.date(),
  reason: nullableString(500),
  modeId: nullableString(64),
  modeLinkOrVenue: nullableString(500)
});

const ensureInterviewAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const toJsonArray = (values: string[]) =>
  [...new Set(values)].filter(Boolean) as Prisma.InputJsonArray;

const appendRescheduleHistory = (
  current: Prisma.JsonValue,
  entry: Record<string, unknown>
) => {
  const history = Array.isArray(current) ? current : [];
  return [...history, entry] as Prisma.InputJsonArray;
};

const assertRoundTypeBelongsToTenant = async (tenantId: string, roundTypeId: string) => {
  const roundType = await prisma.hireRoundType.findFirst({
    where: { id: roundTypeId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!roundType) {
    throw new NotFoundError('Hire round type', roundTypeId);
  }
};

const assertModeBelongsToTenant = async (tenantId: string, modeId: string | null) => {
  if (!modeId) {
    return;
  }

  const mode = await prisma.hireInterviewMode.findFirst({
    where: { id: modeId, tenantId, status: 'active' },
    select: { id: true }
  });

  if (!mode) {
    throw new NotFoundError('Hire interview mode', modeId);
  }
};

const assertMembershipsBelongToTenant = async (tenantId: string, membershipIds: string[]) => {
  const uniqueIds = [...new Set(membershipIds)];
  if (uniqueIds.length === 0) {
    return;
  }

  const count = await prisma.membership.count({
    where: { tenantId, status: 'active', id: { in: uniqueIds } }
  });

  if (count !== uniqueIds.length) {
    throw new ValidationError('All internal interviewers must be active tenant memberships');
  }
};

const assertClientContactsBelongToRequisitionClient = async (
  tenantId: string,
  clientId: string,
  contactIds: string[]
) => {
  const uniqueIds = [...new Set(contactIds)];
  if (uniqueIds.length === 0) {
    return;
  }

  const count = await prisma.hireClientContact.count({
    where: { tenantId, clientId, status: 'active', id: { in: uniqueIds } }
  });

  if (count !== uniqueIds.length) {
    throw new ValidationError('All client panel contacts must belong to the requisition client');
  }
};

const findCandidateRequisitionOrThrow = async (tenantId: string, linkId: string) => {
  const link = await prisma.hireCandidateRequisition.findFirst({
    where: { id: linkId, tenantId },
    include: {
      requisition: {
        select: {
          id: true,
          clientId: true,
          status: true,
          rounds: { orderBy: { sequence: 'asc' } }
        }
      }
    }
  });

  if (!link) {
    throw new NotFoundError('Hire candidate requisition', linkId);
  }

  return link;
};

const findInterviewRoundOrThrow = async (tenantId: string, roundId: string) => {
  const round = await prisma.hireInterviewRound.findFirst({
    where: { id: roundId, tenantId },
    include: {
      candidateRequisition: true,
      roundType: true,
      mode: true,
      outcomeReason: true
    }
  });

  if (!round) {
    throw new NotFoundError('Hire interview round', roundId);
  }

  return round;
};

const assertOutcomeReason = async (
  tenantId: string,
  reasonId: string | null,
  reasonKind: 'rejection' | 'hold' | null
) => {
  if (!reasonKind) {
    return;
  }

  if (!reasonId) {
    throw new ValidationError(
      reasonKind === 'rejection'
        ? 'A rejection reason is required for rejected interview rounds'
        : 'A hold reason is required for held interview rounds'
    );
  }

  const reason = await prisma.hireReason.findFirst({
    where: { id: reasonId, tenantId, reasonKind, status: 'active' },
    select: { id: true }
  });

  if (!reason) {
    throw new NotFoundError(`Hire ${reasonKind} reason`, reasonId);
  }
};

export const shouldMarkSubmittedToClient = (
  conductor: 'internal' | 'client',
  currentStatus: string
) => conductor === 'client' && currentStatus !== 'submitted_to_client';

export const scheduleInterviewRound = async (
  tenantId: string,
  candidateRequisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureInterviewAccess(tenantId, ctx);
  const payload = scheduleInterviewRoundSchema.parse(input);
  if (payload.scheduledAt && payload.scheduledAt <= new Date()) {
    throw new ValidationError('Interview schedule must be in the future');
  }
  const link = await findCandidateRequisitionOrThrow(tenantId, candidateRequisitionId);

  if (link.requisition.status === 'closed' || link.requisition.status === 'cancelled') {
    throw new ConflictError('Interview cannot be scheduled for a closed or cancelled requisition');
  }

  if (payload.conductor === 'internal' && payload.clientPanelContactIds.length > 0) {
    throw new ValidationError('Internal rounds cannot have client panel contacts');
  }

  if (payload.conductor === 'client' && payload.internalInterviewerMembershipIds.length > 0) {
    throw new ValidationError('Client rounds cannot have internal interviewer memberships');
  }

  await Promise.all([
    assertRoundTypeBelongsToTenant(tenantId, payload.roundTypeId),
    assertModeBelongsToTenant(tenantId, payload.modeId),
    assertMembershipsBelongToTenant(tenantId, payload.internalInterviewerMembershipIds),
    assertClientContactsBelongToRequisitionClient(
      tenantId,
      link.requisition.clientId,
      payload.clientPanelContactIds
    )
  ]);

  const status = payload.scheduledAt ? 'scheduled' : 'awaiting_schedule';
  const submitToClient = shouldMarkSubmittedToClient(payload.conductor, link.status);

  const interviewRound = await prisma.$transaction(async (tx) => {
    const created = await tx.hireInterviewRound.create({
      data: {
        tenantId,
        candidateRequisitionId,
        sequence: payload.sequence,
        roundTypeId: payload.roundTypeId,
        conductor: payload.conductor,
        scheduledAt: payload.scheduledAt,
        modeId: payload.modeId,
        modeLinkOrVenue: payload.modeLinkOrVenue,
        internalInterviewerMembershipIds: toJsonArray(payload.internalInterviewerMembershipIds),
        clientPanelContactIds: toJsonArray(payload.clientPanelContactIds),
        status,
        scheduledByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      }
    });

    await tx.hireCandidateRequisition.update({
      where: { id: candidateRequisitionId },
      data: {
        status: submitToClient ? 'submitted_to_client' : 'in_interview',
        resumeSharedToClientDate:
          submitToClient && !link.resumeSharedToClientDate ? new Date() : link.resumeSharedToClientDate
      }
    });

    return created;
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_interview_round',
      entityId: interviewRound.id,
      eventType: 'hire_interview_round_scheduled',
      metadata: {
        candidateRequisitionId,
        sequence: payload.sequence,
        conductor: payload.conductor,
        submittedToClient: submitToClient
      }
    },
    ctx
  );

  return { interviewRound: await findInterviewRoundOrThrow(tenantId, interviewRound.id) };
};

export const recordInterviewOutcome = async (
  tenantId: string,
  roundId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureInterviewAccess(tenantId, ctx);
  const round = await findInterviewRoundOrThrow(tenantId, roundId);
  const payload = interviewOutcomeSchema.parse(input);
  const reasonKind =
    payload.status === 'rejected' ? 'rejection' : payload.status === 'hold' ? 'hold' : null;

  await assertOutcomeReason(tenantId, payload.outcomeReasonId, reasonKind);

  if (payload.status === 'hold' && !payload.followUpDate) {
    throw new ValidationError('A follow-up date is required for held interview rounds');
  }

  if (round.status === 'cleared' || round.status === 'rejected') {
    throw new ConflictError('Finalized interview rounds cannot be updated');
  }

  const updated = await prisma.hireInterviewRound.update({
    where: { id: roundId },
    data: {
      status: payload.status,
      outcomeReasonId: payload.outcomeReasonId,
      rating: payload.rating,
      panelOrClientFeedback: payload.panelOrClientFeedback,
      candidateExperienceFeedback: payload.candidateExperienceFeedback,
      clientFeedbackDate: payload.clientFeedbackDate,
      externalPortalSubmitted: payload.externalPortalSubmitted,
      externalPortalReference: payload.externalPortalReference,
      externalPortalSubmittedDate: payload.externalPortalSubmitted
        ? payload.externalPortalSubmittedDate ?? new Date()
        : null,
      followUpDate: payload.followUpDate
    }
  });

  if (payload.status === 'rejected') {
    await prisma.hireCandidateRequisition.update({
      where: { id: round.candidateRequisitionId },
      data: { status: 'rejected' }
    });
  } else if (payload.status === 'hold') {
    await prisma.hireCandidateRequisition.update({
      where: { id: round.candidateRequisitionId },
      data: { status: 'on_hold' }
    });
  }

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_interview_outcome_recorded',
      entityType: 'hire_interview_round',
      entityId: roundId,
      metadata: { from: round.status, to: payload.status }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_interview_round',
      entityId: roundId,
      eventType: 'hire_interview_outcome_recorded',
      metadata: { from: round.status, to: payload.status, candidateRequisitionId: round.candidateRequisitionId }
    },
    ctx
  );

  return { interviewRound: await findInterviewRoundOrThrow(tenantId, updated.id) };
};

export const rescheduleInterviewRound = async (
  tenantId: string,
  roundId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureInterviewAccess(tenantId, ctx);
  const round = await findInterviewRoundOrThrow(tenantId, roundId);
  const payload = rescheduleInterviewRoundSchema.parse(input);
  if (payload.scheduledAt <= new Date()) {
    throw new ValidationError('Rescheduled interview time must be in the future');
  }
  if (round.scheduledAt && payload.scheduledAt <= round.scheduledAt) {
    throw new ValidationError('Rescheduled interview time must be after the current scheduled time');
  }
  await assertModeBelongsToTenant(tenantId, payload.modeId);

  if (round.status === 'cleared' || round.status === 'rejected') {
    throw new ConflictError('Finalized interview rounds cannot be rescheduled');
  }

  const updated = await prisma.hireInterviewRound.update({
    where: { id: roundId },
    data: {
      scheduledAt: payload.scheduledAt,
      modeId: payload.modeId ?? round.modeId,
      modeLinkOrVenue: payload.modeLinkOrVenue ?? round.modeLinkOrVenue,
      status: 'rescheduled',
      rescheduleHistory: appendRescheduleHistory(round.rescheduleHistory, {
        previousScheduledAt: round.scheduledAt,
        nextScheduledAt: payload.scheduledAt,
        reason: payload.reason,
        rescheduledAt: new Date(),
        actorMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null
      })
    }
  });

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_interview_round',
      entityId: roundId,
      eventType: 'hire_interview_round_rescheduled',
      metadata: { previousScheduledAt: round.scheduledAt, nextScheduledAt: payload.scheduledAt }
    },
    ctx
  );

  return { interviewRound: await findInterviewRoundOrThrow(tenantId, updated.id) };
};

export const hireInterviewUtils = {
  scheduleInterviewRoundSchema,
  interviewOutcomeSchema,
  rescheduleInterviewRoundSchema,
  shouldMarkSubmittedToClient
};
