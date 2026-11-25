import { EmploymentStatus, ExitCaseStatus, MembershipRole, MembershipStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { canCompleteExitCase, getExitCompletionBlockers, getExitDateOrderErrors, getExitRetentionCancellationBlockers } from '@/modules/exit-cases/exit-case-rules';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { getExitDocumentPolicy } from '@/modules/exit-documents/exit-document-policy.service';
import { getExitDocumentTypes } from '@/modules/exit-documents/exit-documents.service';
import { normalizeExitReason } from '@/modules/exit-cases/exit-reasons';
import { assertExitHandoverReady } from '@/modules/exit-handover/exit-handover.service';

type ExitCaseContext = TenantScopedSession;

const dateInput = z.string().date().or(z.string().datetime());
const nullableDateInput = dateInput.nullable().optional();
const reasonInput = z.string().trim().min(2).max(160).transform((value, context) => {
  const normalized = normalizeExitReason(value);
  if (normalized) return normalized;
  context.addIssue({ code: z.ZodIssueCode.custom, message: 'Exit reason must be resignation, termination, or absconding' });
  return z.NEVER;
});
const remarksInput = z.string().trim().max(2_000).nullable().optional();
const retentionOutcomeInput = z.enum(['pending', 'retained', 'declined', 'not_applicable']).nullable().optional();
const shortTextInput = z.string().trim().max(2_000).nullable().optional();
const noticeTreatmentInput = z.enum(['normal', 'early_release', 'waived', 'extended']).optional();

export const createExitCaseSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  exitReason: reasonInput,
  resignationDate: nullableDateInput,
  noticePeriodDays: z.number().int().min(0).max(730).nullable().optional(),
  noticeTreatment: noticeTreatmentInput,
  earlyReleaseReason: shortTextInput,
  proposedLastWorkingDay: nullableDateInput,
  remarks: remarksInput,
  caseOwnerMembershipId: z.string().min(1).nullable().optional()
});

export const updateExitCaseSchema = z.object({
  tenantId: z.string().min(1),
  exitReason: reasonInput.optional(),
  resignationDate: nullableDateInput,
  noticePeriodDays: z.number().int().min(0).max(730).nullable().optional(),
  noticeTreatment: noticeTreatmentInput,
  earlyReleaseReason: shortTextInput,
  proposedLastWorkingDay: nullableDateInput,
  remarks: remarksInput,
  status: z.enum(['initiated', 'in_progress']).optional(),
  retentionOutcome: retentionOutcomeInput,
  retentionNotes: shortTextInput,
  retentionAcknowledgedAt: nullableDateInput,
  resignationAcceptanceSentAt: nullableDateInput,
  clientNotifiedAt: nullableDateInput,
  clientInvolved: z.boolean().optional(),
  clientContactName: z.string().trim().max(160).nullable().optional(),
  clientContactEmail: z.string().trim().email().nullable().optional(),
  assetHandoverAt: nullableDateInput,
  exitInterviewAt: nullableDateInput,
  exitInterviewCompletedAt: nullableDateInput,
  exitInterviewNotes: shortTextInput,
  exitProcessLocation: z.string().trim().max(240).nullable().optional()
});

export const exitCaseFiltersSchema = z.object({
  search: z.string().trim().max(160).optional(),
  departmentId: z.string().min(1).optional(),
  officeId: z.string().min(1).optional(),
  caseOwnerMembershipId: z.string().min(1).optional(),
  exitReason: reasonInput.optional(),
  status: z.nativeEnum(ExitCaseStatus).optional(),
  lwdFrom: dateInput.optional(),
  lwdTo: dateInput.optional()
});

const toDate = (value: string | null | undefined) => (value ? new Date(value) : null);
const assertExitDateOrder = (input: Parameters<typeof getExitDateOrderErrors>[0]) => {
  const errors = getExitDateOrderErrors(input);
  const messages: Record<string, string> = {
    proposed_lwd_before_resignation: 'Proposed last working day cannot be earlier than the resignation date',
    confirmed_lwd_before_resignation: 'Confirmed last working day cannot be earlier than the resignation date',
    interview_completed_before_appointment: 'Exit interview completion cannot be earlier than its appointment'
  };
  if (errors.length) throw new ValidationError(errors.map((error) => messages[error]).join('. '));
};
const employeeStatusForExitReason = (reason: string): EmploymentStatus => {
  const normalized = reason.trim().toLowerCase();
  if (
    normalized.includes('abscond') ||
    normalized.includes('no show') ||
    normalized.includes('abandon') ||
    normalized.includes('without notice')
  ) {
    return EmploymentStatus.absconding;
  }
  if (
    normalized.includes('terminat') ||
    normalized.includes('fire') ||
    normalized.includes('dismiss') ||
    normalized.includes('layoff') ||
    normalized.includes('laid off') ||
    normalized.includes('discharge')
  ) {
    return EmploymentStatus.terminated;
  }
  return EmploymentStatus.resigned;
};

const ensureAdmin = (ctx: ExitCaseContext) => {
  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required for exit case management');
  }
};

const ensureTenantScope = (tenantId: string, ctx: ExitCaseContext) => {
  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Exit case');
  }
};

const exitCaseInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      email: true,
      employeeCode: true,
      departmentId: true,
      officeId: true,
      department: { select: { id: true, name: true } },
      officeRecord: { select: { id: true, name: true } }
    }
  },
  caseOwner: {
    select: {
      id: true,
      role: true,
      status: true,
      user: { select: { displayName: true, email: true } }
    }
  },
  notes: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      author: { select: { id: true, user: { select: { displayName: true, email: true } } } }
    }
  }
} satisfies Prisma.ExitCaseInclude;

type ExitCaseRecord = Prisma.ExitCaseGetPayload<{ include: typeof exitCaseInclude }>;

const formatExitCase = (record: ExitCaseRecord) => ({
  id: record.id,
  tenantId: record.tenantId,
  employeeId: record.employeeId,
  employee: record.employee,
  exitReason: record.exitReason,
  resignationDate: record.resignationDate,
  noticePeriodDays: record.noticePeriodDays,
  proposedLastWorkingDay: record.proposedLastWorkingDay,
  confirmedLastWorkingDay: record.confirmedLastWorkingDay,
  caseOwnerMembershipId: record.caseOwnerMembershipId,
  caseOwner: record.caseOwner
    ? { id: record.caseOwner.id, displayName: record.caseOwner.user.displayName, email: record.caseOwner.user.email }
    : null,
  status: record.status,
  retentionOutcome: record.retentionOutcome,
  retentionNotes: record.retentionNotes,
  retentionAcknowledgedAt: record.retentionAcknowledgedAt,
  resignationAcceptanceSentAt: record.resignationAcceptanceSentAt,
  clientNotifiedAt: record.clientNotifiedAt,
  clientInvolved: record.clientInvolved,
  clientContactName: record.clientContactName,
  clientContactEmail: record.clientContactEmail,
  assetHandoverAt: record.assetHandoverAt,
  exitInterviewAt: record.exitInterviewAt,
  exitInterviewCompletedAt: record.exitInterviewCompletedAt,
  exitInterviewNotes: record.exitInterviewNotes,
  exitProcessLocation: record.exitProcessLocation,
  remarks: record.remarks,
  notes: record.notes.map((note) => ({
    id: note.id,
    body: note.body,
    authorMembershipId: note.authorMembershipId,
    author: note.author ? { id: note.author.id, displayName: note.author.user.displayName, email: note.author.user.email } : null,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt
  })),
  createdAt: record.createdAt,
  updatedAt: record.updatedAt
});

const findExitCaseOrThrow = async (exitCaseId: string, tenantId: string) => {
  const record = await prisma.exitCase.findFirst({
    where: { id: exitCaseId, tenantId },
    include: exitCaseInclude
  });
  if (!record) throw new NotFoundError('Exit case', exitCaseId);
  return record;
};

export const getExitRetentionCancellationState = async (exitCaseId: string, tenantId: string, employeeId: string) => {
  const [clearance, settlement, issuedDocumentCount, employee, handoverTransfers] = await Promise.all([
    prisma.exitClearance.findFirst({ where: { exitCaseId, tenantId }, select: { status: true } }),
    prisma.exitSettlement.findFirst({ where: { exitCaseId, tenantId }, select: { status: true } }),
    prisma.exitDocument.count({ where: { exitCaseId, tenantId, status: 'issued' } }),
    prisma.employee.findFirst({ where: { id: employeeId, tenantId }, select: { membership: { select: { status: true } } } }),
    prisma.auditEvent.count({ where: { tenantId, entityType: 'exit_case', entityId: exitCaseId, action: 'exit.handover.confirmed' } })
  ]);
  const blockers = getExitRetentionCancellationBlockers({
    clearanceComplete: clearance?.status === 'completed',
    settlementApprovedOrPaid: settlement?.status === 'approved' || settlement?.status === 'paid',
    issuedDocumentCount,
    hrmsAccessDisabled: employee?.membership?.status === MembershipStatus.disabled
  });
  if (handoverTransfers > 0) blockers.push('work_handover_transferred');
  return { canCancel: blockers.length === 0, blockers };
};

const assertEligibleOwner = async (membershipId: string, tenantId: string) => {
  const owner = await prisma.membership.findFirst({
    where: { id: membershipId, tenantId, role: MembershipRole.tenant_admin, status: MembershipStatus.active, archivedAt: null },
    select: { id: true }
  });
  if (!owner) throw new ValidationError('Exit case owner must be an active tenant admin');
};

const writeExitAudit = (client: Prisma.TransactionClient, input: {
  tenantId: string; action: string; entityId: string; summary: string; ctx: ExitCaseContext;
  beforeData?: unknown; afterData?: unknown; metadata?: Record<string, unknown>;
}) => writeAuditEvent(client, {
  tenantId: input.tenantId,
  module: 'exit-cases',
  action: input.action,
  entityType: 'exit_case',
  entityId: input.entityId,
  summary: input.summary,
  actor: { userId: input.ctx.userId, membershipId: input.ctx.membershipId, role: input.ctx.role },
  beforeData: input.beforeData,
  afterData: input.afterData,
  metadata: input.metadata
});

export const listExitCases = async (tenantId: string, filters: z.input<typeof exitCaseFiltersSchema>, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const parsed = exitCaseFiltersSchema.parse(filters);
  const search = parsed.search?.trim();
  const records = await prisma.exitCase.findMany({
    where: {
      tenantId,
      status: parsed.status,
      caseOwnerMembershipId: parsed.caseOwnerMembershipId,
      exitReason: parsed.exitReason ? { equals: parsed.exitReason, mode: 'insensitive' } : undefined,
      employee: {
        departmentId: parsed.departmentId,
        officeId: parsed.officeId,
        ...(search ? { OR: [{ displayName: { contains: search, mode: 'insensitive' } }, { employeeCode: { contains: search, mode: 'insensitive' } }] } : {})
      },
      confirmedLastWorkingDay: parsed.lwdFrom || parsed.lwdTo ? { gte: parsed.lwdFrom ? toDate(parsed.lwdFrom) ?? undefined : undefined, lte: parsed.lwdTo ? toDate(parsed.lwdTo) ?? undefined : undefined } : undefined
    },
    include: exitCaseInclude,
    orderBy: [{ confirmedLastWorkingDay: 'asc' }, { createdAt: 'desc' }]
  });
  return records.map(formatExitCase);
};

export const getExitCaseById = async (exitCaseId: string, tenantId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const record = await findExitCaseOrThrow(exitCaseId, tenantId);
  return {
    ...formatExitCase(record),
    retentionCancellation: await getExitRetentionCancellationState(exitCaseId, tenantId, record.employeeId)
  };
};

const supportsRetention = (exitReason: string) => normalizeExitReason(exitReason) === 'resignation';

export const listExitCaseAuditEvents = async (exitCaseId: string, tenantId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  await findExitCaseOrThrow(exitCaseId, tenantId);
  const events = await prisma.auditEvent.findMany({
    where: { tenantId, entityType: 'exit_case', entityId: exitCaseId },
    orderBy: { createdAt: 'desc' },
    take: 200
  });
  return events.map((event) => ({
    id: event.id,
    module: event.module,
    action: event.action,
    summary: event.summary,
    actorRole: event.actorRole,
    createdAt: event.createdAt,
    beforeData: event.beforeData,
    afterData: event.afterData,
    metadata: event.metadata
  }));
};

export const initiateExitCase = async (input: z.input<typeof createExitCaseSchema>, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsed = createExitCaseSchema.parse(input);
  const employee = await prisma.employee.findFirst({ where: { id: parsed.employeeId, tenantId: parsed.tenantId, archivedAt: null }, select: { id: true } });
  if (!employee) throw new NotFoundError('Employee', parsed.employeeId);
  const initialOwnerMembershipId = parsed.caseOwnerMembershipId ?? ctx.membershipId;
  await assertEligibleOwner(initialOwnerMembershipId, parsed.tenantId);
  const existing = await prisma.exitCase.findFirst({ where: { tenantId: parsed.tenantId, employeeId: parsed.employeeId, status: { notIn: [ExitCaseStatus.completed, ExitCaseStatus.cancelled] } }, select: { id: true } });
  if (existing) throw new ConflictError('An open exit case already exists for this employee');
  assertExitDateOrder({ resignationDate: toDate(parsed.resignationDate), proposedLastWorkingDay: toDate(parsed.proposedLastWorkingDay), confirmedLastWorkingDay: null, exitInterviewAt: null, exitInterviewCompletedAt: null });

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.exitCase.create({
      data: {
        tenantId: parsed.tenantId, employeeId: parsed.employeeId, exitReason: parsed.exitReason,
        resignationDate: toDate(parsed.resignationDate), noticePeriodDays: parsed.noticePeriodDays ?? null,
        proposedLastWorkingDay: toDate(parsed.proposedLastWorkingDay), noticeTreatment: parsed.noticeTreatment ?? 'normal', earlyReleaseReason: parsed.earlyReleaseReason?.trim() || null, retentionOutcome: supportsRetention(parsed.exitReason) ? 'pending' : 'not_applicable', remarks: parsed.remarks?.trim() || null,
        caseOwnerMembershipId: initialOwnerMembershipId
      },
      include: exitCaseInclude
    });
    if (created.resignationDate) {
      await tx.employeeExitDetails.upsert({ where: { employeeId: created.employeeId }, update: { resignationDate: created.resignationDate }, create: { tenantId: parsed.tenantId, employeeId: created.employeeId, resignationDate: created.resignationDate } });
    }
    await writeExitAudit(tx, { tenantId: parsed.tenantId, action: 'exit.case.created', entityId: created.id, summary: 'Exit case created', ctx, afterData: { employeeId: created.employeeId, exitReason: created.exitReason, status: created.status, caseOwnerMembershipId: initialOwnerMembershipId } });
    return created;
  });
  return formatExitCase(record);
};

export const updateExitCase = async (exitCaseId: string, input: z.input<typeof updateExitCaseSchema>, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsed = updateExitCaseSchema.parse(input);
  const existing = await findExitCaseOrThrow(exitCaseId, parsed.tenantId);
  if (existing.status === ExitCaseStatus.completed || existing.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const nextExitReason = parsed.exitReason ?? normalizeExitReason(existing.exitReason) ?? existing.exitReason;
  const nextResignationDate = parsed.resignationDate === undefined ? existing.resignationDate : toDate(parsed.resignationDate);
  const nextProposedLastWorkingDay = parsed.proposedLastWorkingDay === undefined ? existing.proposedLastWorkingDay : toDate(parsed.proposedLastWorkingDay);
  const nextExitInterviewAt = parsed.exitInterviewAt === undefined ? existing.exitInterviewAt : toDate(parsed.exitInterviewAt);
  const nextExitInterviewCompletedAt = parsed.exitInterviewCompletedAt === undefined ? existing.exitInterviewCompletedAt : toDate(parsed.exitInterviewCompletedAt);
  assertExitDateOrder({ resignationDate: nextResignationDate, proposedLastWorkingDay: nextProposedLastWorkingDay, confirmedLastWorkingDay: existing.confirmedLastWorkingDay, exitInterviewAt: nextExitInterviewAt, exitInterviewCompletedAt: nextExitInterviewCompletedAt });
  const retentionAllowed = supportsRetention(nextExitReason);
  const nextRetentionOutcome = retentionAllowed ? parsed.retentionOutcome : 'not_applicable';
  const nextStatus = nextRetentionOutcome === 'retained' ? ExitCaseStatus.cancelled : parsed.status;
  if (nextRetentionOutcome === 'retained') {
    const cancellationState = await getExitRetentionCancellationState(existing.id, parsed.tenantId, existing.employeeId);
    if (!cancellationState.canCancel) {
      throw new ConflictError('This exit cannot be cancelled because final exit actions have already occurred. Use the approved retention-reversal process to restore access and reconcile clearance, settlement, and documents.');
    }
  }
  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.exitCase.update({
      where: { id: existing.id },
      data: {
        exitReason: parsed.exitReason, resignationDate: parsed.resignationDate === undefined ? undefined : toDate(parsed.resignationDate),
        noticePeriodDays: parsed.noticePeriodDays, noticeTreatment: parsed.noticeTreatment, earlyReleaseReason: parsed.earlyReleaseReason === undefined ? undefined : parsed.earlyReleaseReason?.trim() || null, proposedLastWorkingDay: parsed.proposedLastWorkingDay === undefined ? undefined : toDate(parsed.proposedLastWorkingDay),
        remarks: parsed.remarks === undefined ? undefined : parsed.remarks?.trim() || null, status: nextStatus,
        retentionOutcome: nextRetentionOutcome,
        retentionNotes: retentionAllowed ? (parsed.retentionNotes === undefined ? undefined : parsed.retentionNotes?.trim() || null) : null,
        retentionAcknowledgedAt: retentionAllowed ? (parsed.retentionAcknowledgedAt === undefined ? undefined : toDate(parsed.retentionAcknowledgedAt)) : null,
        resignationAcceptanceSentAt: parsed.resignationAcceptanceSentAt === undefined ? undefined : toDate(parsed.resignationAcceptanceSentAt),
        clientNotifiedAt: parsed.clientNotifiedAt === undefined ? undefined : toDate(parsed.clientNotifiedAt),
        clientInvolved: parsed.clientInvolved,
        clientContactName: parsed.clientInvolved === false ? null : parsed.clientContactName === undefined ? undefined : parsed.clientContactName?.trim() || null,
        clientContactEmail: parsed.clientInvolved === false ? null : parsed.clientContactEmail === undefined ? undefined : parsed.clientContactEmail?.trim().toLowerCase() || null,
        assetHandoverAt: parsed.assetHandoverAt === undefined ? undefined : toDate(parsed.assetHandoverAt),
        exitInterviewAt: parsed.exitInterviewAt === undefined ? undefined : toDate(parsed.exitInterviewAt),
        exitInterviewCompletedAt: parsed.exitInterviewCompletedAt === undefined ? undefined : toDate(parsed.exitInterviewCompletedAt),
        exitInterviewNotes: parsed.exitInterviewNotes === undefined ? undefined : parsed.exitInterviewNotes?.trim() || null,
        exitProcessLocation: parsed.exitProcessLocation === undefined ? undefined : parsed.exitProcessLocation?.trim() || null
      },
      include: exitCaseInclude
    });
    if (parsed.resignationDate !== undefined) {
      await tx.employeeExitDetails.upsert({ where: { employeeId: existing.employeeId }, update: { resignationDate: record.resignationDate }, create: { tenantId: parsed.tenantId, employeeId: existing.employeeId, resignationDate: record.resignationDate } });
    }
    const beforeData = { exitReason: existing.exitReason, resignationDate: existing.resignationDate, proposedLastWorkingDay: existing.proposedLastWorkingDay, retentionOutcome: existing.retentionOutcome, retentionNotes: existing.retentionNotes, retentionAcknowledgedAt: existing.retentionAcknowledgedAt, status: existing.status };
    const afterData = { exitReason: record.exitReason, resignationDate: record.resignationDate, proposedLastWorkingDay: record.proposedLastWorkingDay, retentionOutcome: record.retentionOutcome, retentionNotes: record.retentionNotes, retentionAcknowledgedAt: record.retentionAcknowledgedAt, assetHandoverAt: record.assetHandoverAt, exitInterviewAt: record.exitInterviewAt, status: record.status };
    await writeExitAudit(tx, { tenantId: parsed.tenantId, action: record.status === ExitCaseStatus.cancelled ? 'exit.case.retained_cancelled' : 'exit.case.updated', entityId: existing.id, summary: record.status === ExitCaseStatus.cancelled ? 'Exit case cancelled after retention' : 'Exit case updated', ctx, beforeData, afterData });
    if (existing.retentionOutcome !== record.retentionOutcome || existing.retentionNotes !== record.retentionNotes || existing.retentionAcknowledgedAt?.getTime() !== record.retentionAcknowledgedAt?.getTime()) {
      await writeExitAudit(tx, { tenantId: parsed.tenantId, action: 'exit.case.retention_recorded', entityId: existing.id, summary: 'Exit case retention decision recorded', ctx, beforeData: { retentionOutcome: existing.retentionOutcome, retentionNotes: existing.retentionNotes, retentionAcknowledgedAt: existing.retentionAcknowledgedAt }, afterData: { retentionOutcome: record.retentionOutcome, retentionNotes: record.retentionNotes, retentionAcknowledgedAt: record.retentionAcknowledgedAt, status: record.status } });
    }
    return record;
  });
  return formatExitCase(updated);
};

export const assignExitCaseOwner = async (exitCaseId: string, tenantId: string, ownerMembershipId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  await assertEligibleOwner(ownerMembershipId, tenantId);
  const existing = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (existing.status === ExitCaseStatus.completed || existing.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.exitCase.update({ where: { id: existing.id }, data: { caseOwnerMembershipId: ownerMembershipId }, include: exitCaseInclude });
    await writeExitAudit(tx, { tenantId, action: 'exit.case.owner_assigned', entityId: existing.id, summary: 'Exit case owner assigned', ctx, beforeData: { caseOwnerMembershipId: existing.caseOwnerMembershipId }, afterData: { caseOwnerMembershipId: ownerMembershipId } });
    return record;
  });
  return formatExitCase(updated);
};

export const confirmExitCaseLwd = async (exitCaseId: string, tenantId: string, confirmedLastWorkingDay: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const date = dateInput.parse(confirmedLastWorkingDay);
  const existing = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (existing.status === ExitCaseStatus.completed || existing.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const nextLwd = toDate(date)!;
  assertExitDateOrder({ resignationDate: existing.resignationDate, proposedLastWorkingDay: existing.proposedLastWorkingDay, confirmedLastWorkingDay: nextLwd, exitInterviewAt: existing.exitInterviewAt, exitInterviewCompletedAt: existing.exitInterviewCompletedAt });
  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.exitCase.update({ where: { id: existing.id }, data: { confirmedLastWorkingDay: nextLwd, status: ExitCaseStatus.in_progress }, include: exitCaseInclude });
    await tx.employeeExitDetails.upsert({
      where: { employeeId: existing.employeeId },
      update: { lastWorkingDay: nextLwd, resignationDate: existing.resignationDate },
      create: { tenantId, employeeId: existing.employeeId, lastWorkingDay: nextLwd, resignationDate: existing.resignationDate }
    });
    await writeExitAudit(tx, { tenantId, action: 'exit.case.lwd_confirmed', entityId: existing.id, summary: 'Exit case last working day confirmed', ctx, beforeData: { confirmedLastWorkingDay: existing.confirmedLastWorkingDay }, afterData: { confirmedLastWorkingDay: nextLwd }, metadata: { employeeExitDetailsSynchronized: true } });
    return record;
  });
  return formatExitCase(updated);
};

export const addExitCaseNote = async (exitCaseId: string, tenantId: string, body: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const noteBody = z.string().trim().min(1).max(4_000).parse(body);
  const existing = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (existing.status === ExitCaseStatus.completed || existing.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be changed');
  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.exitCaseNote.create({ data: { tenantId, exitCaseId: existing.id, body: noteBody, authorMembershipId: ctx.membershipId } });
    await writeExitAudit(tx, { tenantId, action: 'exit.case.note_added', entityId: existing.id, summary: 'Exit case note added', ctx, metadata: { noteId: created.id } });
    return created;
  });
  return note;
};

export const sendExitResignationAcceptance = async (exitCaseId: string, tenantId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const exitCase = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (exitCase.status === ExitCaseStatus.completed || exitCase.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot send communications');
  const lwd = (exitCase.confirmedLastWorkingDay ?? exitCase.proposedLastWorkingDay)?.toISOString().slice(0, 10) ?? 'to be confirmed';
  const body = `Dear ${exitCase.employee.displayName},\n\nWe acknowledge receipt of your resignation. Your expected last working day is ${lwd}. HR will coordinate the remaining exit formalities with you.\n\nRegards,\nHR`;
  const delivery = await sendConfiguredEmail({ tenantId, category: 'employee', toEmail: exitCase.employee.email, subjectFallback: 'Resignation acknowledgement', bodyFallbackHtml: body.replaceAll('\n', '<br />'), bodyPlainText: body, templateData: { employee_name: exitCase.employee.displayName, last_working_day: lwd } });
  await prisma.$transaction(async (tx) => {
    if (delivery.status === 'sent') await tx.exitCase.update({ where: { id: exitCase.id }, data: { resignationAcceptanceSentAt: new Date() } });
    await writeExitAudit(tx, { tenantId, action: 'exit.case.resignation_acceptance_delivery', entityId: exitCase.id, summary: 'Resignation acceptance email delivery attempted', ctx, metadata: { recipient: exitCase.employee.email, status: delivery.status, provider: delivery.provider, errorMessage: delivery.errorMessage ?? null } });
  });
  return delivery;
};

export const sendExitClientLwdNotification = async (exitCaseId: string, tenantId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx); ensureTenantScope(tenantId, ctx);
  const exitCase = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (!exitCase.clientInvolved || !exitCase.clientContactEmail) throw new ValidationError('Enable client involvement and provide a client contact email first');
  const lwd = (exitCase.confirmedLastWorkingDay ?? exitCase.proposedLastWorkingDay)?.toISOString().slice(0, 10) ?? 'to be confirmed';
  const body = `Dear ${exitCase.clientContactName ?? 'Client Contact'},\n\nPlease note that ${exitCase.employee.displayName} is separating from UJustGrow. The expected last working day is ${lwd}. Please arrange client-system access removal by the last working day.\n\nRegards,\nHR`;
  const delivery = await sendConfiguredEmail({ tenantId, category: 'employee', toEmail: exitCase.clientContactEmail, subjectFallback: `Exit notification: ${exitCase.employee.displayName}`, bodyFallbackHtml: body.replaceAll('\n', '<br />'), bodyPlainText: body, templateData: { employee_name: exitCase.employee.displayName, last_working_day: lwd, client_contact_name: exitCase.clientContactName ?? '' } });
  await prisma.$transaction(async (tx) => { if (delivery.status === 'sent') await tx.exitCase.update({ where: { id: exitCase.id }, data: { clientNotifiedAt: new Date() } }); await writeExitAudit(tx, { tenantId, action: 'exit.case.client_lwd_delivery', entityId: exitCase.id, summary: 'Client LWD notification delivery attempted', ctx, metadata: { recipient: exitCase.clientContactEmail, status: delivery.status, provider: delivery.provider, errorMessage: delivery.errorMessage ?? null } }); });
  return delivery;
};

export const completeExitCase = async (exitCaseId: string, tenantId: string, ctx: ExitCaseContext) => {
  ensureAdmin(ctx);
  ensureTenantScope(tenantId, ctx);
  const existing = await findExitCaseOrThrow(exitCaseId, tenantId);
  if (existing.status === ExitCaseStatus.completed || existing.status === ExitCaseStatus.cancelled) throw new ConflictError('Closed exit cases cannot be completed');
  const [clearance, settlement, documents, employeeAccess] = await Promise.all([
    prisma.exitClearance.findFirst({ where: { exitCaseId, tenantId }, select: { status: true } }),
    prisma.exitSettlement.findFirst({ where: { exitCaseId, tenantId }, select: { status: true } }),
    prisma.exitDocument.findMany({ where: { exitCaseId, tenantId }, select: { documentType: true, status: true } }),
    prisma.employee.findFirst({ where: { id: existing.employeeId, tenantId }, select: { membership: { select: { status: true } } } })
  ]);
  const documentPolicy = await getExitDocumentPolicy(tenantId, ctx);
  const requiredTypes = getExitDocumentTypes(existing.exitReason).filter((documentType) => documentPolicy[documentType] !== false);
  const documentMap = new Map(documents.map((item) => [item.documentType, item.status]));
  const blockers = [
    !existing.confirmedLastWorkingDay ? 'confirmed_last_working_day' : null,
    normalizeExitReason(existing.exitReason) === 'resignation' && !existing.exitInterviewCompletedAt ? 'exit_interview' : null,
    clearance?.status !== 'completed' ? 'clearance' : null,
    employeeAccess?.membership?.status === MembershipStatus.active ? 'hrms_access' : null,
    !settlement || !['approved', 'paid'].includes(settlement.status) ? 'settlement_approval' : null,
    ...requiredTypes.filter((documentType) => !['ready', 'issued'].includes(documentMap.get(documentType) ?? '')).map((documentType) => `document:${documentType}`)
  ].filter((item): item is string => Boolean(item));
  if (blockers.length) {
    const blockerLabels: Record<string, string> = {
      confirmed_last_working_day: 'confirm the last working day',
      exit_interview: 'complete the exit interview',
      clearance: 'complete the clearance checklist',
      hrms_access: 'deprovision HRMS and attendance access',
      settlement_approval: 'approve or record payment for the final settlement'
    };
    const missingDocuments = blockers
      .filter((blocker) => blocker.startsWith('document:'))
      .map((blocker) => blocker.slice('document:'.length).replaceAll('_', ' '));
    const outstandingSteps = blockers
      .filter((blocker) => !blocker.startsWith('document:'))
      .map((blocker) => blockerLabels[blocker] ?? blocker.replaceAll('_', ' '));
    const messageParts = [
      outstandingSteps.length ? outstandingSteps.join(', ') : null,
      missingDocuments.length ? `upload or issue these documents: ${missingDocuments.join(', ')}` : null
    ].filter((part): part is string => Boolean(part));
    throw new ConflictError(`Exit cannot be completed yet. Please ${messageParts.join('; and ')}.`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const handover = await assertExitHandoverReady(tx, exitCaseId, tenantId);
    const record = await tx.exitCase.update({ where: { id: existing.id, status: existing.status }, data: { status: ExitCaseStatus.completed }, include: exitCaseInclude });
    const employmentStatus = employeeStatusForExitReason(record.exitReason);
    await tx.employee.update({ where: { id: record.employeeId }, data: { employmentStatus, employeeStatus: employmentStatus as any } });
    await tx.employeeExitDetails.upsert({
      where: { employeeId: record.employeeId },
      update: { resignationDate: record.resignationDate, lastWorkingDay: record.confirmedLastWorkingDay },
      create: { tenantId, employeeId: record.employeeId, resignationDate: record.resignationDate, lastWorkingDay: record.confirmedLastWorkingDay }
    });
    await writeExitAudit(tx, { tenantId, action: 'exit.case.completed', entityId: existing.id, summary: 'Exit case completed', ctx, afterData: { status: record.status, employeeStatus: employmentStatus }, metadata: { employeeExitDetailsSynchronized: true, handoverExceptionUsed: handover.keys.length > 0, outstandingHandoverKeys: handover.keys } });
    return record;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
  return formatExitCase(updated);
};

export const exitCaseUtils = {
  canCompleteExitCase,
  getExitCompletionBlockers,
  getExitRetentionCancellationBlockers
};
