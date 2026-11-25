import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { getHandoverBlockers, getHandoverKeys, hasReportingCycle } from './exit-handover-rules.ts';

type Row = Record<string, any>;
let state: Row;
let writes: Row[];
const person = (id: string) => ({ id, displayName: id, membershipId: `${id}-membership`, managerEmployeeId: null, archivedAt: null, employmentStatus: 'active' });
const matches = (row: Row, where: Row): boolean => Object.entries(where ?? {}).every(([key, value]) => {
  if (value === undefined) return true;
  if (key === 'OR') return (value as Row[]).some((clause) => matches(row, clause));
  if (key === 'task') return matches(row.task, value as Row);
  if (key === 'membership') return row.id !== 'disabled';
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const filter = value as Row;
    return (!filter.in || filter.in.includes(row[key])) && (!filter.notIn || !filter.notIn.includes(row[key])) && (filter.not === undefined || row[key] !== filter.not);
  }
  return row[key] === value;
});
const model = (key: string) => ({
  findMany: async ({ where }: Row = {}) => state[key].filter((row: Row) => matches(row, where)),
  findFirst: async ({ where }: Row) => state[key].find((row: Row) => matches(row, where)) ?? null,
  update: async ({ where, data }: Row) => {
    const row = state[key].find((item: Row) => matches(item, where));
    assert.ok(row, `Expected ${key} row to exist`);
    writes.push({ model: key, id: row.id, data }); Object.assign(row, data); return row;
  },
  upsert: async ({ create, update }: Row) => { writes.push({ model: key, create, update }); return create; },
  create: async ({ data }: Row) => { const row = { id: `event-${state[key].length}`, createdAt: new Date(), ...data }; state[key].unshift(row); writes.push({ model: key, data }); return row; },
});
const db: Row = {
  exitCase: model('cases'), auditEvent: model('audit'), workspaceProject: model('projects'), employee: model('employees'),
  workTask: model('tasks'), workTaskReview: model('reviews'), workspaceProjectMember: model('members'), workActivityEvent: model('activity'), user: model('users'),
};
db.$transaction = async (callback: (tx: Row) => unknown) => {
  const backup = structuredClone(state); const previousWrites = writes.length;
  try { return await callback(db); } catch (error) { state = backup; writes.splice(previousWrites); throw error; }
};
mock.module('@/shared/db/prisma', { namedExports: { prisma: db } });
mock.module('@/shared/audit/audit-writer', { namedExports: { writeAuditEvent: async (tx: Row, input: Row) => tx.auditEvent.create({ data: { ...input, actorUserId: input.actor.userId, actorMembershipId: input.actor.membershipId } }) } });
const { applyExitHandover, getExitHandover, readExitHandover, assertExitHandoverReady } = await import('./exit-handover.service.ts');
const ctx = { tenantId: 'tenant', role: 'tenant_admin', membershipId: 'admin-member', userId: 'admin', scope: 'tenant' } as any;
const scoped = (data: Row) => ({ tenantId: 'tenant', archivedAt: null, ...data });

beforeEach(() => {
  writes = [];
  const task = scoped({ id: 'own-task', title: 'Delivery', status: 'pending', assigneeEmployeeId: 'leaver', assigneeMembershipId: 'leaver-member', workspaceProjectId: 'project', categoryId: null });
  state = {
    cases: [scoped({ id: 'exit', status: 'in_progress', employeeId: 'leaver', employee: { displayName: 'Leaving employee', membershipId: 'leaver-member' } })],
    employees: [scoped(person('leaver')), scoped(person('replacement')), scoped(person('reviewer')), scoped({ ...person('reportee'), managerEmployeeId: 'leaver' }), scoped({ ...person('disabled') })],
    projects: [scoped({ id: 'project', name: 'Project', status: 'active', managerEmployeeId: 'leaver', client: { displayName: 'Client' }, members: [{ employeeId: 'replacement' }, { employeeId: 'reviewer' }] })],
    tasks: [task, scoped({ ...task, id: 'reportee-task', title: 'Reportee delivery', assigneeEmployeeId: 'reportee', assigneeMembershipId: 'reportee-membership' })],
    reviews: [scoped({ id: 'review', taskId: 'reportee-task', status: 'open', reviewerEmployeeId: 'leaver', reviewerMembershipId: 'leaver-member', submittedByEmployeeId: 'reportee', task: scoped({ ...task, id: 'reportee-task', status: 'awaiting_review', assigneeEmployeeId: 'reportee' }) })],
    audit: [], activity: [], members: [], users: [{ id: 'admin', displayName: 'HR Admin' }],
  };
});

describe('Exit handover rules', () => {
  it('requires projects, reportees, own tasks and reviews, excluding reportee tasks', () => {
    assert.deepEqual(getHandoverKeys({ projects: [{ id: 'p' }], reportees: [{ id: 'e' }], ownTasks: [{ id: 't' }], reviews: [{ id: 'r' }] }), ['project:p', 'reportee:e', 'task:t', 'review:r']);
  });
  it('does not let an old exception waive a newly assigned responsibility', () => {
    assert.deepEqual(getHandoverBlockers(['task:old', 'task:new'], ['task:old']), ['task:new']);
  });
  it('detects self-reporting, descendant and bulk-change cycles', () => {
    assert.equal(hasReportingCycle('a', new Map([['a', 'a']])), true);
    assert.equal(hasReportingCycle('a', new Map([['a', 'b'], ['b', 'c'], ['c', 'a']])), true);
    assert.equal(hasReportingCycle('a', new Map([['a', 'b'], ['b', null]])), false);
  });
});

describe('Exit handover service', () => {
  it('rejects employees and admins from another tenant before querying data', async () => {
    await assert.rejects(getExitHandover('exit', 'tenant', { ...ctx, role: 'employee' }), /Tenant admin/);
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'exception', reason: 'Urgent immediate exit' }, { ...ctx, tenantId: 'other' }), /Exit case/);
    assert.equal(writes.length, 0);
  });
  it('returns both task lists and live completion blockers', async () => {
    const result = await getExitHandover('exit', 'tenant', ctx);
    assert.deepEqual(result.ownTasks.map((task) => task.id), ['own-task']);
    assert.deepEqual(result.reporteeTasks.map((task) => task.id), ['reportee-task']);
    assert.equal(result.blockers.length, 4);
    assert.equal(result.canCompleteExit, false);
  });
  it('atomically transfers all four responsibilities, keeping reportee task assignments and history', async () => {
    const result = await applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }], reportees: [{ id: 'reportee', employeeId: 'replacement' }], tasks: [{ id: 'own-task', employeeId: 'replacement' }], reviews: [{ id: 'review', employeeId: 'reviewer' }] }, ctx);
    assert.equal(result.complete, true);
    assert.equal(state.tasks[0].assigneeMembershipId, 'replacement-membership');
    assert.equal(state.tasks[1].assigneeEmployeeId, 'reportee');
    assert.equal(state.reviews[0].status, 'open');
    assert.equal(state.reviews[0].submittedByEmployeeId, 'reportee');
    assert.equal(result.reporteeTasks[0].id, 'reportee-task');
    assert.equal(state.employees.find((e: Row) => e.id === 'reportee').lineManagerName, 'replacement');
    assert.equal(state.activity.length, 2);
    assert.equal(result.history[0].actorName, 'HR Admin');
  });
  it('supports partial confirmation without allowing premature exit completion', async () => {
    const result = await applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }] }, ctx);
    assert.equal(result.blockers.length, 3);
    assert.equal(result.canCompleteExit, false);
  });
  it('blocks the completion gate until transfers finish or an admin exception covers all remaining items', async () => {
    await assert.rejects(assertExitHandoverReady(db as any, 'exit', 'tenant'), /work handover is resolved/);
    await applyExitHandover('exit', 'tenant', { action: 'exception', reason: 'Urgent exit approved for follow-up' }, ctx);
    await assert.doesNotReject(assertExitHandoverReady(db as any, 'exit', 'tenant'));
    state.tasks.push({ ...state.tasks[0], id: 'new-task' });
    await assert.rejects(assertExitHandoverReady(db as any, 'exit', 'tenant'), /1 outstanding responsibilities/);
  });
  it('converts transferred bucket tasks to normal tasks while preserving their origin', async () => {
    state.tasks[0].taskType = 'bucket';
    await applyExitHandover('exit', 'tenant', { action: 'confirm', tasks: [{ id: 'own-task', employeeId: 'replacement' }] }, ctx);
    assert.equal(state.tasks[0].taskType, 'normal');
    assert.equal(state.tasks[0].originatedFromBucket, true);
    assert.equal(state.tasks[0].bucketStatus, null);
  });
  it('rejects transferring a reportee task through the own-task action', async () => {
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', tasks: [{ id: 'reportee-task', employeeId: 'replacement' }] }, ctx), /Responsibilities changed/);
    assert.equal(writes.length, 0);
  });
  it('rejects invalid recipients, the leaving employee and duplicate rows', async () => {
    for (const employeeId of ['leaver', 'disabled', 'missing']) await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId }] }, ctx), /Choose active/);
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }, { id: 'project', employeeId: 'reviewer' }] }, ctx), /once per confirmation/);
  });
  it('rejects a reporting cycle', async () => {
    state.employees.find((e: Row) => e.id === 'replacement').managerEmployeeId = 'reportee';
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', reportees: [{ id: 'reportee', employeeId: 'replacement' }] }, ctx), /circular reporting/);
    assert.equal(writes.length, 0);
  });
  it('rolls back preceding owner transfers if a task recipient is outside the project', async () => {
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }], tasks: [{ id: 'own-task', employeeId: 'reportee' }] }, ctx), /active members/);
    assert.equal(state.projects[0].managerEmployeeId, 'leaver');
    assert.equal(writes.length, 0);
  });
  it('prevents assigning a review to its assignee or submitter', async () => {
    state.projects[0].members.push({ employeeId: 'reportee' });
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', reviews: [{ id: 'review', employeeId: 'reportee' }] }, ctx), /other than the task assignee/);
  });
  it('records scoped urgent exceptions, keeps follow-up visible and blocks newly assigned work', async () => {
    const result = await applyExitHandover('exit', 'tenant', { action: 'exception', reason: 'Immediate separation required by HR' }, ctx);
    assert.equal(result.complete, false);
    assert.equal(result.canCompleteExit, true);
    assert.equal(result.ownTasks.length, 1);
    assert.equal(result.exception?.reason, 'Immediate separation required by HR');
    state.tasks.push({ ...state.tasks[0], id: 'new-task' });
    const next = await readExitHandover(db as any, 'exit', 'tenant');
    assert.deepEqual(next.blockers, ['task:new-task']);
  });
  it('requires a reason and allows revoking an exception', async () => {
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'exception', reason: '' }, ctx));
    await applyExitHandover('exit', 'tenant', { action: 'exception', reason: 'Immediate separation required by HR' }, ctx);
    const result = await applyExitHandover('exit', 'tenant', { action: 'revoke_exception' }, ctx);
    assert.equal(result.exception, null);
    assert.equal(result.canCompleteExit, false);
  });
  it('rejects cancelled cases and permits follow-up after an urgent completed exit', async () => {
    state.cases[0].status = 'cancelled';
    await assert.rejects(applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }] }, ctx), /closed exit/);
    state.cases[0].status = 'in_progress';
    await applyExitHandover('exit', 'tenant', { action: 'exception', reason: 'Urgent exit approved for follow-up' }, ctx);
    state.cases[0].status = 'completed';
    await applyExitHandover('exit', 'tenant', { action: 'confirm', projects: [{ id: 'project', employeeId: 'replacement' }] }, ctx);
    assert.equal(state.projects[0].managerEmployeeId, 'replacement');
  });
});
