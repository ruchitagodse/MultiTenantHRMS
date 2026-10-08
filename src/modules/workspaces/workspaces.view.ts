import { Prisma, WorkTaskType } from '@prisma/client';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import type {
  WorkspaceActivityEvent,
  WorkspaceClientDetailResponse,
  WorkspaceClientListOptions,
  WorkspaceClientSummary,
  WorkspaceDashboardResponse,
  WorkspaceProjectListOptions,
  WorkspaceProjectCategory,
  WorkspaceProjectDetailResponse,
  WorkspaceProjectMember,
  WorkspaceProjectMemberCategoryRow,
  WorkspaceProjectMemberDetailResponse,
  WorkspaceProjectMemberTaskDetail,
  WorkspaceProjectMemberTaskSummary,
  WorkspaceProjectListSummary,
  WorkspaceProjectPageResponse,
  WorkspaceProjectSummary,
  WorkspaceProjectTask
} from './workspace.contracts';
import {
  getWorkspaceClient,
  getWorkspaceProject,
  getWorkspaceProjectBase,
  listWorkspaceClientPage,
  listWorkspaceClients,
  listWorkspaceProjectPage,
  listWorkspaceProjects
} from './workspaces.service';
import { NotFoundError } from '@/shared/errors';

const person = (
  membership: {
    id: string;
    user?: { displayName: string; email: string } | null;
    employee?: { id: string; displayName: string; email: string } | null;
  } | null | undefined
) => ({
  membershipId: membership?.id ?? '',
  employeeId: membership?.employee?.id ?? null,
  displayName:
    membership?.employee?.displayName ?? membership?.user?.displayName ?? 'Tenant administrator',
  email: membership?.employee?.email ?? membership?.user?.email ?? ''
});

const clientSummary = (
  client: Awaited<ReturnType<typeof listWorkspaceClients>>[number]
): WorkspaceClientSummary => {
  const primary =
    (client.contacts.find((contact) => contact.isPrimary) ?? client.contacts[0]) as
      | (typeof client.contacts)[number]
      | undefined;

  return {
    id: client.id,
    clientCode: client.clientCode,
    displayName: client.displayName,
    clientType: client.clientType,
    legalName: client.legalName,
    industry: client.industry,
    website: client.website,
    primaryContact: primary
      ? { id: primary.id, name: primary.name, email: primary.email, phone: primary.phone }
      : null,
    status: client.status,
    projectCount: client.projects.length,
    activeProjectCount: client.projects.filter((project) => project.status === 'active').length,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString()
  };
};

type ProjectSummarySource = {
  id: string;
  projectCode: string;
  name: string;
  description: string | null;
  projectType: string | null;
  deliveryModel: string | null;
  status: WorkspaceProjectSummary['status'];
  priority: WorkspaceProjectSummary['priority'];
  startDate: Date | null;
  targetDate: Date | null;
  client: {
    id: string;
    clientCode: string;
    displayName: string;
  };
  members: Array<{ removedAt?: Date | null; employee?: { employmentStatus?: string | null } }>;
  createdAt: Date;
  updatedAt: Date;
};

const projectSummary = (project: ProjectSummarySource): WorkspaceProjectSummary => ({
  id: project.id,
  projectCode: project.projectCode,
  name: project.name,
  description: project.description,
  projectType: project.projectType,
  deliveryModel: project.deliveryModel,
  status: project.status,
  priority: project.priority,
  startDate: project.startDate?.toISOString() ?? null,
  targetDate: project.targetDate?.toISOString() ?? null,
  client: {
    id: project.client.id,
    clientCode: project.client.clientCode,
    displayName: project.client.displayName
  },
    memberCount: project.members.filter((member) => !member.removedAt && member.employee?.employmentStatus === 'active').length,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString()
  });

type ProjectListSummarySource = Omit<ProjectSummarySource, 'members'> & {
  managerEmployee: {
    id: string;
    displayName: string;
    email: string;
    profilePhotoUrl: string | null;
    employmentStatus: string | null | undefined;
  } | null;
  members: Array<{
    id: string;
    canManageCategories: boolean;
    isDefaultMember: boolean;
    note: string | null;
    employee: {
      id: string;
      displayName: string;
      email: string;
      profilePhotoUrl: string | null;
      employmentStatus: string | null | undefined;
    };
  }>;
};

const projectListSummary = (project: ProjectListSummarySource): WorkspaceProjectListSummary => ({
  ...projectSummary(project),
  manager: project.managerEmployee?.employmentStatus === 'active'
    ? {
        id: project.managerEmployee.id,
        displayName: project.managerEmployee.displayName,
        email: project.managerEmployee.email,
        profilePhotoUrl: project.managerEmployee.profilePhotoUrl,
        employmentStatus: project.managerEmployee.employmentStatus
      }
    : null,
  members: project.members
    .filter((item) => item.employee.employmentStatus === 'active')
    .slice()
    .sort((left, right) => {
      const leftIsManager = left.employee.id === project.managerEmployee?.id;
      const rightIsManager = right.employee.id === project.managerEmployee?.id;

      if (leftIsManager !== rightIsManager) {
        return leftIsManager ? -1 : 1;
      }

      return left.employee.displayName.localeCompare(right.employee.displayName);
    })
    .map((item) => ({
      id: item.id,
      canManageCategories: item.canManageCategories,
      isDefaultMember: item.isDefaultMember,
      note: item.note,
      employee: {
        id: item.employee.id,
        displayName: item.employee.displayName,
        email: item.employee.email,
        profilePhotoUrl: item.employee.profilePhotoUrl,
        // The active-member filter guarantees this is active at runtime, while
        // the source query still exposes nullable employmentStatus values.
        employmentStatus: item.employee.employmentStatus ?? 'active'
      }
    }))
});

type WorkspaceProjectMemberSource = {
  id: string;
  removedAt: Date | null;
  canManageCategories: boolean;
  isDefaultMember: boolean;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    displayName: string;
    email: string;
    jobTitle?: string | null;
    designation?: string | null;
    employmentStatus: string;
  };
  addedByMembership: {
    id: string;
    user?: { displayName: string; email: string } | null;
    employee?: { id: string; displayName: string; email: string } | null;
  };
};

const member = (item: WorkspaceProjectMemberSource): WorkspaceProjectMember => ({
  id: item.id,
  removedAt: item.removedAt?.toISOString() ?? null,
  canManageCategories: item.canManageCategories,
  isDefaultMember: item.isDefaultMember,
  employee: {
    id: item.employee.id,
    displayName: item.employee.displayName,
    email: item.employee.email,
    jobTitle: item.employee.jobTitle ?? item.employee.designation ?? null,
    employmentStatus: item.employee.employmentStatus
  },
  note: item.note,
  addedBy: person(item.addedByMembership),
  createdAt: item.createdAt.toISOString(),
  updatedAt: item.updatedAt.toISOString()
});

const historyForProject = async (
  projectId: string,
  tenantId: string
): Promise<WorkspaceActivityEvent[]> => {
  const rows = await prisma.auditEvent.findMany({
    where: { tenantId, module: 'workspaces', entityType: 'workspace_project', entityId: projectId },
    orderBy: { createdAt: 'desc' },
    take: 20
  });

  return rows.map((row) => ({
    id: row.id,
    eventType: row.action,
    entityType: 'project',
    entityId: projectId,
    summary: row.summary,
    metadata: row.metadata as Record<string, unknown>,
    client: null,
    project: null,
    actor: {
      membershipId: row.actorMembershipId ?? '',
      employeeId: null,
      displayName: row.actorRole ?? 'User',
      email: ''
    },
    occurredAt: row.createdAt.toISOString()
  }));
};

const memberTaskInclude = {
  category: {
    select: {
      id: true,
      name: true,
      categoryColor: true
    }
  },
  assigneeEmployee: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  },
  timeLogs: {
    select: {
      minutesSpent: true,
      logDate: true
    }
  }
} satisfies Prisma.WorkTaskInclude;

const memberTaskDetailInclude = {
  category: {
    select: {
      id: true,
      name: true,
      categoryColor: true
    }
  },
  assigneeEmployee: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  },
  timeLogs: {
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      }
    },
    orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }]
  },
  activityEvents: {
    include: {
      actorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      actorEmployee: {
        select: {
          id: true,
          displayName: true,
          email: true
        }
      }
    },
    orderBy: [{ createdAt: 'desc' }]
  },
  reviews: {
    include: {
      comments: {
        orderBy: {
          createdAt: 'asc'
        }
      }
    },
    orderBy: {
      cycleNumber: 'desc'
    }
  }
} satisfies Prisma.WorkTaskInclude;

type MemberTaskRecord = Prisma.WorkTaskGetPayload<{ include: typeof memberTaskInclude }>;
type MemberTaskDetailRecord = Prisma.WorkTaskGetPayload<{ include: typeof memberTaskDetailInclude }>;

const toNumber = (value: bigint | number | string | null | undefined) => Number(value ?? 0);

const memberTaskScope = (tenantId: string, projectId: string, employeeId: string, search?: string) => {
  const searchCondition = search?.trim()
    ? Prisma.sql`AND title ILIKE ${`%${search.trim()}%`}`
    : Prisma.empty;

  return Prisma.sql`
  WITH member_tasks AS (
    SELECT id, category_id, status
    FROM workspace_tasks
    WHERE tenant_id = ${tenantId}
      AND workspace_project_id = ${projectId}
      AND assignee_employee_id = ${employeeId}
      AND archived_at IS NULL
      ${searchCondition}
  ),
  task_minutes AS (
    SELECT task_id, COALESCE(SUM(minutes_spent), 0) AS minutes_spent
    FROM workspace_time_logs
    WHERE tenant_id = ${tenantId}
    GROUP BY task_id
  )
`;
};

const getMemberTaskStats = async (tenantId: string, projectId: string, employeeId: string, search?: string) => {
  const rows = await prisma.$queryRaw<
    Array<{
      total_tasks: bigint | number | string;
      completed_tasks: bigint | number | string;
      total_minutes: bigint | number | string;
      category_count: bigint | number | string;
    }>
  >(Prisma.sql`
    ${memberTaskScope(tenantId, projectId, employeeId, search)}
    SELECT
      COUNT(*)::bigint AS total_tasks,
      COUNT(*) FILTER (WHERE status = 'completed')::bigint AS completed_tasks,
      COALESCE(SUM(COALESCE(tm.minutes_spent, 0)), 0)::bigint AS total_minutes,
      COUNT(DISTINCT category_id)::bigint AS category_count
    FROM member_tasks
    LEFT JOIN task_minutes tm ON tm.task_id = member_tasks.id
  `);

  const row = rows[0];
  return {
    totalTasks: toNumber(row?.total_tasks),
    completedTasks: toNumber(row?.completed_tasks),
    totalTimeLoggedMinutes: toNumber(row?.total_minutes),
    categoryCount: toNumber(row?.category_count)
  };
};

const getMemberTaskCategoryRows = async (
  tenantId: string,
  projectId: string,
  employeeId: string,
  search?: string
): Promise<WorkspaceProjectMemberCategoryRow[]> => {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      tasks: bigint | number | string;
      completed: bigint | number | string;
      minutes: bigint | number | string;
    }>
  >(Prisma.sql`
    ${memberTaskScope(tenantId, projectId, employeeId, search)}
    SELECT
      c.id,
      c.name,
      COUNT(member_tasks.id)::bigint AS tasks,
      COUNT(*) FILTER (WHERE member_tasks.status = 'completed')::bigint AS completed,
      COALESCE(SUM(COALESCE(tm.minutes_spent, 0)), 0)::bigint AS minutes
    FROM member_tasks
    JOIN workspace_categories c ON c.id = member_tasks.category_id
    LEFT JOIN task_minutes tm ON tm.task_id = member_tasks.id
    GROUP BY c.id, c.name
    ORDER BY minutes DESC, c.name ASC
  `);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    tasks: toNumber(row.tasks),
    completed: toNumber(row.completed),
    minutes: toNumber(row.minutes)
  }));
};

const summarizeMemberTask = (task: MemberTaskRecord): WorkspaceProjectMemberTaskSummary => ({
  id: task.id,
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  dueDate: task.dueDate?.toISOString() ?? null,
  actualEndDate: task.timeLogs.length
    ? task.timeLogs.reduce((latest, entry) => entry.logDate > latest ? entry.logDate : latest, task.timeLogs[0].logDate).toISOString()
    : null,
  startDate: task.startDate?.toISOString() ?? null,
  estimatedMinutes: task.estimatedMinutes,
  completedAt: task.completedAt?.toISOString() ?? null,
  updatedAt: task.updatedAt.toISOString(),
  category: {
    id: task.category?.id ?? '',
    name: task.category?.name ?? 'No activity'
  },
  assignee: {
    employeeId: task.assigneeEmployee?.id ?? '',
    displayName: task.assigneeEmployee?.displayName ?? 'Unassigned',
    email: task.assigneeEmployee?.email ?? ''
  },
  totalTimeLoggedMinutes: task.timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0)
});

const summarizeMemberTaskDetail = (
  task: MemberTaskDetailRecord,
  memberships: Map<string, ReturnType<typeof person>>
): WorkspaceProjectMemberTaskDetail => {
  const resolvePerson = (membershipId: string) =>
    memberships.get(membershipId) ?? person({ id: membershipId, employee: null, user: null });

  return {
    ...summarizeMemberTask(task),
    createdAt: task.createdAt.toISOString(),
    assignedBy: resolvePerson(task.assignedByMembershipId),
    createdBy: resolvePerson(task.createdByMembershipId),
    timeLogs: task.timeLogs.map((entry) => ({
      id: entry.id,
      logDate: entry.logDate.toISOString(),
      minutesSpent: entry.minutesSpent,
      notes: entry.notes,
      employee: {
        id: entry.employee.id,
        displayName: entry.employee.displayName,
        email: entry.employee.email
      },
      createdAt: entry.createdAt.toISOString(),
      updatedAt: entry.updatedAt.toISOString()
    })),
    activity: task.activityEvents.map((entry) => ({
      id: entry.id,
      eventType: entry.eventType,
      metadata: (entry.metadata ?? {}) as Record<string, unknown>,
      createdAt: entry.createdAt.toISOString(),
      actor: entry.actorEmployee
        ? {
            membershipId: entry.actorMembershipId,
            employeeId: entry.actorEmployee.id,
            displayName: entry.actorEmployee.displayName,
            email: entry.actorEmployee.email
          }
        : resolvePerson(entry.actorMembershipId)
    })),
    reviews: task.reviews.map((review) => ({
      id: review.id,
      cycleNumber: review.cycleNumber,
      status: review.status,
      submissionNote: review.submissionNote,
      decisionNote: review.decisionNote,
      submittedAt: review.submittedAt.toISOString(),
      resolvedAt: review.resolvedAt?.toISOString() ?? null,
      reviewer: resolvePerson(review.reviewerMembershipId),
      submittedBy: resolvePerson(review.submittedByMembershipId),
      comments: review.comments.map((comment) => ({
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: comment.updatedAt.toISOString(),
        author: resolvePerson(comment.authorMembershipId)
      }))
    }))
  };
};

export const getWorkspaceProjectsView = async (ctx: TenantScopedSession, options: WorkspaceProjectListOptions = {}) => {
  const response = await listWorkspaceProjectPage(ctx, options);
  return { data: response.data.map(projectListSummary), meta: response.meta, summary: response.summary };
};

export const getWorkspaceClientsView = async (ctx: TenantScopedSession) => {
  const rows = await listWorkspaceClients(ctx);
  return { data: rows.map(clientSummary), meta: { total: rows.length } };
};

export const getWorkspaceClientPageView = async (
  ctx: TenantScopedSession,
  options: WorkspaceClientListOptions = {}
) => {
  const response = await listWorkspaceClientPage(ctx, options);

  return {
    data: response.data.map((client) => ({
      id: client.id,
      clientCode: client.clientCode,
      displayName: client.displayName,
      clientType: client.clientType,
      legalName: client.legalName,
      industry: client.industry,
      website: client.website,
      primaryContact: client.contacts[0] ?? null,
      status: client.status,
      projectCount: client.projectCount,
      activeProjectCount: client.activeProjectCount,
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString()
    })),
    meta: response.meta,
    summary: response.summary
  };
};

export const getWorkspaceDashboardView = async (
  ctx: TenantScopedSession,
  options: { activityPage?: number; activityAction?: string; projectStatus?: WorkspaceProjectListOptions['status'] } = {}
): Promise<WorkspaceDashboardResponse> => {
  const activityPage = Math.max(1, Math.floor(options.activityPage ?? 1));
  const activityPageSize = 8;
  const activityAction = options.activityAction === 'created' || options.activityAction === 'updated'
    ? options.activityAction
    : null;
  const projectStatus = options.projectStatus ?? 'all';
  const activityWhere = { tenantId: ctx.tenantId, module: 'workspaces', entityType: { in: ['workspace_client', 'workspace_project'] }, ...(activityAction ? { action: activityAction } : {}) };
  const [projectPage, activeCustomerCount, memberRows, activityRows, activityTotal] = await Promise.all([
    listWorkspaceProjectPage(ctx, { page: 1, pageSize: 6, status: projectStatus }),
    prisma.workspaceClient.count({ where: { tenantId: ctx.tenantId, clientType: 'customer', status: 'active' } }),
    prisma.workspaceProjectMember.findMany({ where: { tenantId: ctx.tenantId, removedAt: null }, distinct: ['employeeId'], select: { employeeId: true } }),
    prisma.auditEvent.findMany({ where: activityWhere, orderBy: { createdAt: 'desc' }, skip: (activityPage - 1) * activityPageSize, take: activityPageSize }),
    prisma.auditEvent.count({ where: activityWhere })
  ]);
  const summaries = projectPage.data.map(projectSummary);

  return {
    data: {
      summary: {
        activeCustomers: activeCustomerCount,
        teamMembers: memberRows.length,
        totalProjects: projectPage.summary.total,
        plannedProjects: projectPage.summary.planned,
        activeProjects: projectPage.summary.active,
        completedProjects: projectPage.summary.completed,
        onHoldProjects: projectPage.summary.onHold
      },
      projects: summaries,
      projectMeta: {
        status: projectStatus,
        totalMatching: projectPage.meta.total
      },
      recentActivity: activityRows.map((row) => ({
        id: row.id,
        eventType: row.action,
        entityType: row.entityType === 'workspace_client' ? 'client' as const : 'project' as const,
        entityId: row.entityId,
        summary: row.summary,
        metadata: row.metadata as Record<string, unknown>,
        client: null,
        project: null,
        actor: { membershipId: row.actorMembershipId ?? '', employeeId: null, displayName: row.actorRole ?? 'User', email: '' },
        occurredAt: row.createdAt.toISOString()
      })),
      activityMeta: { page: activityPage, pageSize: activityPageSize, total: activityTotal, totalPages: Math.max(1, Math.ceil(activityTotal / activityPageSize)), action: activityAction }
    }
  };
};

export const getWorkspaceClientView = async (
  id: string,
  ctx: TenantScopedSession
): Promise<WorkspaceClientDetailResponse> => {
  const row = await getWorkspaceClient(id, ctx);
  const summary = clientSummary(row);

  return {
    data: {
      ...summary,
      description: row.description,
      primaryEmail: row.primaryEmail,
      primaryPhone: row.primaryPhone,
      contacts: row.contacts.map((contact) => ({
        id: contact.id,
        name: contact.name,
        designation: contact.designation,
        email: contact.email,
        phone: contact.phone,
        note: contact.note,
        isPrimary: contact.isPrimary,
        status: contact.isActive ? 'active' : 'inactive'
      })),
      projects: row.projects.map((project) => ({
        id: project.id,
        projectCode: project.projectCode,
        name: project.name,
        description: project.description,
        projectType: project.projectType,
        deliveryModel: project.deliveryModel,
        status: project.status,
        priority: project.priority,
        startDate: project.startDate?.toISOString() ?? null,
        targetDate: project.targetDate?.toISOString() ?? null,
        client: { id: row.id, clientCode: row.clientCode, displayName: row.displayName },
        memberCount: 0,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString()
      })),
      activity: []
    }
  };
};

const category = (
  item: Awaited<ReturnType<typeof listWorkspaceProjects>>[number]['workCategories'][number]
): WorkspaceProjectCategory => {
  const tasks = item.tasks;
  const completed = tasks.filter((task) => task.status === 'completed');

  return {
    id: item.id,
    name: item.name,
    categoryColor: item.categoryColor,
    categoryType: item.categoryType,
    description: item.description,
    archivedAt: item.archivedAt?.toISOString() ?? null,
    taskCount: tasks.length,
    completedTaskCount: completed.length,
    completedTaskTimeMinutes: completed.reduce(
      (total, task) => total + task.timeLogs.reduce((sum, log) => sum + log.minutesSpent, 0),
      0
    ),
    memberCount: new Set(tasks.map((task) => task.assigneeEmployee?.id).filter(Boolean)).size,
    latestWorkUpdateAt: tasks[0]?.updatedAt.toISOString() ?? null
  };
};

const projectTasks = (row: Awaited<ReturnType<typeof getWorkspaceProject>>): WorkspaceProjectTask[] =>
  row.workCategories
    .flatMap((workCategory) =>
      workCategory.tasks.map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        taskType: task.taskType,
        startDate: task.startDate?.toISOString() ?? null,
        dueDate: task.dueDate?.toISOString() ?? null,
        estimatedMinutes: task.estimatedMinutes,
        completedAt: task.completedAt?.toISOString() ?? null,
        updatedAt: task.updatedAt.toISOString(),
        category: { id: workCategory.id, name: workCategory.name, categoryColor: workCategory.categoryColor, categoryType: workCategory.categoryType },
        assignee: {
          employeeId: task.assigneeEmployee?.id ?? '',
          displayName: task.assigneeEmployee?.displayName ?? 'Unassigned',
          email: task.assigneeEmployee?.email ?? ''
        },
        totalTimeLoggedMinutes: task.timeLogs.reduce(
          (total, entry) => total + entry.minutesSpent,
          0
        )
      }))
    )
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

const projectTaskScope = (
  tenantId: string,
  projectId: string,
  filters?: { employeeId?: string; startDate?: string; endDate?: string; search?: string }
) => {
  let employeeIdCondition = Prisma.empty;
  if (filters?.employeeId) {
    employeeIdCondition = Prisma.sql`AND assignee_employee_id = ${filters.employeeId}`;
  }

  let searchCondition = Prisma.empty;
  if (filters?.search?.trim()) {
    searchCondition = Prisma.sql`AND title ILIKE ${`%${filters.search.trim()}%`}`;
  }

  let dateCondition = Prisma.empty;
  if (filters?.startDate && filters?.endDate) {
    const start = new Date(filters.startDate);
    const end = new Date(filters.endDate);
    if (filters.endDate.length === 10) {
      end.setUTCHours(23, 59, 59, 999);
    }
    dateCondition = Prisma.sql`AND (
      (start_date >= ${start} AND start_date <= ${end})
      OR (due_date >= ${start} AND due_date <= ${end})
    )`;
  } else if (filters?.startDate) {
    const start = new Date(filters.startDate);
    dateCondition = Prisma.sql`AND (start_date >= ${start} OR due_date >= ${start})`;
  } else if (filters?.endDate) {
    const end = new Date(filters.endDate);
    if (filters.endDate.length === 10) {
      end.setUTCHours(23, 59, 59, 999);
    }
    dateCondition = Prisma.sql`AND (start_date <= ${end} OR due_date <= ${end})`;
  }

  return Prisma.sql`
    WITH project_tasks AS (
      SELECT
        id,
        category_id,
        assignee_employee_id,
        status,
        task_type,
        due_date,
        estimated_minutes,
        updated_at
      FROM workspace_tasks
      WHERE tenant_id = ${tenantId}
        AND workspace_project_id = ${projectId}
        AND archived_at IS NULL
        ${employeeIdCondition}
        ${dateCondition}
        ${searchCondition}
    ),
    task_minutes AS (
      SELECT
        task_id,
        COALESCE(SUM(minutes_spent), 0) AS minutes_spent
      FROM workspace_time_logs
      WHERE tenant_id = ${tenantId}
      GROUP BY task_id
    )
  `;
};

type ProjectTaskView = 'assigned' | 'completed' | 'all' | 'bucket' | 'archived';

const projectTaskViewWhere = (view: ProjectTaskView) =>
  view === 'archived'
  ? { archivedAt: { not: null } }
  : view === 'bucket'
    ? { taskType: WorkTaskType.bucket }
    : view === 'completed'
    ? { taskType: WorkTaskType.normal, status: 'completed' as const }
    : view === 'assigned'
      ? {
          taskType: WorkTaskType.normal,
          status: {
            in: ['pending', 'in_progress', 'awaiting_review', 'on_hold'] as WorkspaceProjectTask['status'][]
          }
        }
      : {};

const buildProjectTaskWhere = (
  tenantId: string,
  projectId: string,
  view: ProjectTaskView,
  filters?: { employeeId?: string; startDate?: string; endDate?: string; search?: string }
): Prisma.WorkTaskWhereInput => {
  const where: Prisma.WorkTaskWhereInput = {
    tenantId,
    workspaceProjectId: projectId,
    ...(view === 'archived' ? {} : { archivedAt: null }),
    ...projectTaskViewWhere(view)
  };

  if (filters?.employeeId) {
    where.assigneeEmployeeId = filters.employeeId;
  }

  if (filters?.search?.trim()) {
    where.title = { contains: filters.search.trim(), mode: 'insensitive' };
  }

  if (filters?.startDate && filters?.endDate) {
    const start = new Date(filters.startDate);
    const end = new Date(filters.endDate);
    if (filters.endDate.length === 10) {
      end.setUTCHours(23, 59, 59, 999);
    }

    where.OR = [
      { startDate: { gte: start, lte: end } },
      { dueDate: { gte: start, lte: end } }
    ];
  } else if (filters?.startDate) {
    const start = new Date(filters.startDate);
    where.OR = [{ startDate: { gte: start } }, { dueDate: { gte: start } }];
  } else if (filters?.endDate) {
    const end = new Date(filters.endDate);
    if (filters.endDate.length === 10) {
      end.setUTCHours(23, 59, 59, 999);
    }

    where.OR = [{ startDate: { lte: end } }, { dueDate: { lte: end } }];
  }

  return where;
};

const summarizeProjectTask = (
  task: {
    id: string;
    title: string;
    description: string | null;
    status: WorkspaceProjectTask['status'];
    priority: WorkspaceProjectTask['priority'];
    taskType: WorkspaceProjectTask['taskType'];
    startDate: Date | null;
    dueDate: Date | null;
    estimatedMinutes: number | null;
    completedAt: Date | null;
    updatedAt: Date;
    assigneeEmployee: { id: string; displayName: string; email: string } | null;
    timeLogs?: Array<{ minutesSpent: number }>;
  },
  category: { id: string; name: string }
): WorkspaceProjectTask => ({
  id: task.id,
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  taskType: task.taskType,
  startDate: task.startDate ? task.startDate.toISOString() : null,
  dueDate: task.dueDate ? task.dueDate.toISOString() : null,
  estimatedMinutes: task.estimatedMinutes,
  completedAt: task.completedAt ? task.completedAt.toISOString() : null,
  updatedAt: task.updatedAt.toISOString(),
  category,
  assignee: task.assigneeEmployee
    ? {
        employeeId: task.assigneeEmployee.id,
        displayName: task.assigneeEmployee.displayName,
        email: task.assigneeEmployee.email
      }
    : { employeeId: '', displayName: 'Unassigned', email: '' },
  totalTimeLoggedMinutes: task.timeLogs?.reduce((total, entry) => total + entry.minutesSpent, 0) ?? 0
});

const getWorkspaceProjectTaskSummary = async (
  tenantId: string,
  projectId: string,
  filters?: { employeeId?: string; startDate?: string; endDate?: string; search?: string }
) => {
  const rows = await prisma.$queryRaw<
    Array<{
      total_tasks: bigint | number | string;
      active_tasks: bigint | number | string;
      completed_tasks: bigint | number | string;
      bucket_tasks: bigint | number | string;
      on_hold_tasks: bigint | number | string;
      overdue_tasks: bigint | number | string;
      unassigned_tasks: bigint | number | string;
      total_estimated_minutes: bigint | number | string;
      total_minutes: bigint | number | string;
    }>
  >(Prisma.sql`
    ${projectTaskScope(tenantId, projectId, filters)}
    SELECT
      COUNT(project_tasks.id)::bigint AS total_tasks,
      COUNT(*) FILTER (
        WHERE project_tasks.status IN ('pending', 'in_progress', 'awaiting_review', 'on_hold')
      )::bigint AS active_tasks,
      COUNT(*) FILTER (WHERE project_tasks.status = 'completed')::bigint AS completed_tasks,
      COUNT(*) FILTER (WHERE project_tasks.task_type = 'bucket')::bigint AS bucket_tasks,
      COUNT(*) FILTER (WHERE project_tasks.status = 'on_hold')::bigint AS on_hold_tasks,
      COUNT(*) FILTER (WHERE project_tasks.due_date < CURRENT_TIMESTAMP AND project_tasks.status NOT IN ('completed', 'cancelled'))::bigint AS overdue_tasks,
      COUNT(*) FILTER (WHERE project_tasks.assignee_employee_id IS NULL)::bigint AS unassigned_tasks,
      COALESCE(SUM(COALESCE(project_tasks.estimated_minutes, 0)), 0)::bigint AS total_estimated_minutes,
      COALESCE(SUM(COALESCE(tm.minutes_spent, 0)), 0)::bigint AS total_minutes
    FROM project_tasks
    LEFT JOIN task_minutes tm ON tm.task_id = project_tasks.id
  `);

  const row = rows[0];
  return {
    totalTasks: toNumber(row?.total_tasks),
    activeTasks: toNumber(row?.active_tasks),
    completedTasks: toNumber(row?.completed_tasks),
    bucketTasks: toNumber(row?.bucket_tasks),
    onHoldTasks: toNumber(row?.on_hold_tasks),
    overdueTasks: toNumber(row?.overdue_tasks),
    unassignedTasks: toNumber(row?.unassigned_tasks),
    totalEstimatedMinutes: toNumber(row?.total_estimated_minutes),
    totalTimeLoggedMinutes: toNumber(row?.total_minutes)
  };
};

const getWorkspaceProjectCategoryRows = async (
  tenantId: string,
  projectId: string,
  includeArchived = false,
  filters?: { employeeId?: string; startDate?: string; endDate?: string; search?: string }
): Promise<WorkspaceProjectCategory[]> => {
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      name: string;
      category_color: string;
      category_type: 'presales' | 'work';
      description: string | null;
      task_count: bigint | number | string;
      completed_task_count: bigint | number | string;
      completed_task_time_minutes: bigint | number | string;
      member_count: bigint | number | string;
      latest_work_update_at: Date | string | null;
      archived_at: Date | string | null;
    }>
  >(Prisma.sql`
    ${projectTaskScope(tenantId, projectId, filters)}
    SELECT
      c.id,
      c.name,
      c.category_color,
      c.category_type,
      c.description,
      c.archived_at,
      COUNT(project_tasks.id)::bigint AS task_count,
      COUNT(*) FILTER (WHERE project_tasks.status = 'completed')::bigint AS completed_task_count,
      COALESCE(
        SUM(COALESCE(tm.minutes_spent, 0)) FILTER (WHERE project_tasks.status = 'completed'),
        0
      )::bigint AS completed_task_time_minutes,
      COUNT(DISTINCT project_tasks.assignee_employee_id)::bigint AS member_count,
      MAX(project_tasks.updated_at) AS latest_work_update_at
    FROM workspace_categories c
    LEFT JOIN project_tasks ON project_tasks.category_id = c.id
    LEFT JOIN task_minutes tm ON tm.task_id = project_tasks.id
    WHERE c.tenant_id = ${tenantId}
      AND c.workspace_project_id = ${projectId}
      AND (${includeArchived} OR c.archived_at IS NULL)
    GROUP BY c.id, c.name, c.category_color, c.category_type, c.description, c.archived_at
    ORDER BY c.name ASC
  `);

  return rows.map((categoryRow) => ({
    id: categoryRow.id,
    name: categoryRow.name,
    categoryColor: categoryRow.category_color,
    categoryType: categoryRow.category_type,
    description: categoryRow.description,
    archivedAt: categoryRow.archived_at
      ? new Date(categoryRow.archived_at).toISOString()
      : null,
    taskCount: toNumber(categoryRow.task_count),
    completedTaskCount: toNumber(categoryRow.completed_task_count),
    completedTaskTimeMinutes: toNumber(categoryRow.completed_task_time_minutes),
    memberCount: toNumber(categoryRow.member_count),
    latestWorkUpdateAt: categoryRow.latest_work_update_at
      ? new Date(categoryRow.latest_work_update_at).toISOString()
      : null
  }));
};

const getWorkspaceProjectMemberHours = async (
  tenantId: string,
  projectId: string,
  filters?: { employeeId?: string; startDate?: string; endDate?: string; search?: string }
) => {
  const rows = await prisma.$queryRaw<
    Array<{ employee_id: string; total_minutes: bigint | number | string }>
  >(Prisma.sql`
    ${projectTaskScope(tenantId, projectId, filters)}
    SELECT
      project_tasks.assignee_employee_id AS employee_id,
      COALESCE(SUM(COALESCE(tm.minutes_spent, 0)), 0)::bigint AS total_minutes
    FROM project_tasks
    LEFT JOIN task_minutes tm ON tm.task_id = project_tasks.id
    GROUP BY project_tasks.assignee_employee_id
  `);

  return new Map(rows.map((memberRow) => [memberRow.employee_id, toNumber(memberRow.total_minutes)]));
};

export const getWorkspaceProjectPageView = async (
  id: string,
  ctx: TenantScopedSession,
  options: { page?: number; pageSize?: number; view?: ProjectTaskView; employeeId?: string; startDate?: string; endDate?: string; search?: string; includeArchivedCategories?: boolean; includeInactiveMembers?: boolean } = {}
): Promise<WorkspaceProjectPageResponse> => {
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const requestedPage = Math.max(1, options.page ?? 1);
  const view = options.view ?? 'assigned';
  const project = await getWorkspaceProjectBase(id, ctx);
  const filters = {
    employeeId: options.employeeId,
    startDate: options.startDate,
    endDate: options.endDate,
    search: options.search
  };
  const filteredWhere = buildProjectTaskWhere(ctx.tenantId, id, view, filters);
  const totalTasks = await prisma.workTask.count({ where: filteredWhere });
  const totalPages = Math.max(1, Math.ceil(totalTasks / pageSize));
  const page = Math.min(requestedPage, totalPages);

  const [history, taskSummary, categories, memberHours, tasks] = await Promise.all([
    historyForProject(id, ctx.tenantId),
    getWorkspaceProjectTaskSummary(ctx.tenantId, id, filters),
    getWorkspaceProjectCategoryRows(ctx.tenantId, id, options.includeArchivedCategories ?? false, filters),
    getWorkspaceProjectMemberHours(ctx.tenantId, id, filters),
    prisma.workTask.findMany({
      where: filteredWhere,
      include: memberTaskInclude,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize
    })
  ]);

  const members = (options.includeInactiveMembers ? project.members : project.members.filter((item) => !item.removedAt && item.employee.employmentStatus === 'active')).map((item) => ({
    ...member(item),
    totalTimeLoggedMinutes: memberHours.get(item.employee.id) ?? 0
  }));

  return {
    data: {
      ...projectSummary(project),
      manager: {
        id: project.managerEmployee.id,
        displayName: project.managerEmployee.displayName,
        email: project.managerEmployee.email
      },
      members,
      categories,
      taskSummary: {
        ...taskSummary,
        categoryCount: categories.filter((item) => !item.archivedAt).length
      },
      tasks: tasks.map((task) => summarizeProjectTask(task, {
        id: task.category?.id ?? '',
        name: task.category?.name ?? 'No activity'
      })),
      pagination: { page, pageSize, total: totalTasks, totalPages },
      history,
      activity: history
    }
  };
};

export const getWorkspaceProjectView = async (
  id: string,
  ctx: TenantScopedSession
): Promise<WorkspaceProjectDetailResponse> => {
  const [row, projectWithPastMembers] = await Promise.all([
    getWorkspaceProject(id, ctx),
    getWorkspaceProjectBase(id, ctx)
  ]);
  const history = await historyForProject(id, ctx.tenantId);

  return {
    data: {
      ...projectSummary(row),
      manager: {
        id: row.managerEmployee.id,
        displayName: row.managerEmployee.displayName,
        email: row.managerEmployee.email
      },
      members: projectWithPastMembers.members.map(member),
      categories: row.workCategories.map(category),
      tasks: projectTasks(row),
      history,
      activity: history
    }
  };
};

export const getWorkspaceProjectMemberView = async (
  projectId: string,
  employeeId: string,
  ctx: TenantScopedSession,
  options: { page?: number; pageSize?: number; search?: string } = {}
): Promise<WorkspaceProjectMemberDetailResponse> => {
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const requestedPage = Math.max(1, options.page ?? 1);
  const project = await getWorkspaceProjectBase(projectId, ctx);
  const projectMember = project.members.find((item) => item.employee.id === employeeId);

  if (!projectMember) {
    throw new NotFoundError('Workspace project member');
  }

  const baseWhere = {
    tenantId: ctx.tenantId,
    workspaceProjectId: projectId,
    assigneeEmployeeId: employeeId,
    archivedAt: null,
    ...(options.search?.trim()
      ? { title: { contains: options.search.trim(), mode: 'insensitive' as const } }
      : {})
  };

  const totalTasks = await prisma.workTask.count({
    where: baseWhere
  });
  const totalPages = Math.max(1, Math.ceil(totalTasks / pageSize));
  const page = Math.min(requestedPage, totalPages);

  const [taskStats, categoryRows, tasks] = await Promise.all([
    getMemberTaskStats(ctx.tenantId, projectId, employeeId, options.search),
    getMemberTaskCategoryRows(ctx.tenantId, projectId, employeeId, options.search),
    prisma.workTask.findMany({
      where: baseWhere,
      include: memberTaskInclude,
      orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize
    })
  ]);

  return {
    data: {
      ...projectSummary(project),
      manager: {
        id: project.managerEmployee.id,
        displayName: project.managerEmployee.displayName,
        email: project.managerEmployee.email
      },
      member: member(projectMember),
      taskSummary: taskStats,
      categoryRows,
      tasks: tasks.map(summarizeMemberTask),
      pagination: {
        page,
        pageSize,
        total: totalTasks,
        totalPages
      }
    }
  };
};

export const getWorkspaceProjectMemberTaskView = async (
  projectId: string,
  employeeId: string,
  taskId: string,
  ctx: TenantScopedSession
): Promise<{ task: WorkspaceProjectMemberTaskDetail }> => {
  const project = await getWorkspaceProjectBase(projectId, ctx);
  if (!project.members.some((item) => item.employee.id === employeeId)) {
    throw new NotFoundError('Workspace project member');
  }

  const task = await prisma.workTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId,
      workspaceProjectId: projectId,
      assigneeEmployeeId: employeeId,
      archivedAt: null
    },
    include: memberTaskDetailInclude
  });

  if (!task) {
    throw new NotFoundError('Workspace task');
  }

  const membershipIds = new Set<string>([
    task.assignedByMembershipId,
    task.createdByMembershipId,
    ...task.activityEvents.map((entry) => entry.actorMembershipId),
    ...task.reviews.flatMap((review) => [
      review.reviewerMembershipId,
      review.submittedByMembershipId,
      ...review.comments.map((comment) => comment.authorMembershipId)
    ])
  ]);

  const memberships = membershipIds.size
    ? await prisma.membership.findMany({
        where: { id: { in: [...membershipIds] } },
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              id: true,
              displayName: true,
              email: true
            }
          }
        }
      })
    : [];

  const membershipMap = new Map(memberships.map((item) => [item.id, person(item)]));

  return {
    task: summarizeMemberTaskDetail(task, membershipMap)
  };
};
