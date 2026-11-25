import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { writeAuditEvent } from '@/shared/audit/audit-writer';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { getHandoverBlockers, getHandoverKeys, hasReportingCycle, unfinishedTaskStatuses } from './exit-handover-rules';

type Client = Prisma.TransactionClient;
const replacement = z.object({ id: z.string().min(1), employeeId: z.string().min(1) });
export const handoverInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('confirm'), projects: z.array(replacement).max(500).default([]), reportees: z.array(replacement).max(500).default([]), tasks: z.array(replacement).max(500).default([]), reviews: z.array(replacement).max(500).default([]) }),
  z.object({ action: z.literal('exception'), reason: z.string().trim().min(10).max(2000) }),
  z.object({ action: z.literal('revoke_exception') }),
]);

const assertScope = (tenantId: string, ctx: TenantScopedSession) => {
  if (ctx.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin access to this tenant is required');
  if (ctx.tenantId !== tenantId) throw new NotFoundError('Exit case');
};
const metadataObject = (value: Prisma.JsonValue): Prisma.JsonObject =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const stringArray = (value: Prisma.JsonValue | undefined) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const personSelect = { id: true, displayName: true, employeeCode: true, designation: true, department: { select: { name: true } } } as const;
const taskSelect = { id: true, title: true, status: true, taskType: true, priority: true, dueDate: true, workspaceProjectId: true, categoryId: true, assigneeEmployeeId: true, assigneeMembershipId: true, assigneeEmployee: { select: { displayName: true } }, workspaceProject: { select: { name: true } } } as const;

/** Readiness always comes from live source records; audit events preserve transfer and exception history. */
export const readExitHandover = async (db: Client, exitCaseId: string, tenantId: string) => {
  const exitCase = await db.exitCase.findFirst({ where: { id: exitCaseId, tenantId }, select: { id: true, status: true, employeeId: true, employee: { select: { displayName: true, membershipId: true } } } });
  if (!exitCase) throw new NotFoundError('Exit case', exitCaseId);
  const history = await db.auditEvent.findMany({
    where: { tenantId, entityType: 'exit_case', entityId: exitCaseId, module: 'exit-work-handover' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, action: true, summary: true, metadata: true, createdAt: true, actorMembershipId: true, actorUserId: true },
  });
  const exceptionEvent = history.find((event) => event.action === 'exit.handover.exception' || event.action === 'exit.handover.exception_revoked');
  const exceptionMetadata = exceptionEvent ? metadataObject(exceptionEvent.metadata) : {};
  const exception = exceptionEvent?.action === 'exit.handover.exception' ? {
    reason: typeof exceptionMetadata.reason === 'string' ? exceptionMetadata.reason : '',
    keys: stringArray(exceptionMetadata.keys),
    unresolved: exceptionMetadata.unresolved,
    createdAt: exceptionEvent.createdAt,
    actorMembershipId: exceptionEvent.actorMembershipId,
  } : null;
  const [projects, reportees, ownTasks, reviews] = await Promise.all([
    db.workspaceProject.findMany({ where: { tenantId, managerEmployeeId: exitCase.employeeId, archivedAt: null, status: { notIn: ['completed', 'cancelled', 'archived'] } }, select: { id: true, name: true, status: true, client: { select: { displayName: true } } }, orderBy: { name: 'asc' } }),
    db.employee.findMany({ where: { tenantId, managerEmployeeId: exitCase.employeeId, archivedAt: null, employmentStatus: 'active' }, select: personSelect, orderBy: { displayName: 'asc' } }),
    db.workTask.findMany({ where: { tenantId, archivedAt: null, status: { in: [...unfinishedTaskStatuses] }, OR: [{ assigneeEmployeeId: exitCase.employeeId }, ...(exitCase.employee.membershipId ? [{ assigneeMembershipId: exitCase.employee.membershipId }] : [])] }, select: taskSelect, orderBy: [{ dueDate: 'asc' }, { title: 'asc' }] }),
    db.workTaskReview.findMany({ where: { tenantId, status: 'open', OR: [{ reviewerEmployeeId: exitCase.employeeId }, ...(exitCase.employee.membershipId ? [{ reviewerMembershipId: exitCase.employee.membershipId }] : [])], task: { tenantId, archivedAt: null, status: { in: [...unfinishedTaskStatuses] } } }, select: { id: true, taskId: true, submittedByEmployeeId: true, task: { select: taskSelect } }, orderBy: { submittedAt: 'asc' } }),
  ]);
  // Keep transferred reportees visible when HR returns to the handover screen.
  const previousReporteeIds = history.flatMap((event) => stringArray(metadataObject(event.metadata).reporteeIds));
  const reporteeIds = [...new Set([...reportees.map((item) => item.id), ...previousReporteeIds])];
  const reporteeTasks = reporteeIds.length ? await db.workTask.findMany({ where: { tenantId, archivedAt: null, status: { in: [...unfinishedTaskStatuses] }, assigneeEmployeeId: { in: reporteeIds } }, select: taskSelect, orderBy: [{ dueDate: 'asc' }, { title: 'asc' }] }) : [];
  const keys = getHandoverKeys({ projects, reportees, ownTasks, reviews });
  const blockers = getHandoverBlockers(keys, exception?.keys);
  return { exitCase, projects, reportees, ownTasks, reporteeTasks, reviews, keys, blockers, complete: keys.length === 0, canCompleteExit: blockers.length === 0, exception, history };
};

export const getExitHandover = async (exitCaseId: string, tenantId: string, ctx: TenantScopedSession) => {
  assertScope(tenantId, ctx);
  const state = await readExitHandover(prisma, exitCaseId, tenantId);
  const actorIds = [...new Set(state.history.map((event) => event.actorUserId))];
  const actors = await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, displayName: true } });
  return { ...state, history: state.history.map((event) => ({ ...event, actorName: actors.find((actor) => actor.id === event.actorUserId)?.displayName ?? 'Tenant admin' })) };
};

export const assertExitHandoverReady = async (db: Client, exitCaseId: string, tenantId: string) => {
  const state = await readExitHandover(db, exitCaseId, tenantId);
  if (!state.canCompleteExit) throw new ConflictError(`Exit cannot be completed until work handover is resolved (${state.blockers.length} outstanding responsibilities). Open Work handover to transfer responsibilities or record an urgent admin exception.`);
  return state;
};

export const applyExitHandover = async (exitCaseId: string, tenantId: string, input: unknown, ctx: TenantScopedSession) => {
  assertScope(tenantId, ctx);
  const parsed = handoverInputSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    const state = await readExitHandover(tx, exitCaseId, tenantId);
    // Urgent-exit transfers remain available after completion for tracked follow-up.
    if (state.exitCase.status === 'cancelled' || (state.exitCase.status === 'completed' && (parsed.action !== 'confirm' || !state.exception))) throw new ConflictError('This closed exit case cannot be changed');
    const actor = { userId: ctx.userId, membershipId: ctx.membershipId, role: ctx.role };
    const audit = (action: string, summary: string, metadata: Record<string, unknown>) => writeAuditEvent(tx, { tenantId, module: 'exit-work-handover', action, entityType: 'exit_case', entityId: exitCaseId, summary, actor, metadata });
    if (parsed.action === 'exception') {
      if (!state.keys.length) throw new ConflictError('There are no unresolved responsibilities to exempt');
      await audit('exit.handover.exception', 'Urgent exit handover exception approved', { reason: parsed.reason, keys: state.keys, unresolved: { projects: state.projects, reportees: state.reportees, tasks: state.ownTasks, reviews: state.reviews } });
      return;
    }
    if (parsed.action === 'revoke_exception') {
      await audit('exit.handover.exception_revoked', 'Urgent exit handover exception revoked', {});
      return;
    }
    const groups = [parsed.projects, parsed.reportees, parsed.tasks, parsed.reviews];
    if (!groups.some((group) => group.length)) throw new ValidationError('Select at least one responsibility to transfer');
    for (const group of groups) if (new Set(group.map((row) => row.id)).size !== group.length) throw new ValidationError('A responsibility can only be transferred once per confirmation');
    const employeeIds = [...new Set(groups.flat().map((row) => row.employeeId))];
    const candidates = await tx.employee.findMany({ where: { tenantId, id: { in: employeeIds, not: state.exitCase.employeeId }, archivedAt: null, employmentStatus: 'active', membership: { tenantId, status: 'active', archivedAt: null } }, select: { id: true, displayName: true, membershipId: true } });
    if (candidates.length !== employeeIds.length) throw new ValidationError('Choose active employees with active tenant access, excluding the leaving employee');
    const candidate = (id: string) => candidates.find((item) => item.id === id)!;
    const assertCurrent = (rows: Array<{ id: string }>, id: string) => { if (!rows.some((row) => row.id === id)) throw new ConflictError('Responsibilities changed. Refresh the handover before confirming.'); };
    for (const row of parsed.projects) assertCurrent(state.projects, row.id);
    for (const row of parsed.reportees) assertCurrent(state.reportees, row.id);
    for (const row of parsed.tasks) assertCurrent(state.ownTasks, row.id);
    for (const row of parsed.reviews) assertCurrent(state.reviews, row.id);
    const employees = await tx.employee.findMany({ where: { tenantId }, select: { id: true, managerEmployeeId: true } });
    const managers = new Map(employees.map((employee) => [employee.id, employee.managerEmployeeId]));
    for (const row of parsed.reportees) managers.set(row.id, row.employeeId);
    if (parsed.reportees.some((row) => hasReportingCycle(row.id, managers))) throw new ValidationError('The selected managers would create a circular reporting relationship');

    for (const row of parsed.projects) {
      await tx.workspaceProject.update({ where: { id: row.id, tenantId, managerEmployeeId: state.exitCase.employeeId }, data: { managerEmployeeId: row.employeeId } });
      await tx.workspaceProjectMember.upsert({ where: { tenantId_projectId_employeeId: { tenantId, projectId: row.id, employeeId: row.employeeId } }, create: { tenantId, projectId: row.id, employeeId: row.employeeId, addedByMembershipId: ctx.membershipId, canManageCategories: true }, update: { removedAt: null, removedByMembershipId: null, canManageCategories: true } });
      await writeAuditEvent(tx, { tenantId, module: 'workspace-projects', action: 'project.owner.exit_transferred', entityType: 'workspace_project', entityId: row.id, summary: 'Project owner transferred through exit handover', actor, beforeData: { managerEmployeeId: state.exitCase.employeeId }, afterData: { managerEmployeeId: row.employeeId }, metadata: { exitCaseId } });
    }
    for (const row of parsed.reportees) {
      await tx.employee.update({ where: { id: row.id, tenantId, managerEmployeeId: state.exitCase.employeeId }, data: { managerEmployeeId: row.employeeId, lineManagerName: candidate(row.employeeId).displayName } });
      await writeAuditEvent(tx, { tenantId, module: 'employees', action: 'employee.manager.exit_transferred', entityType: 'employee', entityId: row.id, summary: 'Reporting manager transferred through exit handover', actor, beforeData: { managerEmployeeId: state.exitCase.employeeId }, afterData: { managerEmployeeId: row.employeeId }, metadata: { exitCaseId } });
    }
    const assertProjectMember = async (projectId: string | null, employeeId: string) => {
      if (!projectId) return;
      const project = await tx.workspaceProject.findFirst({ where: { id: projectId, tenantId, archivedAt: null }, select: { managerEmployeeId: true, members: { where: { employeeId, removedAt: null }, select: { employeeId: true } } } });
      if (!project || (project.managerEmployeeId !== employeeId && !project.members.some((member) => member.employeeId === employeeId))) throw new ValidationError('Task assignees and reviewers must be active members or owners of the task project');
    };
    for (const row of parsed.tasks) {
      const task = state.ownTasks.find((item) => item.id === row.id)!;
      await assertProjectMember(task.workspaceProjectId, row.employeeId);
      const openReviews = await tx.workTaskReview.findMany({ where: { tenantId, taskId: task.id, status: 'open' }, select: { id: true, reviewerEmployeeId: true } });
      for (const review of openReviews) {
        const nextReviewer = parsed.reviews.find((item) => item.id === review.id)?.employeeId ?? review.reviewerEmployeeId;
        if (nextReviewer === row.employeeId) throw new ValidationError('The task assignee and reviewer must be different employees');
      }
      await tx.workTask.update({ where: { id: row.id, tenantId }, data: { assigneeEmployeeId: row.employeeId, assigneeMembershipId: candidate(row.employeeId).membershipId, assignedByMembershipId: ctx.membershipId, ...(task.taskType === 'bucket' ? { taskType: 'normal', bucketStatus: null, originatedFromBucket: true } : {}) } });
      await tx.workActivityEvent.create({ data: { tenantId, taskId: task.id, categoryId: task.categoryId, workspaceProjectId: task.workspaceProjectId, actorMembershipId: ctx.membershipId, entityType: 'task', entityId: task.id, eventType: 'work_task_reassigned', metadata: { source: 'exit_handover', exitCaseId, fromEmployeeId: task.assigneeEmployeeId, toEmployeeId: row.employeeId, fromStatus: task.status, toStatus: task.status } } });
    }
    for (const row of parsed.reviews) {
      const review = state.reviews.find((item) => item.id === row.id)!;
      await assertProjectMember(review.task.workspaceProjectId, row.employeeId);
      const assigneeId = parsed.tasks.find((item) => item.id === review.taskId)?.employeeId ?? review.task.assigneeEmployeeId;
      if (row.employeeId === assigneeId || row.employeeId === review.submittedByEmployeeId) throw new ValidationError('Choose a reviewer other than the task assignee and the original submitter');
      await tx.workTaskReview.update({ where: { id: row.id, tenantId, status: 'open' }, data: { reviewerEmployeeId: row.employeeId, reviewerMembershipId: candidate(row.employeeId).membershipId! } });
      await tx.workActivityEvent.create({ data: { tenantId, taskId: review.taskId, workspaceProjectId: review.task.workspaceProjectId, categoryId: review.task.categoryId, actorMembershipId: ctx.membershipId, entityType: 'task', entityId: review.taskId, eventType: 'work_task_review_reassigned', metadata: { exitCaseId, reviewId: review.id, previousReviewerEmployeeId: state.exitCase.employeeId, reviewerEmployeeId: row.employeeId } } });
    }
    await audit('exit.handover.confirmed', 'HR confirmed immediate work handover transfers', { fromEmployeeId: state.exitCase.employeeId, projects: parsed.projects, reportees: parsed.reportees, tasks: parsed.tasks, reviews: parsed.reviews, reporteeIds: state.reportees.map((item) => item.id) });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
  return getExitHandover(exitCaseId, tenantId, ctx);
};
