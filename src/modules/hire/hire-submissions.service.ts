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
import { NotFoundError, ValidationError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

const nullableString = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

const candidateSubmissionInputSchema = z.object({
  submittedAt: z.coerce.date().optional().nullable(),
  clientContactId: nullableString(64),
  externalPortalSubmitted: z.boolean().default(false),
  externalPortalReference: nullableString(180),
  externalPortalSubmittedAt: z.coerce.date().optional().nullable(),
  fourthDayFollowUpAt: z.coerce.date().optional().nullable(),
  eighthDayFollowUpAt: z.coerce.date().optional().nullable(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
  clientFeedback: nullableString(2000),
  clientFeedbackAt: z.coerce.date().optional().nullable(),
  candidateFeedback: nullableString(2000),
  candidateFeedbackAt: z.coerce.date().optional().nullable(),
  status: z
    .enum(['submitted', 'awaiting_feedback', 'shortlisted', 'rejected', 'hold', 'withdrawn'])
    .default('submitted'),
  remarks: nullableString(2000)
});

const ensureSubmissionAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const findCandidateRequisitionOrThrow = async (tenantId: string, linkId: string) => {
  const link = await prisma.hireCandidateRequisition.findFirst({
    where: { id: linkId, tenantId },
    include: {
      requisition: {
        select: {
          id: true,
          clientId: true,
          status: true
        }
      }
    }
  });

  if (!link) {
    throw new NotFoundError('Hire candidate requisition', linkId);
  }

  return link;
};

const assertClientContactBelongsToRequisitionClient = async (
  tenantId: string,
  clientId: string,
  contactId: string | null
) => {
  if (!contactId) {
    return;
  }

  const contact = await prisma.hireClientContact.findFirst({
    where: { id: contactId, tenantId, clientId, status: 'active' },
    select: { id: true }
  });

  if (!contact) {
    throw new ValidationError('Submission SPOC must belong to the requisition client');
  }
};

const updateCandidateRequisitionStatus = async (
  candidateRequisitionId: string,
  status: z.infer<typeof candidateSubmissionInputSchema>['status'],
  submittedAt: Date
) => {
  const nextStatus =
    status === 'rejected'
      ? 'rejected'
      : status === 'hold'
        ? 'on_hold'
        : status === 'withdrawn'
          ? 'withdrawn'
          : status === 'shortlisted'
            ? 'screening'
            : 'submitted_to_client';

  await prisma.hireCandidateRequisition.update({
    where: { id: candidateRequisitionId },
    data: {
      status: nextStatus,
      resumeSharedToClientDate: submittedAt
    }
  });
};

export const createHireCandidateSubmission = async (
  tenantId: string,
  candidateRequisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureSubmissionAccess(tenantId, ctx);
  const link = await findCandidateRequisitionOrThrow(tenantId, candidateRequisitionId);
  const payload = candidateSubmissionInputSchema.parse(input);

  if (link.requisition.status === 'closed' || link.requisition.status === 'cancelled') {
    throw new ValidationError('Candidate cannot be submitted for a closed or cancelled requisition');
  }

  await assertClientContactBelongsToRequisitionClient(
    tenantId,
    link.requisition.clientId,
    payload.clientContactId
  );

  const submittedAt = payload.submittedAt ?? new Date();
  const submission = await prisma.hireCandidateSubmission.create({
    data: {
      tenantId,
      candidateRequisitionId,
      submittedAt,
      submittedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
      clientContactId: payload.clientContactId,
      externalPortalSubmitted: payload.externalPortalSubmitted,
      externalPortalReference: payload.externalPortalReference,
      externalPortalSubmittedAt: payload.externalPortalSubmitted
        ? payload.externalPortalSubmittedAt ?? submittedAt
        : null,
      fourthDayFollowUpAt: payload.fourthDayFollowUpAt,
      eighthDayFollowUpAt: payload.eighthDayFollowUpAt,
      nextFollowUpAt: payload.nextFollowUpAt,
      clientFeedback: payload.clientFeedback,
      clientFeedbackAt: payload.clientFeedbackAt,
      candidateFeedback: payload.candidateFeedback,
      candidateFeedbackAt: payload.candidateFeedbackAt,
      status: payload.status,
      remarks: payload.remarks
    },
    include: {
      clientContact: true,
      submittedBy: { select: { id: true, user: { select: { displayName: true, email: true } } } }
    }
  });

  await updateCandidateRequisitionStatus(candidateRequisitionId, payload.status, submittedAt);

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_submission',
      entityId: submission.id,
      eventType: 'hire_candidate_submitted_to_client',
      metadata: {
        candidateRequisitionId,
        status: payload.status,
        clientContactId: payload.clientContactId
      }
    },
    ctx
  );

  return { submission };
};

export const updateHireCandidateSubmission = async (
  tenantId: string,
  submissionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureSubmissionAccess(tenantId, ctx);
  const existing = await prisma.hireCandidateSubmission.findFirst({
    where: { id: submissionId, tenantId },
    include: {
      candidateRequisition: {
        include: {
          requisition: { select: { clientId: true, status: true } }
        }
      }
    }
  });

  if (!existing) {
    throw new NotFoundError('Hire candidate submission', submissionId);
  }

  const patch = candidateSubmissionInputSchema.partial().parse(input);
  const payload = {
    clientContactId: existing.clientContactId,
    externalPortalSubmitted: existing.externalPortalSubmitted,
    externalPortalReference: existing.externalPortalReference,
    externalPortalSubmittedAt: existing.externalPortalSubmittedAt,
    fourthDayFollowUpAt: existing.fourthDayFollowUpAt,
    eighthDayFollowUpAt: existing.eighthDayFollowUpAt,
    nextFollowUpAt: existing.nextFollowUpAt,
    clientFeedback: existing.clientFeedback,
    clientFeedbackAt: existing.clientFeedbackAt,
    candidateFeedback: existing.candidateFeedback,
    candidateFeedbackAt: existing.candidateFeedbackAt,
    status: existing.status as z.infer<typeof candidateSubmissionInputSchema>['status'],
    remarks: existing.remarks,
    ...patch,
    submittedAt: patch.submittedAt ?? existing.submittedAt
  };

  await assertClientContactBelongsToRequisitionClient(
    tenantId,
    existing.candidateRequisition.requisition.clientId,
    payload.clientContactId
  );

  const updated = await prisma.hireCandidateSubmission.update({
    where: { id: submissionId },
    data: {
      submittedAt: payload.submittedAt,
      clientContactId: payload.clientContactId,
      externalPortalSubmitted: payload.externalPortalSubmitted,
      externalPortalReference: payload.externalPortalReference,
      externalPortalSubmittedAt: payload.externalPortalSubmitted
        ? payload.externalPortalSubmittedAt ?? payload.submittedAt
        : null,
      fourthDayFollowUpAt: payload.fourthDayFollowUpAt,
      eighthDayFollowUpAt: payload.eighthDayFollowUpAt,
      nextFollowUpAt: payload.nextFollowUpAt,
      clientFeedback: payload.clientFeedback,
      clientFeedbackAt: payload.clientFeedbackAt,
      candidateFeedback: payload.candidateFeedback,
      candidateFeedbackAt: payload.candidateFeedbackAt,
      status: payload.status,
      remarks: payload.remarks
    },
    include: {
      clientContact: true,
      submittedBy: { select: { id: true, user: { select: { displayName: true, email: true } } } }
    }
  });

  await updateCandidateRequisitionStatus(
    existing.candidateRequisitionId,
    payload.status,
    payload.submittedAt
  );

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_candidate_submission_updated',
      entityType: 'hire_candidate_submission',
      entityId: submissionId,
      metadata: { status: payload.status }
    },
    ctx
  );

  return { submission: updated };
};

export const hireSubmissionUtils = {
  candidateSubmissionInputSchema
};
