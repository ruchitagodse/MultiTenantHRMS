import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError } from '@/shared/errors';
import type { WorkspaceActivityEvent, WorkspaceClientDetailResponse, WorkspaceClientSummary, WorkspaceDashboardResponse, WorkspaceProjectActivity, WorkspaceProjectActivityDetailResponse, WorkspaceProjectDetailResponse, WorkspaceProjectMember, WorkspaceProjectSummary } from './workspace.contracts';
import { getWorkspaceClient, getWorkspaceProject, listWorkspaceClients, listWorkspaceProjects } from './workspaces.service';

const person = (membership: { id: string; employee?: { id: string; displayName: string; email: string } | null }) => ({ membershipId: membership.id, employeeId: membership.employee?.id ?? null, displayName: membership.employee?.displayName ?? 'Tenant administrator', email: membership.employee?.email ?? '' });
const clientSummary = (client: Awaited<ReturnType<typeof listWorkspaceClients>>[number]): WorkspaceClientSummary => {
  const primary = client.contacts.find((contact) => contact.isPrimary) ?? client.contacts[0] ?? null;
  return { id: client.id, clientCode: client.clientCode, displayName: client.displayName, legalName: client.legalName, industry: client.industry, website: client.website, primaryContact: primary ? { id: primary.id, name: primary.name, email: primary.email, phone: primary.phone } : null, status: client.status, projectCount: client.projects.length, activeProjectCount: client.projects.filter((project) => project.status === 'active').length, createdAt: client.createdAt.toISOString(), updatedAt: client.updatedAt.toISOString() };
};
const projectSummary = (project: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]): WorkspaceProjectSummary => ({ id: project.id, projectCode: project.projectCode, name: project.name, description: project.description, projectType: project.projectType, deliveryModel: project.deliveryModel, status: project.status, priority: project.priority, startDate: project.startDate?.toISOString() ?? null, targetDate: project.targetDate?.toISOString() ?? null, client: { id: project.client.id, clientCode: project.client.clientCode, displayName: project.client.displayName }, memberCount: project.members.length, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() });
const member = (item: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]['members'][number]): WorkspaceProjectMember => ({ id: item.id, employee: { id: item.employee.id, displayName: item.employee.displayName, email: item.employee.email, jobTitle: item.employee.designation }, note: item.note, addedBy: person(item.addedByMembership), createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() });

const loadWorkItems = async (tenantId: string, activityIds: string[], projectIds: string[]) => prisma.workTask.findMany({
  where: {
    tenantId,
    archivedAt: null,
    OR: [
      { workspaceActivityId: { in: activityIds } },
      { workspaceProjectId: { in: projectIds } },
      { category: { workspaceProjectActivityId: { in: activityIds } } }
    ]
  },
  include: {
    assigneeEmployee: { select: { id: true, displayName: true, email: true } },
    category: { select: { workspaceProjectActivityId: true } },
    timeLogs: { select: { minutesSpent: true } },
    activityEvents: { select: { metadata: true }, orderBy: { createdAt: 'desc' }, take: 5 }
  },
  orderBy: { updatedAt: 'desc' }
});

type WorkItemRow = Awaited<ReturnType<typeof loadWorkItems>>[number];
const itemActivityId = (item: WorkItemRow) => item.workspaceActivityId ?? item.category.workspaceProjectActivityId;
const itemType = (item: WorkItemRow): 'task' | 'bug' | 'error' | 'issue' | 'change_request' => {
  const event = item.activityEvents.find((entry) => typeof entry.metadata === 'object' && entry.metadata && 'type' in entry.metadata);
  const type = event?.metadata && typeof event.metadata === 'object' && 'type' in event.metadata ? event.metadata.type : null;
  return type === 'bug' || type === 'error' || type === 'issue' || type === 'change_request' ? type : 'task';
};
const workItemsFor = (rows: WorkItemRow[], activityId: string) => rows.filter((item) => itemActivityId(item) === activityId);
const workItemView = (item: WorkItemRow) => ({ id: item.id, title: item.title, type: itemType(item), status: item.status, assignee: item.assigneeEmployee ? { id: item.assigneeEmployee.id, displayName: item.assigneeEmployee.displayName } : null, totalTimeSpentMinutes: item.status === 'completed' ? item.timeLogs.reduce((total, log) => total + log.minutesSpent, 0) : 0, updatedAt: item.updatedAt.toISOString() });
const activity = (item: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]['activities'][number], rows: WorkItemRow[] = []): WorkspaceProjectActivity => {
  const items = workItemsFor(rows, item.id);
  const completed = items.filter((workItem) => workItem.status === 'completed');
  const assigned = new Set(items.map((workItem) => workItem.assigneeEmployee?.id).filter((id): id is string => Boolean(id)));
  return { id: item.id, projectId: item.projectId, name: item.name, description: item.description, status: item.status, note: item.note, executionSummary: { memberCount: assigned.size, taskCount: items.length, completedTaskCount: completed.length, completedTaskTimeMinutes: completed.reduce((total, workItem) => total + workItem.timeLogs.reduce((sum, log) => sum + log.minutesSpent, 0), 0), openIssueCount: items.filter((workItem) => ['bug', 'error', 'issue'].includes(itemType(workItem)) && workItem.status !== 'completed' && workItem.status !== 'cancelled').length, latestWorkUpdateAt: items[0]?.updatedAt.toISOString() ?? null }, createdBy: person(item.createdByMembership), createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
};

const historyForProject = async (projectId: string, tenantId: string): Promise<WorkspaceActivityEvent[]> => {
  const rows = await prisma.auditEvent.findMany({ where: { tenantId, module: 'workspaces', entityType: 'workspace_project', entityId: projectId }, orderBy: { createdAt: 'desc' }, take: 20 });
  return rows.map((row) => ({ id: row.id, eventType: row.action, entityType: 'project', entityId: projectId, summary: row.summary, metadata: typeof row.metadata === 'object' && row.metadata ? row.metadata as Record<string, unknown> : {}, client: null, project: null, actor: { membershipId: row.actorMembershipId ?? '', employeeId: null, displayName: row.actorRole ?? 'User', email: '' }, occurredAt: row.createdAt.toISOString() }));
};

export const getWorkspaceProjectsView = async (ctx: TenantScopedSession) => { const rows = await listWorkspaceProjects(ctx); return { data: rows.map(projectSummary), meta: { total: rows.length } }; };
export const getWorkspaceClientsView = async (ctx: TenantScopedSession) => { const rows = await listWorkspaceClients(ctx); return { data: rows.map(clientSummary), meta: { total: rows.length } }; };
export const getWorkspaceDashboardView = async (ctx: TenantScopedSession): Promise<WorkspaceDashboardResponse> => { const projects = await listWorkspaceProjects(ctx); const clients = await listWorkspaceClients(ctx); const summaries = projects.map(projectSummary); return { data: { summary: { activeClients: clients.filter((client) => client.status === 'active').length, activeProjects: projects.filter((project) => project.status === 'active').length, plannedProjects: projects.filter((project) => project.status === 'planned').length, teamMembers: new Set(projects.flatMap((project) => project.members.map((entry) => entry.employeeId))).size }, projects: summaries, recentActivity: [] } }; };
export const getWorkspaceClientView = async (id: string, ctx: TenantScopedSession): Promise<WorkspaceClientDetailResponse> => { const row = await getWorkspaceClient(id, ctx); const summary = clientSummary(row); return { data: { ...summary, description: row.description, primaryEmail: row.primaryEmail, primaryPhone: row.primaryPhone, contacts: row.contacts.map((contact) => ({ id: contact.id, name: contact.name, designation: contact.designation, email: contact.email, phone: contact.phone, note: contact.note, isPrimary: contact.isPrimary, status: contact.isActive ? 'active' : 'inactive' })), projects: row.projects.map((project) => ({ id: project.id, projectCode: project.projectCode, name: project.name, description: project.description, projectType: project.projectType, deliveryModel: project.deliveryModel, status: project.status, priority: project.priority, startDate: project.startDate?.toISOString() ?? null, targetDate: project.targetDate?.toISOString() ?? null, client: { id: row.id, clientCode: row.clientCode, displayName: row.displayName }, memberCount: 0, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() })), activity: [] } }; };
export const getWorkspaceProjectView = async (id: string, ctx: TenantScopedSession): Promise<WorkspaceProjectDetailResponse> => { const row = await getWorkspaceProject(id, ctx); const history = await historyForProject(id, ctx.tenantId); const items = await loadWorkItems(ctx.tenantId, row.activities.map((entry) => entry.id), [id]); return { data: { ...projectSummary(row), members: row.members.map(member), activities: row.activities.map((entry) => activity(entry, items)), history, activity: history } }; };
export const getWorkspaceActivityView = async (projectId: string, activityId: string, ctx: TenantScopedSession): Promise<WorkspaceProjectActivityDetailResponse> => { const project = await getWorkspaceProject(projectId, ctx); const row = project.activities.find((item) => item.id === activityId); if (!row) throw new NotFoundError('Workspace project activity'); const items = workItemsFor(await loadWorkItems(ctx.tenantId, [activityId], [projectId]), activityId); const summary = activity(row, items); const byEmployee = new Map<string, { employee: { id: string; displayName: string; email: string }; assignedWorkItemCount: number; completedWorkItemCount: number; totalTimeSpentMinutes: number }>(); for (const item of items) { if (!item.assigneeEmployee) continue; const current = byEmployee.get(item.assigneeEmployee.id) ?? { employee: item.assigneeEmployee, assignedWorkItemCount: 0, completedWorkItemCount: 0, totalTimeSpentMinutes: 0 }; current.assignedWorkItemCount += 1; if (item.status === 'completed') { current.completedWorkItemCount += 1; current.totalTimeSpentMinutes += item.timeLogs.reduce((total, log) => total + log.minutesSpent, 0); } byEmployee.set(item.assigneeEmployee.id, current); } return { data: { ...summary, project: { id: project.id, projectCode: project.projectCode, name: project.name }, members: [...byEmployee.values()], workItems: items.map(workItemView) } }; };
