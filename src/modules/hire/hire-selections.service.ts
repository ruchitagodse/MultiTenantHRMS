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

const nullableString = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value?.trim() ? value.trim() : null));

const selectionInputSchema = z.object({
  decision: z.enum(['recommended', 'approved', 'not_approved']).default('recommended'),
  recommendedCompMonthlyInr: z.coerce.number().min(0).optional().nullable(),
  clientConfirmationStatus: z
    .enum(['not_required', 'pending', 'confirmed', 'rejected'])
    .default('not_required'),
  recommendationRemarks: nullableString(2000),
  decisionRemarks: nullableString(2000),
  clientConfirmationRemarks: nullableString(2000)
});

const ensureSelectionAccess = async (tenantId: string, ctx: HireContext) => {
  ensureHireTenantScope(tenantId, ctx);
  assertHireCapability(await resolveHireCapabilities(ctx), 'canManageHireRecruitment');
};

const findCandidateRequisitionForSelectionOrThrow = async (tenantId: string, linkId: string) => {
  const link = await prisma.hireCandidateRequisition.findFirst({
    where: { id: linkId, tenantId },
    include: {
      requisition: {
        select: {
          id: true,
          status: true,
          hiringStream: true,
          numberOfPositions: true,
          positionsFilled: true,
          rounds: {
            select: { sequence: true },
            orderBy: { sequence: 'asc' }
          }
        }
      },
      interviewRounds: {
        select: {
          id: true,
          sequence: true,
          status: true
        },
        orderBy: { sequence: 'asc' }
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
      }
    }
  });

  if (!link) {
    throw new NotFoundError('Hire candidate requisition', linkId);
  }

  return link;
};

const getRequiredFinalSequence = (
  configuredRounds: Array<{ sequence: number }>,
  executedRounds: Array<{ sequence: number }>
) => {
  const configuredMax = configuredRounds.length
    ? Math.max(...configuredRounds.map((round) => round.sequence))
    : null;
  const executedMax = executedRounds.length
    ? Math.max(...executedRounds.map((round) => round.sequence))
    : null;

  return configuredMax ?? executedMax;
};

export const isSelectionEligible = ({
  configuredRounds,
  interviewRounds
}: {
  configuredRounds: Array<{ sequence: number }>;
  interviewRounds: Array<{ sequence: number; status: string }>;
}) => {
  if (interviewRounds.length === 0) {
    return false;
  }

  const finalSequence = getRequiredFinalSequence(configuredRounds, interviewRounds);
  if (!finalSequence) {
    return false;
  }

  const finalRound = interviewRounds.find((round) => round.sequence === finalSequence);
  return finalRound?.status === 'cleared';
};

const getSelectionEventType = (decision: z.infer<typeof selectionInputSchema>['decision']) =>
  decision === 'approved'
    ? 'hire_selection_approved'
    : decision === 'not_approved'
      ? 'hire_selection_not_approved'
      : 'hire_selection_recommended';

export const recordHireSelection = async (
  tenantId: string,
  candidateRequisitionId: string,
  input: Record<string, unknown>,
  ctx: HireContext
) => {
  await ensureSelectionAccess(tenantId, ctx);
  const payload = selectionInputSchema.parse(input);
  const link = await findCandidateRequisitionForSelectionOrThrow(tenantId, candidateRequisitionId);

  if (link.requisition.status === 'closed' || link.requisition.status === 'cancelled') {
    throw new ConflictError('Selection cannot be recorded for a closed or cancelled requisition');
  }

  if (
    payload.decision !== 'recommended' &&
    !isSelectionEligible({
      configuredRounds: link.requisition.rounds,
      interviewRounds: link.interviewRounds
    })
  ) {
    throw new ConflictError('Selection decision is allowed only after the final interview round is cleared');
  }

  const clientConfirmationStatus =
    link.requisition.hiringStream === 'external'
      ? payload.clientConfirmationStatus
      : 'not_required';

  if (
    payload.decision === 'approved' &&
    link.requisition.hiringStream === 'external' &&
    clientConfirmationStatus !== 'confirmed'
  ) {
    throw new ValidationError('External requisitions require confirmed client approval before selection can be approved');
  }

  if (link.selection?.decision === 'approved' || link.selection?.decision === 'not_approved') {
    if (link.selection.decision !== payload.decision) {
      throw new ConflictError('Finalized selection cannot be changed');
    }
  }

  if (
    payload.decision === 'approved' &&
    !link.selection &&
    link.requisition.positionsFilled >= link.requisition.numberOfPositions
  ) {
    throw new ConflictError('All approved positions are already filled for this requisition');
  }

  if (
    payload.decision === 'approved' &&
    link.selection?.decision !== 'approved' &&
    link.requisition.positionsFilled >= link.requisition.numberOfPositions
  ) {
    throw new ConflictError('All approved positions are already filled for this requisition');
  }

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const selection = link.selection
      ? await tx.hireSelection.update({
          where: { candidateRequisitionId: candidateRequisitionId },
          data: {
            decision: payload.decision,
            clientConfirmationStatus,
            recommendedCompMonthlyInr:
              payload.recommendedCompMonthlyInr === null || payload.recommendedCompMonthlyInr === undefined
                ? null
                : new Prisma.Decimal(payload.recommendedCompMonthlyInr),
            recommendationRemarks: payload.recommendationRemarks,
            decisionRemarks: payload.decisionRemarks,
            clientConfirmationRemarks: payload.clientConfirmationRemarks,
            recommendedByMembershipId:
              link.selection.recommendedByMembershipId ?? (ctx.scope === 'tenant' ? ctx.membershipId : null),
            approvedByMembershipId:
              payload.decision === 'approved' && ctx.scope === 'tenant'
                ? ctx.membershipId
                : link.selection.approvedByMembershipId,
            approvedAt:
              payload.decision === 'approved'
                ? link.selection.approvedAt ?? now
                : null,
            notApprovedAt:
              payload.decision === 'not_approved'
                ? link.selection.notApprovedAt ?? now
                : null,
            clientConfirmedAt:
              clientConfirmationStatus === 'confirmed'
                ? link.selection.clientConfirmedAt ?? now
                : null
          }
        })
      : await tx.hireSelection.create({
          data: {
            tenantId,
            candidateRequisitionId,
            decision: payload.decision,
            clientConfirmationStatus,
            recommendedCompMonthlyInr:
              payload.recommendedCompMonthlyInr === null || payload.recommendedCompMonthlyInr === undefined
                ? null
                : new Prisma.Decimal(payload.recommendedCompMonthlyInr),
            recommendationRemarks: payload.recommendationRemarks,
            decisionRemarks: payload.decisionRemarks,
            clientConfirmationRemarks: payload.clientConfirmationRemarks,
            recommendedByMembershipId: ctx.scope === 'tenant' ? ctx.membershipId : null,
            approvedByMembershipId:
              payload.decision === 'approved' && ctx.scope === 'tenant' ? ctx.membershipId : null,
            approvedAt: payload.decision === 'approved' ? now : null,
            notApprovedAt: payload.decision === 'not_approved' ? now : null,
            clientConfirmedAt: clientConfirmationStatus === 'confirmed' ? now : null
          }
        });

    const linkStatus =
      payload.decision === 'approved'
        ? 'offer'
        : payload.decision === 'not_approved'
          ? 'rejected'
          : 'selected';

    await tx.hireCandidateRequisition.update({
      where: { id: candidateRequisitionId },
      data: { status: linkStatus }
    });

    if (payload.decision === 'approved' && link.selection?.decision !== 'approved') {
      await tx.hireRequisition.update({
        where: { id: link.requisition.id },
        data: {
          positionsFilled: {
            increment: 1
          }
        }
      });
    }

    return selection;
  });

  await writeHireAudit(
    {
      tenantId,
      action: 'hire_selection_recorded',
      entityType: 'hire_selection',
      entityId: result.id,
      metadata: {
        candidateRequisitionId,
        decision: payload.decision,
        clientConfirmationStatus
      }
    },
    ctx
  );

  await recordHireActivity(
    {
      tenantId,
      entityType: 'hire_candidate_requisition',
      entityId: candidateRequisitionId,
      eventType: getSelectionEventType(payload.decision),
      metadata: {
        decision: payload.decision,
        clientConfirmationStatus,
        recommendedCompMonthlyInr: payload.recommendedCompMonthlyInr ?? null,
        selectionId: result.id
      }
    },
    ctx
  );

  return { selection: result };
};

export const hireSelectionUtils = {
  selectionInputSchema,
  isSelectionEligible
};
