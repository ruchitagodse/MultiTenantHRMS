import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { NotFoundError } from '@/shared/errors';
import type { WorkspaceActivityEvent, WorkspaceClientDetailResponse, WorkspaceClientSummary, WorkspaceDashboardResponse, WorkspaceProjectCategory, WorkspaceProjectDetailResponse, WorkspaceProjectMember, WorkspaceProjectSummary, WorkspaceProjectTask } from './workspace.contracts';
import { getWorkspaceClient, getWorkspaceProject, listWorkspaceClients, listWorkspaceProjects } from './workspaces.service';

const person = (membership: { id: string; employee?: { id: string; displayName: string; email: string } | null }) => ({ membershipId: membership.id, employeeId: membership.employee?.id ?? null, displayName: membership.employee?.displayName ?? 'Tenant administrator', email: membership.employee?.email ?? '' });
const clientSummary = (client: Awaited<ReturnType<typeof listWorkspaceClients>>[number]): WorkspaceClientSummary => {
  const primary = client.contacts.find((contact) => contact.isPrimary) ?? client.contacts[0] ?? null;
  return { id: client.id, clientCode: client.clientCode, displayName: client.displayName, legalName: client.legalName, industry: client.industry, website: client.website, primaryContact: primary ? { id: primary.id, name: primary.name, email: primary.email, phone: primary.phone } : null, status: client.status, projectCount: client.projects.length, activeProjectCount: client.projects.filter((project) => project.status === 'active').length, createdAt: client.createdAt.toISOString(), updatedAt: client.updatedAt.toISOString() };
};
const projectSummary = (project: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]): WorkspaceProjectSummary => ({ id: project.id, projectCode: project.projectCode, name: project.name, description: project.description, projectType: project.projectType, deliveryModel: project.deliveryModel, status: project.status, priority: project.priority, startDate: project.startDate?.toISOString() ?? null, targetDate: project.targetDate?.toISOString() ?? null, client: { id: project.client.id, clientCode: project.client.clientCode, displayName: project.client.displayName }, memberCount: project.members.length, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() });
const member = (item: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]['members'][number]): WorkspaceProjectMember => ({ id: item.id, employee: { id: item.employee.id, displayName: item.employee.displayName, email: item.employee.email, jobTitle: item.employee.designation }, note: item.note, addedBy: person(item.addedByMembership), createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() });


const historyForProject = async (projectId: string, tenantId: string): Promise<WorkspaceActivityEvent[]> => {
  const rows = await prisma.auditEvent.findMany({ where: { tenantId, module: 'workspaces', entityType: 'workspace_project', entityId: projectId }, orderBy: { createdAt: 'desc' }, take: 20 });
  return rows.map((row) => ({ id: row.id, eventType: row.action, entityType: 'project', entityId: projectId, summary: row.summary, metadata: typeof row.metadata === 'object' && row.metadata ? row.metadata as Record<string, unknown> : {}, client: null, project: null, actor: { membershipId: row.actorMembershipId ?? '', employeeId: null, displayName: row.actorRole ?? 'User', email: '' }, occurredAt: row.createdAt.toISOString() }));
};

export const getWorkspaceProjectsView = async (ctx: TenantScopedSession) => { const rows = await listWorkspaceProjects(ctx); return { data: rows.map(projectSummary), meta: { total: rows.length } }; };
export const getWorkspaceClientsView = async (ctx: TenantScopedSession) => { const rows = await listWorkspaceClients(ctx); return { data: rows.map(clientSummary), meta: { total: rows.length } }; };
export const getWorkspaceDashboardView = async (ctx: TenantScopedSession): Promise<WorkspaceDashboardResponse> => { const projects = await listWorkspaceProjects(ctx); const clients = await listWorkspaceClients(ctx); const summaries = projects.map(projectSummary); return { data: { summary: { activeClients: clients.filter((client) => client.status === 'active').length, activeProjects: projects.filter((project) => project.status === 'active').length, plannedProjects: projects.filter((project) => project.status === 'planned').length, teamMembers: new Set(projects.flatMap((project) => project.members.map((entry) => entry.employeeId))).size }, projects: summaries, recentActivity: [] } }; };
export const getWorkspaceClientView = async (id: string, ctx: TenantScopedSession): Promise<WorkspaceClientDetailResponse> => { const row = await getWorkspaceClient(id, ctx); const summary = clientSummary(row); return { data: { ...summary, description: row.description, primaryEmail: row.primaryEmail, primaryPhone: row.primaryPhone, contacts: row.contacts.map((contact) => ({ id: contact.id, name: contact.name, designation: contact.designation, email: contact.email, phone: contact.phone, note: contact.note, isPrimary: contact.isPrimary, status: contact.isActive ? 'active' : 'inactive' })), projects: row.projects.map((project) => ({ id: project.id, projectCode: project.projectCode, name: project.name, description: project.description, projectType: project.projectType, deliveryModel: project.deliveryModel, status: project.status, priority: project.priority, startDate: project.startDate?.toISOString() ?? null, targetDate: project.targetDate?.toISOString() ?? null, client: { id: row.id, clientCode: row.clientCode, displayName: row.displayName }, memberCount: 0, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() })), activity: [] } }; };
const category = (item: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]['workCategories'][number]): WorkspaceProjectCategory => {
  const tasks = item.tasks;
  const completed = tasks.filter((task) => task.status === 'completed');
  return { id: item.id, name: item.name, description: item.description, taskCount: tasks.length, completedTaskCount: completed.length, completedTaskTimeMinutes: completed.reduce((total, task) => total + task.timeLogs.reduce((sum, log) => sum + log.minutesSpent, 0), 0), memberCount: new Set(tasks.map((task) => task.assigneeEmployee?.id).filter(Boolean)).size, latestWorkUpdateAt: tasks[0]?.updatedAt.toISOString() ?? null };
};
const projectTasks = (row: Awaited<ReturnType<typeof getWorkspaceProject>>): WorkspaceProjectTask[] =>
  row.workCategories
    .flatMap((workCategory) => workCategory.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate?.toISOString() ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
      updatedAt: task.updatedAt.toISOString(),
      category: { id: workCategory.id, name: workCategory.name },
      assignee: {
        employeeId: task.assigneeEmployee.id,
        displayName: task.assigneeEmployee.displayName,
        email: task.assigneeEmployee.email
      },
      totalTimeLoggedMinutes: task.timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0)
    })))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

export const getWorkspaceProjectView = async (id: string, ctx: TenantScopedSession): Promise<WorkspaceProjectDetailResponse> => {
  const row = await getWorkspaceProject(id, ctx);
  const history = await historyForProject(id, ctx.tenantId);
  return {
    data: {
      ...projectSummary(row),
      manager: {
        id: row.managerEmployee.id,
        displayName: row.managerEmployee.displayName,
        email: row.managerEmployee.email
      },
      members: row.members.map(member),
      categories: row.workCategories.map(category),
      tasks: projectTasks(row),
      history,
      activity: history
    }
  };
};
