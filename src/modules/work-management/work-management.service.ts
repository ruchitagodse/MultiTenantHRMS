import {
  Prisma,
  WorkCategoryStatus,
  WorkTaskPriority,
  WorkTaskStatus,
  WorkTaskType,
  WorkTaskBucketStatus,
  WorkTaskReviewStatus
} from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { notifyEvent } from '@/modules/notifications';
import { getTenantSettings } from '@/modules/tenant-settings';
import { prisma } from '@/shared/db/prisma';
import { formatDateKeyInTimeZone, parseTimeZoneDateKey } from '@/shared/config/timezone-date-time';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type WorkContext = TenantScopedSession;

const UNASSIGNED_PROJECT_ID = '__unassigned__';

type ActorEmployee = Awaited<ReturnType<typeof getActorEmployee>>;

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional().nullable(),
  shareWithDirectReports: z.boolean().optional(),
  workspaceProjectId: z.string().min(1).optional().nullable()
});

const taskSchema = z.object({
  categoryId: z.string().min(1).optional().nullable(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).optional().nullable(),
  assigneeEmployeeId: z.string().min(1).optional().nullable(),
  workspaceProjectId: z.string().min(1).optional().nullable(),
  startDate: z.string().trim().optional().nullable(),
  dueDate: z.string().trim().optional().nullable(),
  estimatedMinutes: z.coerce.number().int().min(1).max(100000).optional().nullable(),
  priority: z.nativeEnum(WorkTaskPriority).default('medium'),
  taskType: z.nativeEnum(WorkTaskType).default(WorkTaskType.normal),
  scope: z.enum(['my', 'team']).default('my')
});

const updateTaskSchema = z.object({
  categoryId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  startDate: z.string().trim().optional().nullable(),
  dueDate: z.string().trim().optional().nullable(),
  estimatedMinutes: z.coerce.number().int().min(1).max(100000).optional().nullable(),
  priority: z.nativeEnum(WorkTaskPriority).optional(),
  taskType: z.nativeEnum(WorkTaskType).optional(),
  reason: z.string().trim().max(1000).optional().nullable(),
  workspaceProjectId: z.string().min(1).optional().nullable()
});

const taskStatusSchema = z.object({
  status: z.nativeEnum(WorkTaskStatus),
  reason: z.string().trim().max(2000).optional().nullable(),
  dueDate: z.string().trim().optional().nullable(),
  categoryId: z.string().min(1).optional().nullable(),
  logDate: z.string().trim().optional().nullable(),
  minutesSpent: z.coerce.number().int().min(1).max(24 * 60).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable()
});

const completeTaskSchema = z.object({
  logDate: z.string().trim().min(1),
  minutesSpent: z.coerce.number().int().min(0).max(24 * 60),
  notes: z.string().trim().max(2000).optional().nullable()
});

const reassignTaskSchema = z.object({
  assigneeEmployeeId: z.string().min(1),
  scope: z.enum(['my', 'team']).default('my'),
  status: z.nativeEnum(WorkTaskStatus).optional(),
  reason: z.string().trim().max(1000).optional().nullable(),
  logDate: z.string().trim().optional().nullable(),
  minutesSpent: z.coerce.number().int().min(1).max(24 * 60).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable()
});

const submitTaskReviewSchema = z.object({
  reviewerEmployeeId: z.string().min(1),
  submissionNote: z.string().trim().max(3000).optional().nullable()
});

const reviewCommentSchema = z.object({
  body: z.string().trim().min(1).max(3000)
});

const reviewDecisionSchema = z.object({
  decisionNote: z.string().trim().max(3000).optional().nullable()
});

const timeLogSchema = z.object({
  logDate: z.string().trim().min(1),
  minutesSpent: z.coerce.number().int().min(1).max(24 * 60),
  notes: z.string().trim().max(2000).optional().nullable()
});

const timeLogUpdateSchema = timeLogSchema;

const archiveSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
  restore: z.boolean().optional().default(false)
});

const listTasksSchema = z.object({
  view: z.enum(['my', 'team']).default('my'),
  taskType: z.nativeEnum(WorkTaskType).default(WorkTaskType.normal),
  timeLogEmployeeId: z.string().min(1).optional(),
  search: z.string().trim().optional(),
  categoryId: z.string().min(1).optional(),
  workLogStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.nativeEnum(WorkTaskStatus).optional(),
  priority: z.nativeEnum(WorkTaskPriority).optional(),
  kpi: z.enum(['today_overdue', 'review_pending', 'priority', 'active', 'hold', 'completed']).optional(),
  assigneeEmployeeId: z.string().min(1).optional(),
  dueState: z.enum(['all', 'today', 'overdue', 'upcoming', 'none']).default('all'),
  includeArchived: z.boolean().optional().default(false),
  activeFirst: z.boolean().optional().default(false),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional()
});

const workspaceTaskPaginationSchema = z.object({
  taskPage: z.number().int().min(1).default(1),
  taskPageSize: z.number().int().min(1).max(100).default(10),
  timeLogPage: z.number().int().min(1).default(1),
  timeLogPageSize: z.number().int().min(1).max(100).default(10)
});

const activeEmploymentStatuses = new Set(['active']);

const parseOptionalDate = (value: string | null | undefined, label: string) => {
  if (!value) {
    return null;
  }

  const nextDate = new Date(value);
  if (Number.isNaN(nextDate.getTime())) {
    throw new ValidationError(`${label} must be a valid date`);
  }

  return nextDate;
};

const validateTaskDateRange = (startDate: Date | null, endDate: Date | null) => {
  if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
    throw new ValidationError('Start date cannot be after end date');
  }
};

const startOfTodayUtc = () => {
  const isoDate = new Date().toISOString().slice(0, 10);
  return new Date(`${isoDate}T00:00:00.000Z`);
};

const isActiveEmploymentStatus = (status: string) => activeEmploymentStatuses.has(status);

const canManagerShareCategory = (directReportsCount: number) => directReportsCount > 0;

const resolveCategoryShareWithDirectReports = (
  requestedValue: boolean | undefined,
  directReportsCount: number,
  fallbackValue = false
) =>
  canManagerShareCategory(directReportsCount)
    ? requestedValue === true
    : fallbackValue;

const getOptionalActorEmployee = async (ctx: WorkContext) =>
  prisma.employee.findFirst({
    where: {
      tenantId: ctx.tenantId,
      membershipId: ctx.membershipId,
      employmentStatus: {
        not: 'terminated'
      }
    },
    include: {
      directReports: {
        where: {
          employmentStatus: 'active',
          membershipId: {
            not: null
          }
        },
        select: {
          id: true,
          displayName: true,
          email: true,
          membershipId: true,
          employmentStatus: true
        }
      }
    }
  });

const getActorEmployee = async (ctx: WorkContext) => {
  const employee = await getOptionalActorEmployee(ctx);

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

// Tenant admins may not have a linked employee profile; resolve it optionally
// for them so oversight actions still work, while employees keep the strict rule.
const resolveContextActor = async (ctx: WorkContext): Promise<ActorEmployee | null> =>
  ctx.role === 'tenant_admin' ? getOptionalActorEmployee(ctx) : getActorEmployee(ctx);

const assertTenantAdmin = (ctx: WorkContext) => {
  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const actorPermissionInput = (ctx: WorkContext, actorEmployee: ActorEmployee | null) => ({
  membershipId: ctx.membershipId,
  employeeId: actorEmployee?.id ?? '',
  directReportIds: actorEmployee?.directReports.map((employee) => employee.id) ?? [],
  isTenantAdmin: ctx.role === 'tenant_admin'
});

const ensureCategoryBelongsToTenant = async (categoryId: string, tenantId: string) => {
  const category = await prisma.workCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    },
    include: {
      createdByEmployee: {
        include: {
          directReports: {
            where: {
              employmentStatus: 'active'
            },
            select: {
              id: true
            }
          }
        }
      },
      createdByMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  if (!category) {
    throw new NotFoundError('Work category', categoryId);
  }

  return category;
};

const resolveWorkspaceLinks = async (tenantId: string, input: { workspaceProjectId?: string | null }, categoryProjectId?: string | null) => {
  const projectId = input.workspaceProjectId ?? null;
  if (!projectId) throw new ValidationError('A workspace project is required');
  const project = await prisma.workspaceProject.findFirst({ where: { id: projectId, tenantId, archivedAt: null }, select: { id: true } });
  if (!project) throw new NotFoundError('Workspace project', projectId);
  if (categoryProjectId && categoryProjectId !== projectId) throw new ValidationError('The selected category does not belong to the selected project');
  return { workspaceProjectId: projectId };
};

const getAssignableEmployees = (actorEmployee: ActorEmployee) =>
  [
    {
      id: actorEmployee.id,
      membershipId: actorEmployee.membershipId,
      displayName: actorEmployee.displayName,
      email: actorEmployee.email
    },
    ...actorEmployee.directReports
      .filter(
        (employee) =>
          Boolean(employee.membershipId) && isActiveEmploymentStatus(employee.employmentStatus)
      )
      .map((employee) => ({
        id: employee.id,
        membershipId: employee.membershipId,
        displayName: employee.displayName,
        email: employee.email
      }))
  ].filter((employee): employee is { id: string; membershipId: string; displayName: string; email: string } =>
    Boolean(employee.membershipId)
  );

type AssignableEmployee = {
  id: string;
  membershipId: string;
  displayName: string;
  email: string;
};

const getDirectReportAssignableEmployees = (actorEmployee: ActorEmployee) =>
  actorEmployee.directReports
    .filter(
      (employee) =>
        Boolean(employee.membershipId) && isActiveEmploymentStatus(employee.employmentStatus)
    )
    .map((employee) => ({
      id: employee.id,
      membershipId: employee.membershipId,
      displayName: employee.displayName,
      email: employee.email
    }))
    .filter((employee): employee is AssignableEmployee => Boolean(employee.membershipId));

const assertTeamScopeAssignee = (
  actorEmployee: ActorEmployee | null,
  assigneeEmployeeId: string | null | undefined,
  scope: 'my' | 'team'
) => {
  if (scope !== 'team') return;
  if (
    !actorEmployee ||
    !actorEmployee.directReports.some(
      (employee) => employee.id === assigneeEmployeeId && isActiveEmploymentStatus(employee.employmentStatus)
    )
  ) {
    throw new ForbiddenError('Team tasks can only be assigned to your active direct reports');
  }
};

const getTenantAssignableEmployees = async (ctx: WorkContext): Promise<AssignableEmployee[]> => {
  const employees = await prisma.employee.findMany({
    where: {
      tenantId: ctx.tenantId,
      employmentStatus: 'active',
      membershipId: {
        not: null
      }
    },
    select: {
      id: true,
      membershipId: true,
      displayName: true,
      email: true
    },
    orderBy: [{ displayName: 'asc' }]
  });

  return employees.filter(
    (employee): employee is AssignableEmployee => Boolean(employee.membershipId)
  );
};

const getTenantActiveEmployeesForFilter = async (ctx: WorkContext): Promise<AssignableEmployee[]> => {
  const employees = await prisma.employee.findMany({
    where: {
      tenantId: ctx.tenantId,
      employmentStatus: 'active'
    },
    select: {
      id: true,
      membershipId: true,
      displayName: true,
      email: true
    },
    orderBy: [{ displayName: 'asc' }]
  });

  return employees.map((employee) => ({
    id: employee.id,
    membershipId: employee.membershipId ?? '',
    displayName: employee.displayName,
    email: employee.email
  }));
};

// Resolves the target assignee: an employee/manager is limited to self + current
// direct reports, while a tenant admin may assign to any active tenant employee.
const resolveAssignableEmployee = async (
  ctx: WorkContext,
  actorEmployee: ActorEmployee | null,
  assigneeEmployeeId: string
): Promise<AssignableEmployee | null> => {
  if (actorEmployee) {
    const match = getAssignableEmployees(actorEmployee).find(
      (employee) => employee.id === assigneeEmployeeId
    );
    if (match) {
      return match;
    }
  }

  if (ctx.role === 'tenant_admin') {
    const employee = await prisma.employee.findFirst({
      where: {
        id: assigneeEmployeeId,
        tenantId: ctx.tenantId,
        employmentStatus: 'active',
        membershipId: {
          not: null
        }
      },
      select: {
        id: true,
        membershipId: true,
        displayName: true,
        email: true
      }
    });

    if (employee?.membershipId) {
      return {
        id: employee.id,
        membershipId: employee.membershipId,
        displayName: employee.displayName,
        email: employee.email
      };
    }
  }

  return null;
};

const resolveProjectAssignableEmployee = async (
  ctx: WorkContext,
  projectId: string,
  actorEmployeeId: string,
  assigneeEmployeeId: string
): Promise<AssignableEmployee | null> => {
  const project = await prisma.workspaceProject.findFirst({
    where: {
      id: projectId,
      tenantId: ctx.tenantId,
      archivedAt: null,
      AND: [
        {
          OR: [
            { managerEmployeeId: actorEmployeeId },
            { members: { some: { employeeId: actorEmployeeId, removedAt: null } } }
          ]
        },
        {
          OR: [
            { managerEmployeeId: assigneeEmployeeId },
            { members: { some: { employeeId: assigneeEmployeeId, removedAt: null } } }
          ]
        }
      ]
    },
    select: { id: true }
  });
  if (!project) return null;
  const employee = await prisma.employee.findFirst({
    where: { id: assigneeEmployeeId, tenantId: ctx.tenantId, employmentStatus: 'active', membershipId: { not: null } },
    select: { id: true, membershipId: true, displayName: true, email: true }
  });
  return employee?.membershipId ? { ...employee, membershipId: employee.membershipId } : null;
};

const isWorkspaceProjectMember = async (
  tenantId: string,
  projectId: string,
  employeeId: string
) => Boolean(await prisma.workspaceProject.findFirst({
  where: {
    id: projectId,
    tenantId,
    archivedAt: null,
    OR: [
      { managerEmployeeId: employeeId },
      { members: { some: { employeeId, removedAt: null } } }
    ]
  },
  select: { id: true }
}));

const formatIdentity = (membership: {
  id: string;
  user: {
    displayName: string;
    email: string;
  };
  employee?: {
    id: string;
    displayName: string;
    email: string;
  } | null;
}) => ({
  membershipId: membership.id,
  employeeId: membership.employee?.id ?? null,
  displayName: membership.employee?.displayName ?? membership.user.displayName,
  email: membership.employee?.email ?? membership.user.email
});

const summarizeCategory = (
  category: {
    id: string;
    name: string;
    categoryColor: string;
    categoryType: 'presales' | 'work';
    description: string | null;
    shareWithDirectReports: boolean;
    status: WorkCategoryStatus;
    workspaceProjectId: string | null;
    createdAt: Date;
    updatedAt: Date;
    createdByMembership: {
      id: string;
      user: {
        displayName: string;
        email: string;
      };
    };
    createdByEmployee: {
      id: string;
      displayName: string;
      email: string;
    };
  },
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canCreateTask: boolean;
  }
) => ({
  id: category.id,
  name: category.name,
  categoryColor: category.categoryColor,
  categoryType: category.categoryType,
  description: category.description,
  shareWithDirectReports: category.shareWithDirectReports,
  status: category.status,
  workspaceProjectId: category.workspaceProjectId,
  createdAt: category.createdAt.toISOString(),
  updatedAt: category.updatedAt.toISOString(),
  createdBy: {
    membershipId: category.createdByMembership.id,
    employeeId: category.createdByEmployee.id,
    displayName: category.createdByEmployee.displayName,
    email: category.createdByEmployee.email
  },
  permissions
});

const summarizeTask = (
  task: {
    id: string;
    title: string;
    description: string | null;
    status: WorkTaskStatus;
    priority: WorkTaskPriority;
    taskType: WorkTaskType;
    bucketStatus: WorkTaskBucketStatus | null;
    originatedFromBucket: boolean;
    dueDate: Date | null;
    estimatedMinutes: number | null;
    startDate: Date | null;
    completedAt: Date | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    category: {
      id: string;
      name: string;
      categoryColor: string;
      categoryType: 'presales' | 'work';
    } | null;
    workspaceProjectId: string | null;
    assigneeEmployee: {
      id: string;
      displayName: string;
      email: string;
    } | null;
    assigneeMembership: {
      id: string;
    } | null;
    assignedByMembership: {
      id: string;
      user: {
        displayName: string;
        email: string;
      };
      employee: {
        id: string;
        displayName: string;
        email: string;
      } | null;
    };
    createdByMembership: {
      id: string;
      user: {
        displayName: string;
        email: string;
      };
      employee: {
        id: string;
        displayName: string;
        email: string;
      } | null;
    };
    timeLogs: Array<{
      employeeId: string;
      minutesSpent: number;
      logDate: Date;
      notes?: string | null;
    }>;
    reviews?: Array<{
      id: string;
      cycleNumber: number;
      status: WorkTaskReviewStatus;
      reviewerEmployeeId: string;
      reviewerMembershipId: string;
      comments?: Array<{
        id: string;
        authorMembershipId: string;
      }>;
    }>;
    activityEvents?: Array<{
      id: string;
    }>;
  },
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canUpdateStatus: boolean;
    canLogTime: boolean;
    canReassign: boolean;
    canViewHistory: boolean;
  },
  todayKey = startOfTodayUtc().toISOString().slice(0, 10)
) => {
  return {
  id: task.id,
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  dueDate: task.dueDate?.toISOString() ?? null,
  estimatedMinutes: task.estimatedMinutes,
  startDate: task.startDate?.toISOString() ?? null,
  completedAt: task.completedAt?.toISOString() ?? null,
   archivedAt: task.archivedAt?.toISOString() ?? null,
  createdAt: task.createdAt.toISOString(),
  updatedAt: task.updatedAt.toISOString(),
  workspaceProjectId: task.workspaceProjectId,
  taskType: task.taskType,
  bucketStatus: task.bucketStatus,
  originatedFromBucket: task.originatedFromBucket,
  category: task.category,
  assignee: {
    membershipId: task.assigneeMembership?.id ?? '',
    employeeId: task.assigneeEmployee?.id ?? '',
    displayName: task.assigneeEmployee?.displayName ?? 'Unassigned',
    email: task.assigneeEmployee?.email ?? ''
  },
  assignedBy: formatIdentity(task.assignedByMembership),
  createdBy: formatIdentity(task.createdByMembership),
  workLogEntries: task.timeLogs.map((entry) => ({
    employeeId: entry.employeeId,
    logDate: entry.logDate.toISOString(),
    minutesSpent: entry.minutesSpent,
    notes: entry.notes ?? null
  })),
  totalTimeLoggedMinutes: task.timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0),
  workedTodayMinutes: task.timeLogs.reduce(
    (total, entry) =>
      entry.logDate.toISOString().slice(0, 10) === todayKey ? total + entry.minutesSpent : total,
    0
  ),
  wasReassigned: Boolean(task.activityEvents?.length),
   reviews: (task.reviews || []).map((r) => ({
     id: r.id,
     cycleNumber: r.cycleNumber,
     status: r.status,
     reviewerEmployeeId: r.reviewerEmployeeId,
     reviewerMembershipId: r.reviewerMembershipId,
    comments: (r.comments || []).map((c) => ({
      id: c.id,
      authorMembershipId: c.authorMembershipId
    }))
  })),
  permissions
  };
};

const computeTaskPermissions = (
  task: {
    createdByMembershipId: string;
    assigneeMembershipId: string | null;
    assigneeEmployeeId: string | null;
    status: WorkTaskStatus;
    archivedAt: Date | null;
  },
  actor: {
    membershipId: string;
    employeeId: string;
    directReportIds: string[];
    isTenantAdmin: boolean;
  }
) => {
  const isCreator = task.createdByMembershipId === actor.membershipId;
  const isAssignee = task.assigneeMembershipId === actor.membershipId;
  const isManager = task.assigneeEmployeeId ? actor.directReportIds.includes(task.assigneeEmployeeId) : false;
  const isArchived = Boolean(task.archivedAt);
  const hasAdminOverride = actor.isTenantAdmin;

  return {
    canEdit: !isArchived && (isCreator || isAssignee || hasAdminOverride),
    canArchive: !isArchived && (isCreator || isAssignee || hasAdminOverride),
    canUpdateStatus: !isArchived && (isAssignee || hasAdminOverride),
    canLogTime: !isArchived && (isAssignee || hasAdminOverride),
    canReassign: !isArchived && (isManager || hasAdminOverride),
    canViewHistory: isCreator || isAssignee || isManager || hasAdminOverride
  };
};

const isWorkspaceProjectManager = async (
  workspaceProjectId: string | null,
  ctx: WorkContext,
  actorEmployee: ActorEmployee | null
) => Boolean(
  actorEmployee &&
  workspaceProjectId &&
  await prisma.workspaceProject.findFirst({
    where: {
      id: workspaceProjectId,
      tenantId: ctx.tenantId,
      managerEmployeeId: actorEmployee.id,
      archivedAt: null
    },
    select: { id: true }
  })
);

const workTaskInclude = {
  category: {
    select: {
      id: true,
      name: true,
      categoryColor: true,
      categoryType: true,
      workspaceProjectId: true
    }
  },
  assigneeEmployee: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  },
  assigneeMembership: {
    select: {
      id: true
    }
  },
  assignedByMembership: {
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
  },
  createdByMembership: {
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
  },
  timeLogs: {
    select: {
      employeeId: true,
      minutesSpent: true,
      logDate: true,
      notes: true
    }
  },
  reviews: {
    include: {
      comments: {
        select: {
          id: true,
          authorMembershipId: true
        }
      }
    }
  },
  activityEvents: {
    where: { eventType: 'work_task_reassigned' },
    select: { id: true },
    orderBy: { createdAt: 'desc' },
    take: 1
  }
} satisfies Prisma.WorkTaskInclude;

const workCategoryInclude = {
  createdByMembership: {
    include: {
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  createdByEmployee: {
    select: {
      id: true,
      displayName: true,
      email: true
    }
  }
} satisfies Prisma.WorkCategoryInclude;

type WorkCategorySummaryRecord = Prisma.WorkCategoryGetPayload<{
  include: typeof workCategoryInclude;
}>;

const getVisibleCategoryIdsForActor = async (ctx: WorkContext, actorEmployee: ActorEmployee) => {
  const categories = await prisma.workCategory.findMany({
    where: {
      tenantId: ctx.tenantId,
      archivedAt: null,
      OR: [
        {
          createdByMembershipId: ctx.membershipId
        },
        {
          tasks: {
            some: {
              assigneeMembershipId: ctx.membershipId
            }
          }
        },
        {
          shareWithDirectReports: true,
          createdByEmployee: {
            directReports: {
              some: {
                id: actorEmployee.id,
                employmentStatus: 'active'
              }
            }
          }
        },
        {
          workspaceProject: {
            OR: [
              { managerEmployeeId: actorEmployee.id },
              { members: { some: { employeeId: actorEmployee.id, removedAt: null } } },
              { workTasks: { some: { assigneeEmployeeId: actorEmployee.id, archivedAt: null } } }
            ]
          }
        }
      ]
    } as Prisma.WorkCategoryWhereInput,
    select: {
      id: true,
      shareWithDirectReports: true
    }
  });

  return categories.map((category) => category.id);
};

const listVisibleCategories = async (ctx: WorkContext, actorEmployee: ActorEmployee) => {
  const visibleCategoryIds = await getVisibleCategoryIdsForActor(ctx, actorEmployee);

  const categories: WorkCategorySummaryRecord[] = visibleCategoryIds.length
    ? await prisma.workCategory.findMany({
        where: {
          tenantId: ctx.tenantId,
          id: {
            in: visibleCategoryIds
          },
          archivedAt: null
        },
        include: workCategoryInclude,
        orderBy: [{ name: 'asc' }]
      })
    : [];

  return categories.map((category) =>
    summarizeCategory(category, {
      canEdit: category.createdByMembershipId === ctx.membershipId || ctx.role === 'tenant_admin',
      canArchive:
        category.createdByMembershipId === ctx.membershipId || ctx.role === 'tenant_admin',
      canCreateTask:
        category.createdByMembershipId === ctx.membershipId || ctx.role === 'tenant_admin'
    })
  );
};

const mergeManagerTeamProjectIds = (
  visibleProjectIds: Array<string | null | undefined>,
  reporteeProjectIds: Array<string | null | undefined>
) => Array.from(new Set(
  [...visibleProjectIds, ...reporteeProjectIds].filter((projectId): projectId is string => Boolean(projectId))
));

const buildTaskWhere = (
  tenantId: string,
  actorEmployee: ActorEmployee,
  input: z.infer<typeof listTasksSchema>,
  timeZone = 'UTC'
): Prisma.WorkTaskWhereInput => {
  const where: Prisma.WorkTaskWhereInput = {
    tenantId,
    archivedAt: input.includeArchived ? { not: null } : null
  };

  if (input.taskType === WorkTaskType.bucket) {
    where.taskType = WorkTaskType.bucket;
    where.workspaceProject = input.view === 'team'
      ? { managerEmployeeId: actorEmployee.id }
      : {
          OR: [
            { managerEmployeeId: actorEmployee.id },
            { members: { some: { employeeId: actorEmployee.id, removedAt: null } } }
          ]
        };
  } else if (input.view === 'my' && !input.timeLogEmployeeId) {
    where.taskType = WorkTaskType.normal;
    where.assigneeEmployeeId = actorEmployee.id;
  } else if (input.timeLogEmployeeId) {
    where.taskType = WorkTaskType.normal;
    where.timeLogs = { some: { employeeId: input.timeLogEmployeeId } };
  } else {
    where.taskType = WorkTaskType.normal;
    const directReportIds = actorEmployee.directReports.map((employee) => employee.id);
    if (directReportIds.length === 0) {
      where.assigneeEmployeeId = '__no_direct_reports__';
    } else {
      where.assigneeEmployeeId = {
        in: directReportIds
      };
    }
  }

  if (input.timeLogEmployeeId) {
    const startDate = input.workLogStartDate ? new Date(parseTimeZoneDateKey(input.workLogStartDate, timeZone)) : undefined;
    let endDate: Date | undefined;
    if (input.workLogEndDate) {
      const endDateKey = new Date(`${input.workLogEndDate}T00:00:00.000Z`);
      endDateKey.setUTCDate(endDateKey.getUTCDate() + 1);
      endDate = new Date(parseTimeZoneDateKey(endDateKey.toISOString().slice(0, 10), timeZone));
    }
    where.timeLogs = {
      some: {
        employeeId: input.timeLogEmployeeId,
        ...(startDate || endDate ? { logDate: { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lt: endDate } : {}) } } : {})
      }
    };
  }

  if (input.search?.trim()) {
    where.OR = [
      {
        title: {
          contains: input.search.trim(),
          mode: 'insensitive'
        }
      },
      {
        category: {
          name: {
            contains: input.search.trim(),
            mode: 'insensitive'
          }
        }
      },
      {
        assigneeEmployee: {
          displayName: {
            contains: input.search.trim(),
            mode: 'insensitive'
          }
        }
      }
    ];
  }

  if (input.categoryId) {
    where.categoryId = input.categoryId;
  }

  if (input.status) {
    where.status = input.status;
  }

  if (input.priority) {
    where.priority = input.priority;
  }

  if (input.assigneeEmployeeId) {
    where.assigneeEmployeeId = input.assigneeEmployeeId;
  }

  const today = startOfTodayInTimeZone(timeZone);
  if (input.dueState === 'today') {
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    where.dueDate = {
      gte: today,
      lt: tomorrow
    };
  }

  if (input.dueState === 'overdue') {
    where.dueDate = {
      lt: today
    };
    where.status = where.status ?? {
      not: 'completed'
    };
  }

  if (input.dueState === 'upcoming') {
    where.dueDate = {
      gte: today
    };
  }

  if (input.dueState === 'none') {
    where.dueDate = null;
  }

  if (input.kpi === 'review_pending') where.status = WorkTaskStatus.awaiting_review;
  if (input.kpi === 'hold') where.status = WorkTaskStatus.on_hold;
  if (input.kpi === 'completed') where.status = WorkTaskStatus.completed;
  if (input.kpi === 'active') where.status = { in: [WorkTaskStatus.pending, WorkTaskStatus.in_progress] };
  if (input.kpi === 'priority') {
    const today = startOfTodayInTimeZone(timeZone);
    const dayAfterTomorrow = new Date(today);
    dayAfterTomorrow.setUTCDate(dayAfterTomorrow.getUTCDate() + 2);
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } },
      { priority: { in: [WorkTaskPriority.urgent, WorkTaskPriority.high] } },
      { dueDate: { gte: today, lt: dayAfterTomorrow } }
    ];
  }
  if (input.kpi === 'today_overdue') {
    const today = startOfTodayInTimeZone(timeZone);
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } },
      {
        OR: [
          { dueDate: { lt: today } },
          { startDate: { lt: tomorrow }, dueDate: { gte: today } },
          { startDate: { gte: today, lt: tomorrow }, dueDate: null },
          { startDate: null, dueDate: { gte: today, lt: tomorrow } }
        ]
      }
    ];
  }

  return where;
};

const listTasksInternal = async (
  ctx: WorkContext,
  actorEmployee: ActorEmployee,
  input: z.infer<typeof listTasksSchema>,
  timeZone = 'UTC',
  pagination?: { page: number; pageSize: number },
  taskTypeOverride?: WorkTaskType[]
) => {
  const taskWhere = buildTaskWhere(ctx.tenantId, actorEmployee, input, timeZone);
  if (taskTypeOverride) {
    taskWhere.taskType = { in: taskTypeOverride };
  }
  const tasks = await prisma.workTask.findMany({
    where: taskWhere,
    include: workTaskInclude,
    orderBy: input.view === 'my'
      ? [{ createdAt: 'desc' }, { id: 'desc' }]
      : input.activeFirst
        ? [{ status: 'asc' }, { dueDate: 'asc' }, { updatedAt: 'desc' }]
        : [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
    ...(pagination
      ? {
          skip: (pagination.page - 1) * pagination.pageSize,
          take: pagination.pageSize
        }
      : {})
  });

  const projectIds = Array.from(new Set(tasks.map((task) => task.workspaceProjectId).filter((id): id is string => Boolean(id))));
  const projectManagerIds = projectIds.length
    ? new Set(
        (await prisma.workspaceProject.findMany({
          where: {
            tenantId: ctx.tenantId,
            archivedAt: null,
            managerEmployeeId: actorEmployee.id,
            id: { in: projectIds }
          },
          select: { id: true }
        })).map((project) => project.id)
      )
    : new Set<string>();

  return Promise.all(tasks.map(async (task) => {
    const permissions = computeTaskPermissions(task, {
      membershipId: ctx.membershipId,
      employeeId: actorEmployee.id,
      directReportIds: actorEmployee.directReports.map((employee) => employee.id),
      isTenantAdmin: ctx.role === 'tenant_admin'
    });
    const isProjectManager = Boolean(task.workspaceProjectId && projectManagerIds.has(task.workspaceProjectId));
    const summary = summarizeTask(task, {
      ...permissions,
      canEdit: permissions.canEdit || isProjectManager,
      canArchive: permissions.canArchive,
      canReassign: permissions.canReassign || isProjectManager
    }, formatDateKeyInTimeZone(new Date(), timeZone));

    if (!input.timeLogEmployeeId) return summary;

    const employeeLogs = task.timeLogs.filter((entry) => entry.employeeId === input.timeLogEmployeeId);
    const todayKey = formatDateKeyInTimeZone(new Date(), timeZone);
    return {
      ...summary,
      workLogEntries: employeeLogs.map((entry) => ({
        employeeId: entry.employeeId,
        logDate: entry.logDate.toISOString(),
        minutesSpent: entry.minutesSpent,
        notes: entry.notes ?? null
      })),
      totalTimeLoggedMinutes: employeeLogs.reduce((total, entry) => total + entry.minutesSpent, 0),
      workedTodayMinutes: employeeLogs.reduce(
        (total, entry) => entry.logDate.toISOString().slice(0, 10) === todayKey
          ? total + entry.minutesSpent
          : total,
        0
      )
    };
  }));
};

export const listTimeLoggedTasks = async (
  ctx: WorkContext,
  input: { page: number; pageSize: number; workLogStartDate?: string; workLogEndDate?: string },
  timeZone?: string
) => {
  const actorEmployee = await getActorEmployee(ctx);
  const resolvedTimeZone = timeZone ?? (await getTenantSettings(ctx.tenantId, ctx)).defaultTimezone;
  const timeLogInput = {
    view: 'my' as const,
    taskType: WorkTaskType.normal,
    timeLogEmployeeId: actorEmployee.id,
    workLogStartDate: input.workLogStartDate,
    workLogEndDate: input.workLogEndDate,
    dueState: 'all' as const,
    includeArchived: false,
    activeFirst: true
  };
  const where = buildTaskWhere(ctx.tenantId, actorEmployee, timeLogInput, resolvedTimeZone);
  where.taskType = { in: [WorkTaskType.normal, WorkTaskType.bucket] };
  const pagination = { page: input.page, pageSize: input.pageSize };
  const [tasks, total] = await Promise.all([
    listTasksInternal(ctx, actorEmployee, timeLogInput, resolvedTimeZone, pagination, [WorkTaskType.normal, WorkTaskType.bucket]),
    prisma.workTask.count({ where })
  ]);

  return {
    tasks,
    pagination: {
      ...pagination,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.pageSize))
    }
  };
};

const ensureCategoryManageAccess = async (categoryId: string, ctx: WorkContext) => {
  const category = await ensureCategoryBelongsToTenant(categoryId, ctx.tenantId);
  if (ctx.role === 'tenant_admin') {
    return category;
  }

  if (category.createdByMembershipId !== ctx.membershipId && category.workspaceProjectId) {
    const actorEmployee = await resolveContextActor(ctx);
    const connected = actorEmployee && await prisma.workspaceProject.findFirst({
      where: {
        id: category.workspaceProjectId,
        tenantId: ctx.tenantId,
        OR: [
          { managerEmployeeId: actorEmployee.id },
          { members: { some: { employeeId: actorEmployee.id, removedAt: null } } },
          { workTasks: { some: { assigneeEmployeeId: actorEmployee.id, archivedAt: null } } }
        ]
      },
      select: { id: true }
    });
    if (connected) return category;
  }

  if (category.createdByMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('Only the category creator can manage this category');
  }

  return category;
};

const ensureProjectCategoryManagementAccess = async (
  workspaceProjectId: string | null,
  ctx: WorkContext,
  actorEmployee: ActorEmployee | null
) => {
  if (ctx.role === 'tenant_admin') return;
  if (!workspaceProjectId || !actorEmployee) {
    throw new ForbiddenError('Project category management permission is required');
  }

  const project = await prisma.workspaceProject.findFirst({
    where: {
      id: workspaceProjectId,
      tenantId: ctx.tenantId,
      OR: [
        { managerEmployeeId: actorEmployee.id },
        {
          members: {
            some: {
              employeeId: actorEmployee.id,
              removedAt: null,
              canManageCategories: true
            }
          }
        }
      ]
    },
    select: { id: true }
  });

  if (!project) {
    throw new ForbiddenError('Project category management permission is required');
  }
};

const ensureTaskRecord = async (taskId: string, tenantId: string) => {
  const task = await prisma.workTask.findFirst({
    where: {
      id: taskId,
      tenantId
    },
    include: {
      category: true,
      assigneeEmployee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          managerEmployeeId: true
        }
      },
      assigneeMembership: {
        select: {
          id: true
        }
      },
      assignedByMembership: {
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
      },
      createdByMembership: {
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
      }
    }
  });

  if (!task) {
    throw new NotFoundError('Work task', taskId);
  }

  return task;
};

const ensureTaskVisible = async (
  taskId: string,
  ctx: WorkContext,
  actorEmployee: ActorEmployee | null
) => {
  const task = await ensureTaskRecord(taskId, ctx.tenantId);

  if (ctx.role === 'tenant_admin') {
    return task;
  }

  if (!actorEmployee) {
    throw new NotFoundError('Work task', taskId);
  }

  const directReportIds = actorEmployee.directReports.map((employee) => employee.id);
  const isProjectManager = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  const isProjectMember = task.workspaceProjectId
    ? await isWorkspaceProjectMember(ctx.tenantId, task.workspaceProjectId, actorEmployee.id)
    : false;
  const hasVisibleTimeLogger = Boolean(await prisma.workTimeLog.findFirst({
    where: {
      tenantId: ctx.tenantId,
      taskId: task.id,
      employeeId: { in: [actorEmployee.id, ...directReportIds] }
    },
    select: { id: true }
  }));
  const isDirectlyVisible =
    task.assigneeEmployeeId === actorEmployee.id ||
    task.createdByMembershipId === ctx.membershipId ||
    (task.assigneeEmployeeId ? directReportIds.includes(task.assigneeEmployeeId) : false) ||
    isProjectManager ||
    isProjectMember ||
    hasVisibleTimeLogger;

  if (isDirectlyVisible) {
    return task;
  }

  const isReviewer = await prisma.workTaskReview.findFirst({
    where: {
      tenantId: ctx.tenantId,
      taskId: task.id,
      reviewerMembershipId: ctx.membershipId
    },
    select: { id: true }
  });

  if (!isReviewer) {
    throw new NotFoundError('Work task', taskId);
  }

  return task;
};

const assertTaskAssigneeCanLogTime = (
  task: {
    assigneeMembershipId: string | null;
    status: WorkTaskStatus;
    archivedAt: Date | null;
  },
  ctx: WorkContext
) => {
  if (task.archivedAt) {
    throw new ConflictError('Archived tasks cannot receive time logs');
  }

  if (ctx.role !== 'tenant_admin' && task.assigneeMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('Only the current assignee can log time');
  }
};

const canManageTimeLog = (
  timeLog: {
    membershipId: string;
    createdAt: Date;
    editWindowDays: number;
  },
  task: { archivedAt: Date | null },
  ctx: WorkContext,
  policy: { timeZone: string; editRestrictionEnabled: boolean },
  now = new Date()
) =>
  !task.archivedAt &&
  (timeLog.membershipId === ctx.membershipId || ctx.role === 'tenant_admin') &&
  (!policy.editRestrictionEnabled || isTimeLogEditable(timeLog.createdAt, now, timeLog.editWindowDays, policy.timeZone));

const addCalendarDays = (dateKey: string, days: number) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day));
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

const isTimeLogEditable = (
  createdAt: Date,
  now = new Date(),
  editWindowDays = 1,
  timeZone = 'UTC'
) => {
  const lockDate = addCalendarDays(formatDateKeyInTimeZone(createdAt, timeZone), editWindowDays + 1);
  return now.getTime() < new Date(parseTimeZoneDateKey(lockDate, timeZone)).getTime();
};

type TimeLogPolicy = {
  timeZone: string;
  editRestrictionEnabled: boolean;
};

const serializeTimeLog = (
  timeLog: {
    id: string;
    employeeId: string;
    membershipId: string;
    logDate: Date;
    minutesSpent: number;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
    editWindowDays: number;
    employee: {
      id: string;
      displayName: string;
      email: string;
    };
  },
  task: {
    assigneeMembershipId: string | null;
    archivedAt: Date | null;
  },
  ctx: WorkContext,
  policy: TimeLogPolicy
) => ({
  id: timeLog.id,
  employeeId: timeLog.employeeId,
  membershipId: timeLog.membershipId,
  logDate: timeLog.logDate.toISOString(),
  minutesSpent: timeLog.minutesSpent,
  notes: timeLog.notes,
  employee: timeLog.employee,
  createdAt: timeLog.createdAt.toISOString(),
  updatedAt: timeLog.updatedAt.toISOString(),
  permissions: {
    canEdit: canManageTimeLog(timeLog, task, ctx, policy),
    canDelete: canManageTimeLog(timeLog, task, ctx, policy)
  }
});

const ensureTimeLogManageAccess = async (
  taskId: string,
  timeLogId: string,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const settings = await getTenantSettings(ctx.tenantId, ctx);
  const policy: TimeLogPolicy = {
    timeZone: settings.defaultTimezone,
    editRestrictionEnabled: settings.timeLogEditRestrictionEnabled
  };
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const timeLog = task.timeLogs.find((entry) => entry.id === timeLogId);

  if (!timeLog) {
    throw new NotFoundError('Work time log', timeLogId);
  }

  if (!canManageTimeLog(timeLog, task, ctx, policy)) {
    if (!task.archivedAt && policy.editRestrictionEnabled && !isTimeLogEditable(timeLog.createdAt, new Date(), timeLog.editWindowDays, policy.timeZone)) {
      throw new ConflictError('This time log is outside the configured employee edit window');
    }
    throw new ForbiddenError('You do not have permission to modify this time log');
  }

  return {
    actorEmployee,
    task,
    timeLog,
    policy
  };
};

const createActivityEvent = async (
  input: {
    tenantId: string;
    categoryId?: string | null;
    taskId?: string | null;
    actorMembershipId: string;
    actorEmployeeId?: string | null;
    entityType: 'category' | 'task' | 'time_log';
    entityId: string;
    eventType: string;
    workspaceProjectId?: string | null;
    metadata?: Prisma.InputJsonValue;
  },
  tx: Prisma.TransactionClient | typeof prisma = prisma
) =>
  tx.workActivityEvent.create({
    data: {
      tenantId: input.tenantId,
      categoryId: input.categoryId ?? null,
      taskId: input.taskId ?? null,
      actorMembershipId: input.actorMembershipId,
      actorEmployeeId: input.actorEmployeeId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      workspaceProjectId: input.workspaceProjectId ?? null,
      metadata: input.metadata ?? {}
    }
  });

const notifyWorkTaskAssignment = async (taskId: string, ctx: WorkContext) => {
  try {
    const task = await prisma.workTask.findFirst({
      where: {
        id: taskId,
        tenantId: ctx.tenantId
      },
      include: {
        assigneeEmployee: {
          select: {
            id: true,
            displayName: true
          }
        }
      }
    });

    if (!task || !task.assigneeMembershipId || !task.assigneeEmployeeId || task.assigneeMembershipId === ctx.membershipId) {
      return;
    }

    await notifyEvent({
      tenantId: ctx.tenantId,
      eventType: 'work_management.task.assigned',
      actorMembershipId: ctx.membershipId,
      recipientMembershipIds: [task.assigneeMembershipId],
      recipientEmployeeIds: [task.assigneeEmployeeId],
      entityType: 'work_task',
      entityId: task.id,
      title: 'New work task assigned',
      message: `${task.title} has been assigned to you.`,
      actionUrl: `/ess/work-management?taskId=${encodeURIComponent(task.id)}`,
      metadata: {
        taskId: task.id,
        assigneeEmployeeId: task.assigneeEmployeeId
      }
    });
  } catch (error) {
    logger.warn({
      service: 'work-management',
      message: 'Work task assignment notification failed',
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  }
};

const notifyWorkTaskCompleted = async (taskId: string, ctx: WorkContext) => {
  try {
    const task = await prisma.workTask.findFirst({
      where: {
        id: taskId,
        tenantId: ctx.tenantId
      },
      include: {
        assigneeEmployee: {
          select: {
            manager: {
              select: {
                membershipId: true
              }
            }
          }
        }
      }
    });

    const managerMembershipId = task?.assigneeEmployee?.manager?.membershipId ?? null;
    if (!task || !managerMembershipId || managerMembershipId === ctx.membershipId) {
      return;
    }

    await notifyEvent({
      tenantId: ctx.tenantId,
      eventType: 'work_management.task.completed',
      actorMembershipId: ctx.membershipId,
      recipientMembershipIds: [managerMembershipId],
      entityType: 'work_task',
      entityId: task.id,
      title: 'Task completed',
      message: `${task.title} was marked completed.`,
      actionUrl: `/ess/work-management?taskId=${encodeURIComponent(task.id)}`,
      metadata: {
        taskId: task.id
      }
    });
  } catch (error) {
    logger.warn({
      service: 'work-management',
      message: 'Work task completion notification failed',
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  }
};

const getProjectReviewers = async (tenantId: string, projectId: string) => {
  const project = await prisma.workspaceProject.findFirst({
    where: { id: projectId, tenantId, archivedAt: null },
    select: {
      managerEmployeeId: true,
      members: { where: { removedAt: null }, select: { employeeId: true } }
    }
  });
  if (!project) throw new NotFoundError('Workspace project', projectId);

  const employeeIds = [project.managerEmployeeId, ...project.members.map((member) => member.employeeId)]
    .filter((id): id is string => Boolean(id));
  if (!employeeIds.length) return [];

  return prisma.employee.findMany({
    where: {
      tenantId,
      id: { in: employeeIds },
      employmentStatus: 'active',
      membershipId: { not: null }
    },
    select: { id: true, membershipId: true, displayName: true, email: true },
    orderBy: { displayName: 'asc' }
  });
};

const getReviewHistoryForTask = async (taskId: string, tenantId: string) => {
  const reviews = await prisma.workTaskReview.findMany({
    where: { taskId, tenantId },
    include: { comments: { orderBy: { createdAt: 'asc' } } },
    orderBy: { cycleNumber: 'desc' }
  });
  const membershipIds = [...new Set(reviews.flatMap((review) => [
    review.reviewerMembershipId,
    review.submittedByMembershipId,
    ...review.comments.map((comment) => comment.authorMembershipId)
  ]))];
  const memberships = membershipIds.length ? await prisma.membership.findMany({
    where: { id: { in: membershipIds } },
    include: { user: { select: { displayName: true, email: true } }, employee: { select: { id: true, displayName: true, email: true } } }
  }) : [];
  const people = new Map(memberships.map((membership) => [membership.id, formatIdentity(membership)]));
  const person = (membershipId: string) => people.get(membershipId) ?? { membershipId, employeeId: null, displayName: 'Unknown user', email: '' };

  return reviews.map((review) => ({
    id: review.id,
    cycleNumber: review.cycleNumber,
    status: review.status,
    submissionNote: review.submissionNote,
    decisionNote: review.decisionNote,
    submittedAt: review.submittedAt.toISOString(),
    resolvedAt: review.resolvedAt?.toISOString() ?? null,
    reviewer: person(review.reviewerMembershipId),
    submittedBy: person(review.submittedByMembershipId),
    comments: review.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      updatedAt: comment.updatedAt.toISOString(),
      author: person(comment.authorMembershipId)
    }))
  }));
};

const listReviewsForActor = async (ctx: WorkContext, direction: 'received' | 'sent') => {
  const reviews = await prisma.workTaskReview.findMany({
    where: direction === 'received'
      ? { tenantId: ctx.tenantId, reviewerMembershipId: ctx.membershipId }
      : { tenantId: ctx.tenantId, submittedByMembershipId: ctx.membershipId },
    include: {
      task: { select: { id: true, title: true, description: true, status: true, priority: true, startDate: true, dueDate: true, workspaceProjectId: true, category: { select: { id: true, name: true, categoryColor: true } }, assigneeEmployee: { select: { displayName: true } } } },
      comments: { where: { authorMembershipId: { not: ctx.membershipId } }, select: { id: true } }
    },
    orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }]
  });

  const membershipIds = [...new Set(reviews.flatMap((review) => [
    review.reviewerMembershipId,
    review.submittedByMembershipId
  ]))];
  const memberships = membershipIds.length
    ? await prisma.membership.findMany({
        where: { id: { in: membershipIds } },
        include: {
          user: { select: { displayName: true, email: true } },
          employee: { select: { id: true, displayName: true, email: true } }
        }
      })
    : [];
  const people = new Map(memberships.map((membership) => [membership.id, formatIdentity(membership)]));
  const displayNameFor = (membershipId: string) => people.get(membershipId)?.displayName ?? 'Unknown user';

  return reviews.map((review) => ({
    id: review.id,
    taskId: review.task.id,
    title: review.task.title,
    priority: review.task.priority,
    categoryName: review.task.category?.name ?? 'No activity',
    categoryId: review.task.category?.id ?? null,
    workspaceProjectId: review.task.workspaceProjectId,
    assigneeName: review.task.assigneeEmployee?.displayName ?? 'Unassigned',
    description: review.task.description,
    taskStatus: review.task.status,
    startDate: review.task.startDate?.toISOString() ?? null,
    dueDate: review.task.dueDate?.toISOString() ?? null,
    submittedAt: review.submittedAt.toISOString(),
    resolvedAt: review.resolvedAt?.toISOString() ?? null,
    status: review.status,
    submissionNote: review.submissionNote,
    hasUnreadConversation: review.comments.length > 0,
    reviewerName: displayNameFor(review.reviewerMembershipId),
    submittedByName: displayNameFor(review.submittedByMembershipId)
  }));
};

export const submitWorkTaskForReview = async (taskId: string, input: unknown, ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  if (task.assigneeMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('Only the task assignee can send this task for review');
  }
  if (!task.workspaceProjectId) throw new ValidationError('A workspace project is required for task review');
  if (task.status === 'awaiting_review') throw new ConflictError('This task is already awaiting review');
  if (task.status === 'completed' || task.status === 'cancelled') throw new ConflictError('Completed or cancelled tasks cannot be sent for review');

  const parsed = submitTaskReviewSchema.parse(input);
  const reviewers = await getProjectReviewers(ctx.tenantId, task.workspaceProjectId);
  const reviewer = reviewers.find((employee) => employee.id === parsed.reviewerEmployeeId);
  const reviewerMembershipId = reviewer?.membershipId;
  if (!reviewer || !reviewerMembershipId || reviewer.id === actorEmployee.id || reviewer.id === task.assigneeEmployeeId) {
    throw new ValidationError('Choose another active member of this project as reviewer');
  }

  const review = await prisma.$transaction(async (tx) => {
    const latest = await tx.workTaskReview.aggregate({ where: { taskId: task.id }, _max: { cycleNumber: true } });
    const next = await tx.workTask.update({ where: { id: task.id }, data: { status: 'awaiting_review', completedAt: null } });
    const created = await tx.workTaskReview.create({ data: {
      tenantId: ctx.tenantId, taskId: task.id, cycleNumber: (latest._max.cycleNumber ?? 0) + 1,
      reviewerEmployeeId: reviewer.id, reviewerMembershipId,
      submittedByEmployeeId: actorEmployee.id, submittedByMembershipId: ctx.membershipId,
      submissionNote: parsed.submissionNote?.trim() || null
    } });
    await createActivityEvent({ tenantId: ctx.tenantId, categoryId: task.categoryId, taskId: task.id, actorMembershipId: ctx.membershipId, actorEmployeeId: actorEmployee.id, entityType: 'task', entityId: task.id, eventType: 'work_task_review_submitted', workspaceProjectId: task.workspaceProjectId, metadata: { reviewId: created.id, reviewerEmployeeId: reviewer.id, fromStatus: task.status, toStatus: next.status } }, tx);
    return created;
  });
  await notifyEvent({ tenantId: ctx.tenantId, eventType: 'work_management.task.review_requested', actorMembershipId: ctx.membershipId, recipientMembershipIds: [reviewerMembershipId], recipientEmployeeIds: [reviewer.id], entityType: 'work_task_review', entityId: review.id, title: 'Task needs your review', message: `${task.title} was sent to you for review.`, actionUrl: `/ess/work-management?taskId=${encodeURIComponent(task.id)}`, metadata: { taskId: task.id, reviewId: review.id } });
  return { review };
};

export const addWorkTaskReviewComment = async (taskId: string, reviewId: string, input: unknown, ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const review = await prisma.workTaskReview.findFirst({ where: { id: reviewId, taskId: task.id, tenantId: ctx.tenantId, status: 'open' } });
  if (!review) throw new NotFoundError('Open task review', reviewId);
  const isParticipant = [task.createdByMembershipId, task.assigneeMembershipId, review.reviewerMembershipId].includes(ctx.membershipId);
  if (!isParticipant && ctx.role !== 'tenant_admin') throw new ForbiddenError('Only review participants can comment');
  const parsed = reviewCommentSchema.parse(input);
  const comment = await prisma.workTaskReviewComment.create({ data: { tenantId: ctx.tenantId, reviewId: review.id, authorEmployeeId: actorEmployee.id, authorMembershipId: ctx.membershipId, body: parsed.body } });
  const recipients = [task.createdByMembershipId, task.assigneeMembershipId, review.reviewerMembershipId]
    .filter((id): id is string => Boolean(id && id !== ctx.membershipId));
  if (recipients.length) await notifyEvent({ tenantId: ctx.tenantId, eventType: 'work_management.task.review_comment', actorMembershipId: ctx.membershipId, recipientMembershipIds: recipients, entityType: 'work_task_review', entityId: review.id, title: 'New review comment', message: `${task.title} has a new review comment.`, actionUrl: `/ess/work-management?taskId=${encodeURIComponent(task.id)}`, metadata: { taskId: task.id, reviewId: review.id } });
  return { comment: { id: comment.id, body: comment.body, createdAt: comment.createdAt.toISOString() } };
};

export const decideWorkTaskReview = async (taskId: string, reviewId: string, decision: 'approved' | 'changes_requested', input: unknown, ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const review = await prisma.workTaskReview.findFirst({ where: { id: reviewId, taskId: task.id, tenantId: ctx.tenantId, status: 'open' } });
  if (!review) throw new NotFoundError('Open task review', reviewId);
  if (review.reviewerMembershipId !== ctx.membershipId) throw new ForbiddenError('Only the selected reviewer can make this decision');
  const parsed = reviewDecisionSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    await tx.workTaskReview.update({ where: { id: review.id }, data: { status: decision, decisionNote: parsed.decisionNote?.trim() || null, resolvedAt: new Date() } });
    // Review approval confirms the review only. The assignee must explicitly complete the task.
    await tx.workTask.update({ where: { id: task.id }, data: { status: 'in_progress', completedAt: null } });
    await createActivityEvent({ tenantId: ctx.tenantId, categoryId: task.categoryId, taskId: task.id, actorMembershipId: ctx.membershipId, actorEmployeeId: actorEmployee.id, entityType: 'task', entityId: task.id, eventType: `work_task_review_${decision}`, workspaceProjectId: task.workspaceProjectId, metadata: { reviewId: review.id } }, tx);
  });
  const recipients = [task.createdByMembershipId, task.assigneeMembershipId]
    .filter((id): id is string => Boolean(id && id !== ctx.membershipId));
  if (recipients.length) await notifyEvent({ tenantId: ctx.tenantId, eventType: `work_management.task.review_${decision}`, actorMembershipId: ctx.membershipId, recipientMembershipIds: recipients, entityType: 'work_task_review', entityId: review.id, title: decision === 'approved' ? 'Task review approved' : 'Changes requested', message: `${task.title} was ${decision === 'approved' ? 'approved' : 'returned for changes'}.`, actionUrl: `/ess/work-management?taskId=${encodeURIComponent(task.id)}`, metadata: { taskId: task.id, reviewId: review.id } });
  return { success: true };
};

export const getWorkManagementWorkspaceData = async (ctx: WorkContext, input: unknown = {}) => {
  const parsedPagination = workspaceTaskPaginationSchema.parse(input);
  const actorEmployee = await getActorEmployee(ctx);
  const tenantSettings = await getTenantSettings(ctx.tenantId, ctx);
  const timeZone = tenantSettings.defaultTimezone;
  const projectScope = ctx.role === 'tenant_admin'
    ? {}
    : { OR: [{ managerEmployeeId: actorEmployee.id }, { members: { some: { employeeId: actorEmployee.id, removedAt: null } } }, { workTasks: { some: { assigneeEmployeeId: actorEmployee.id, archivedAt: null } } }] };
  const [categories, myTasks, archivedTasks, timeLoggedTasks, teamTasks, bucketTasks, workspaceProjects, reviewInbox, submittedReviews] = await Promise.all([
    listVisibleCategories(ctx, actorEmployee),
    listTasksInternal(ctx, actorEmployee, {
      view: 'my',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    }, timeZone, { page: parsedPagination.taskPage, pageSize: parsedPagination.taskPageSize }),
    listTasksInternal(ctx, actorEmployee, {
      view: 'my',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: true,
      activeFirst: false
    }, timeZone, { page: parsedPagination.taskPage, pageSize: parsedPagination.taskPageSize }),
    listTimeLoggedTasks(ctx, {
      page: parsedPagination.timeLogPage,
      pageSize: parsedPagination.timeLogPageSize
    }, timeZone),
    actorEmployee.directReports.length
      ? listTasksInternal(ctx, actorEmployee, {
      view: 'team',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    }, timeZone)
      : Promise.resolve([]),
    listTasksInternal(ctx, actorEmployee, {
      view: 'my',
      taskType: WorkTaskType.bucket,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    }, timeZone),
    prisma.workspaceProject.findMany({
      where: { tenantId: ctx.tenantId, ...projectScope },
      select: {
        id: true,
        projectCode: true,
        name: true,
        managerEmployeeId: true,
        client: {
          select: {
            id: true,
            clientCode: true,
            displayName: true
          }
        },
        members: {
          where: {
            removedAt: null,
            employee: { employmentStatus: 'active', membershipId: { not: null } }
          },
          select: {
            employeeId: true,
            isDefaultMember: true,
            employee: { select: { id: true, displayName: true, email: true } }
          },
          orderBy: { employee: { displayName: 'asc' } }
        },
        workCategories: {
          where: { archivedAt: null },
          select: { id: true, name: true, categoryColor: true },
          orderBy: { name: 'asc' }
        }
      },
      orderBy: { name: 'asc' }
    }),
    listReviewsForActor(ctx, 'received'),
    listReviewsForActor(ctx, 'sent')
  ]);

  const myTaskWhere = buildTaskWhere(ctx.tenantId, actorEmployee, {
    view: 'my',
    taskType: WorkTaskType.normal,
    dueState: 'all',
    includeArchived: false,
    activeFirst: true
  }, timeZone);
  const archivedTaskWhere = buildTaskWhere(ctx.tenantId, actorEmployee, {
    view: 'my',
    taskType: WorkTaskType.normal,
    dueState: 'all',
    includeArchived: true,
    activeFirst: false
  }, timeZone);
  const today = startOfTodayInTimeZone(timeZone);
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const dayAfterTomorrow = new Date(tomorrow);
  dayAfterTomorrow.setUTCDate(dayAfterTomorrow.getUTCDate() + 1);

  const [
    myTaskTotal,
    archivedTaskTotal,
    taskStatusCounts,
    dueTodayOrOverdue,
    urgentAndHigh
  ] = await Promise.all([
    prisma.workTask.count({ where: myTaskWhere }),
    prisma.workTask.count({ where: archivedTaskWhere }),
    prisma.workTask.groupBy({
      by: ['status'],
      where: myTaskWhere,
      _count: { _all: true }
    }),
    prisma.workTask.count({
      where: {
        AND: [
          myTaskWhere,
          { status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } },
          {
            OR: [
              { dueDate: { lt: today } },
              { startDate: { lt: tomorrow }, dueDate: { gte: today } },
              { startDate: { gte: today, lt: tomorrow }, dueDate: null },
              { startDate: null, dueDate: { gte: today, lt: tomorrow } }
            ]
          }
        ]
      }
    }),
    prisma.workTask.count({
      where: {
        AND: [
          myTaskWhere,
          { status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } },
          { priority: { in: [WorkTaskPriority.urgent, WorkTaskPriority.high] } },
          { dueDate: { gte: today, lt: dayAfterTomorrow } }
        ]
      }
    })
  ]);
  const statusCount = (status: WorkTaskStatus) =>
    taskStatusCounts.find((item) => item.status === status)?._count._all ?? 0;

  return {
    timeZone,
    currentEmployee: {
      id: actorEmployee.id,
      displayName: actorEmployee.displayName,
      email: actorEmployee.email,
      isManager: actorEmployee.directReports.length > 0,
      directReportsCount: actorEmployee.directReports.length
    },
    categories,
    myTasks,
    archivedTasks,
    taskPagination: {
      my: {
        page: parsedPagination.taskPage,
        pageSize: parsedPagination.taskPageSize,
        total: myTaskTotal,
        totalPages: Math.max(1, Math.ceil(myTaskTotal / parsedPagination.taskPageSize))
      },
      archived: {
        page: parsedPagination.taskPage,
        pageSize: parsedPagination.taskPageSize,
        total: archivedTaskTotal,
        totalPages: Math.max(1, Math.ceil(archivedTaskTotal / parsedPagination.taskPageSize))
      }
    },
    taskStats: {
      dueTodayOrOverdue,
      urgentAndHigh,
      activeWork: statusCount(WorkTaskStatus.pending) + statusCount(WorkTaskStatus.in_progress),
      holdTasks: statusCount(WorkTaskStatus.on_hold),
      reviewPending: statusCount(WorkTaskStatus.awaiting_review),
      completedTasks: statusCount(WorkTaskStatus.completed),
      totalCategories: categories.length
    },
    timeLoggedTasks: timeLoggedTasks.tasks,
    timeLoggedTasksPagination: timeLoggedTasks.pagination,
    teamTasks,
    bucketTasks,
    pendingReviews: reviewInbox.filter((review) => review.status === 'open'),
    reviewInbox,
    submittedReviews,
    assignableEmployees: getAssignableEmployees(actorEmployee),
    workspaceProjects
  };
};

const teamWorkspaceInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(10).max(10000).default(25),
  projectIds: z.array(z.string().min(1)).default([]),
  categoryIds: z.array(z.string().min(1)).default([]),
  assigneeEmployeeIds: z.array(z.string().min(1)).default([]),
  timeLogEmployeeIds: z.array(z.string().min(1)).default([]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().trim().max(200).optional(),
  filterMode: z.enum(['work_log', 'work_date']).default('work_log'),
  quickFilter: z.enum(['all', 'hold']).default('all'),
  includeCurrentTeamTasksForActivity: z.boolean().default(false)
});

export const getWorkManagementTeamData = async (ctx: WorkContext, input: unknown = {}) => {
  const actorEmployee = await getActorEmployee(ctx);
  const parsedInput = teamWorkspaceInputSchema.parse(input);
  const timeZone = (await getTenantSettings(ctx.tenantId, ctx)).defaultTimezone;
  if (actorEmployee.directReports.length === 0) {
    throw new ForbiddenError('Reporting manager access is required for the team view');
  }

  const activeDirectReportIds = actorEmployee.directReports
    .filter((employee) => Boolean(employee.membershipId) && isActiveEmploymentStatus(employee.employmentStatus))
    .map((employee) => employee.id);

  const [categories, teamTasks, bucketTasks, reporteeProjects] = await Promise.all([
    listVisibleCategories(ctx, actorEmployee),
    listTasksInternal(ctx, actorEmployee, {
      view: 'team',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    }, timeZone),
    listTasksInternal(ctx, actorEmployee, {
      view: 'team',
      taskType: WorkTaskType.bucket,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    }, timeZone),
    activeDirectReportIds.length > 0
      ? prisma.workspaceProject.findMany({
          where: {
            tenantId: ctx.tenantId,
            archivedAt: null,
            OR: [
              {
                members: {
                  some: {
                    employeeId: { in: activeDirectReportIds },
                    removedAt: null
                  }
                }
              },
              {
                workTasks: {
                  some: {
                    archivedAt: null,
                    OR: [
                      { assigneeEmployeeId: { in: activeDirectReportIds } },
                      { timeLogs: { some: { employeeId: { in: activeDirectReportIds } } } }
                    ]
                  }
                }
              }
            ]
          },
          select: { id: true }
        })
      : []
  ]);
  const requestedTimeLogEmployeeIds = parsedInput.timeLogEmployeeIds.length > 0
    ? parsedInput.timeLogEmployeeIds.filter((employeeId) => activeDirectReportIds.includes(employeeId))
    : activeDirectReportIds;
  const workLogStartDate = parsedInput.workLogStartDate ?? parsedInput.workLogDate;
  const workLogEndDate = parsedInput.workLogEndDate ?? parsedInput.workLogDate ?? workLogStartDate;
  const hasWorkLogCriteria = Boolean(
    workLogStartDate || workLogEndDate || parsedInput.timeLogEmployeeIds.length > 0
  );
  const isWorkLogMode = parsedInput.filterMode === 'work_log';
  const historicalLogTasks = isWorkLogMode && requestedTimeLogEmployeeIds.length > 0
    ? await prisma.workTask.findMany({
        where: {
          tenantId: ctx.tenantId,
          archivedAt: null,
          timeLogs: {
            some: {
              employeeId: { in: requestedTimeLogEmployeeIds },
              ...(workLogStartDate || workLogEndDate
                ? {
                    logDate: {
                      ...(workLogStartDate ? { gte: dateRangeForKey(workLogStartDate).gte } : {}),
                      ...(workLogEndDate ? { lt: dateRangeForKey(workLogEndDate).lt } : {})
                    }
                  }
                : {})
            }
          }
        },
        include: workTaskInclude,
        orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }]
      })
    : [];
  const historicalLogTaskSummaries = await Promise.all(historicalLogTasks.map(async (task) => {
    const permissions = computeTaskPermissions(task, {
      membershipId: ctx.membershipId,
      employeeId: actorEmployee.id,
      directReportIds: actorEmployee.directReports.map((employee) => employee.id),
      isTenantAdmin: ctx.role === 'tenant_admin'
    });
    const isProjectManager = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
    return summarizeTask(task, {
      ...permissions,
      canEdit: permissions.canEdit || isProjectManager,
      canReassign: permissions.canReassign || isProjectManager
    }, formatDateKeyInTimeZone(new Date(), timeZone));
  }));
  const candidateTasks = isWorkLogMode
    ? [
        ...historicalLogTaskSummaries,
        ...(!hasWorkLogCriteria || parsedInput.includeCurrentTeamTasksForActivity
          ? [...teamTasks, ...bucketTasks]
          : [])
      ]
    : [...teamTasks, ...bucketTasks];
  const allTeamTasks = Array.from(new Map(candidateTasks.map((task) => [task.id, task])).values());
  const filteredTeamTasks = allTeamTasks.filter((task) => {
    if (parsedInput.search && !task.title.toLocaleLowerCase().includes(parsedInput.search.toLocaleLowerCase())) return false;
    if (parsedInput.projectIds.length > 0 && (!task.workspaceProjectId || !parsedInput.projectIds.includes(task.workspaceProjectId))) return false;
    if (parsedInput.categoryIds.length > 0 && (!task.category?.id || !parsedInput.categoryIds.includes(task.category.id))) return false;
    if (parsedInput.assigneeEmployeeIds.length > 0 && !parsedInput.assigneeEmployeeIds.includes(task.assignee.employeeId)) return false;
    if (isWorkLogMode && hasWorkLogCriteria && !parsedInput.includeCurrentTeamTasksForActivity) {
      const hasMatchingTimeLog = task.workLogEntries.some((entry) => {
        const logDate = entry.logDate.slice(0, 10);
        return (
          (!workLogStartDate || logDate >= workLogStartDate) &&
          (!workLogEndDate || logDate <= workLogEndDate) &&
          (parsedInput.timeLogEmployeeIds.length === 0 || parsedInput.timeLogEmployeeIds.includes(entry.employeeId))
        );
      });
      if (!hasMatchingTimeLog) return false;
    }
    if (parsedInput.startDate || parsedInput.endDate) {
      const taskStart = task.startDate?.slice(0, 10) ?? task.dueDate?.slice(0, 10) ?? null;
      const taskEnd = task.dueDate?.slice(0, 10) ?? task.startDate?.slice(0, 10) ?? null;
      if (!taskStart && !taskEnd) return false;
      if (parsedInput.startDate && (taskEnd ?? taskStart)! < parsedInput.startDate) return false;
      if (parsedInput.endDate && (taskStart ?? taskEnd)! > parsedInput.endDate) return false;
    }
    if (parsedInput.quickFilter === 'hold' && task.status !== WorkTaskStatus.on_hold) return false;
    return true;
  });
  const projectIds = mergeManagerTeamProjectIds(
    categories.map((category) => category.workspaceProjectId),
    reporteeProjects.map((project) => project.id)
  );
  const workspaceProjects = projectIds.length
    ? await prisma.workspaceProject.findMany({
        where: { tenantId: ctx.tenantId, archivedAt: null, id: { in: projectIds } },
        select: {
          id: true,
          projectCode: true,
          name: true,
          managerEmployeeId: true,
          client: {
            select: { id: true, clientCode: true, displayName: true }
          },
          members: {
            where: { removedAt: null },
            select: { employeeId: true }
          },
          workCategories: {
            where: { archivedAt: null },
            select: { id: true, name: true },
            orderBy: { name: 'asc' }
          }
        },
        orderBy: { name: 'asc' }
      })
    : [];

  const directReports = actorEmployee.directReports
    .filter(
      (employee) =>
        Boolean(employee.membershipId) && isActiveEmploymentStatus(employee.employmentStatus)
    )
    .map((employee) => ({
      id: employee.id,
      membershipId: employee.membershipId,
      displayName: employee.displayName,
      email: employee.email
    }))
    .filter(
      (employee): employee is { id: string; membershipId: string; displayName: string; email: string } =>
        Boolean(employee.membershipId)
    );
  const teamSummaryInput = {
    ...parsedInput,
    timeLogEmployeeIds: parsedInput.timeLogEmployeeIds.length > 0
      ? requestedTimeLogEmployeeIds
      : []
  };
  const teamKpiTasks = filteredTeamTasks.map((task) =>
    applyEmployeeTimeLogSummary(task, teamSummaryInput, formatDateKeyInTimeZone(new Date(), timeZone))
  );
  const pagedTeamKpiTasks = teamKpiTasks.slice(
    (parsedInput.page - 1) * parsedInput.pageSize,
    parsedInput.page * parsedInput.pageSize
  );
  const teamKpiEmployees = new Set(
    filteredTeamTasks.map((task) => task.assignee.employeeId).filter(Boolean)
  );

  return {
    currentEmployee: {
      id: actorEmployee.id,
      displayName: actorEmployee.displayName,
      email: actorEmployee.email,
      isManager: true,
      directReportsCount: actorEmployee.directReports.length
    },
    categories,
    teamTasks: pagedTeamKpiTasks,
    workspaceProjects,
    directReports,
    assignableEmployees: getDirectReportAssignableEmployees(actorEmployee),
    employees: directReports,
    filterEmployees: directReports,
    assigneeFilterEmployees: directReports,
    timeLogFilterEmployees: directReports,
    tasks: pagedTeamKpiTasks,
    taskMeta: {
      page: parsedInput.page,
      pageSize: parsedInput.pageSize,
      total: filteredTeamTasks.length,
      totalPages: Math.max(1, Math.ceil(filteredTeamTasks.length / parsedInput.pageSize))
    },
    holdTaskCount: filteredTeamTasks.filter((task) => task.status === WorkTaskStatus.on_hold).length,
    taskKpis: {
      open: filteredTeamTasks.filter((task) => task.status !== WorkTaskStatus.completed).length,
      completed: filteredTeamTasks.filter((task) => task.status === WorkTaskStatus.completed).length,
      employees: teamKpiEmployees.size,
      timeLoggedMinutes: teamKpiTasks.reduce((total, task) => total + task.totalTimeLoggedMinutes, 0)
    }
  };
};

type TaskSummary = ReturnType<typeof summarizeTask>;

const applyEmployeeTimeLogSummary = (
  summary: TaskSummary,
  input: {
    assigneeEmployeeIds: string[];
    timeLogEmployeeIds: string[];
    workLogDate?: string;
    workLogStartDate?: string;
    workLogEndDate?: string;
  },
  todayKey = startOfTodayUtc().toISOString().slice(0, 10)
) => {
  const workLogStartDate = input.workLogStartDate ?? input.workLogDate;
  const workLogEndDate = input.workLogEndDate ?? input.workLogDate ?? workLogStartDate;
  const employeeIds = input.timeLogEmployeeIds.length > 0
    ? input.timeLogEmployeeIds
    : input.assigneeEmployeeIds.length > 0
      ? [summary.assignee.employeeId]
      : [];
  const filteredEntries = summary.workLogEntries.filter((entry) => {
    const dateKey = entry.logDate.slice(0, 10);
    return (
      (employeeIds.length === 0 || employeeIds.includes(entry.employeeId)) &&
      (!workLogStartDate || dateKey >= workLogStartDate) &&
      (!workLogEndDate || dateKey <= workLogEndDate)
    );
  });

  if (employeeIds.length === 0 && !workLogStartDate && !workLogEndDate) return summary;

  return {
    ...summary,
    totalTimeLoggedMinutes: filteredEntries.reduce((total, entry) => total + entry.minutesSpent, 0),
    workedTodayMinutes: filteredEntries.reduce(
      (total, entry) => entry.logDate.slice(0, 10) === todayKey ? total + entry.minutesSpent : total,
      0
    )
  };
};

const tenantListTasksSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(10).max(100).default(25),
  search: z.string().trim().optional(),
  titleSearch: z.string().trim().optional(),
  categoryIds: z.array(z.string().min(1)).default([]),
  clientIds: z.array(z.string().min(1)).default([]),
  projectIds: z.array(z.string().min(1)).default([]),
  statuses: z.array(z.nativeEnum(WorkTaskStatus)).default([]),
  priorities: z.array(z.nativeEnum(WorkTaskPriority)).default([]),
  assigneeEmployeeIds: z.array(z.string().min(1)).default([]),
  timeLogEmployeeIds: z.array(z.string().min(1)).default([]),
  taskTypes: z.array(z.nativeEnum(WorkTaskType)).default([]),
  emptyFilters: z.array(z.enum(['assignee', 'category', 'project', 'status', 'priority', 'taskType'])).default([]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  workLogEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  quickFilter: z.enum(['all', 'active', 'hold', 'overdue', 'today', 'awaiting_review', 'completed', 'time_logged_today']).default('all'),
  dueState: z.enum(['all', 'today', 'overdue', 'upcoming', 'none']).default('all')
});

const dateRangeForKey = (dateKey: string) => {
  const start = new Date(`${dateKey}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { gte: start, lt: end };
};

const buildTenantTaskWhere = (
  tenantId: string,
  input: z.infer<typeof tenantListTasksSchema>
): Prisma.WorkTaskWhereInput => {
  const where: Prisma.WorkTaskWhereInput = {
    tenantId,
    archivedAt: null
  };
  const addCondition = (condition: Prisma.WorkTaskWhereInput) => {
    const conditions = Array.isArray(where.AND) ? where.AND : [];
    where.AND = [...conditions, condition];
  };

  if (input.emptyFilters.length > 0) {
    where.id = '__no_matching_tenant_filter__';
  }

  if (input.search?.trim()) {
    where.OR = [
      {
        title: {
          contains: input.search.trim(),
          mode: 'insensitive'
        }
      },
      {
        category: {
          name: {
            contains: input.search.trim(),
            mode: 'insensitive'
          }
        }
      },
      {
        assigneeEmployee: {
          displayName: {
            contains: input.search.trim(),
            mode: 'insensitive'
          }
        }
      }
    ];
  }

  if (input.titleSearch?.trim()) {
    addCondition({
      title: {
        contains: input.titleSearch.trim(),
        mode: 'insensitive'
      }
    });
  }

  if (input.categoryIds.length > 0) {
    where.categoryId = { in: input.categoryIds };
  }

  if (input.projectIds.length > 0) {
    where.workspaceProjectId = { in: input.projectIds };
  }

  if (input.clientIds.length > 0) {
    where.workspaceProject = {
      clientId: { in: input.clientIds }
    };
  }

  if (input.statuses.length > 0) {
    where.status = { in: input.statuses };
  }

  if (input.priorities.length > 0) {
    where.priority = { in: input.priorities };
  }

  if (input.assigneeEmployeeIds.length > 0) {
    where.assigneeEmployeeId = { in: input.assigneeEmployeeIds };
  }

  if (input.taskTypes.length > 0) {
    where.taskType = { in: input.taskTypes };
  }

  if (input.startDate) {
    const startRange = dateRangeForKey(input.startDate);
    addCondition({
      OR: [
        { dueDate: { gte: startRange.gte } },
        { dueDate: null, startDate: { gte: startRange.gte } }
      ]
    });
  }

  if (input.endDate) {
    const endRange = dateRangeForKey(input.endDate);
    addCondition({
      OR: [
        { startDate: { lt: endRange.lt } },
        { startDate: null, dueDate: { lt: endRange.lt } }
      ]
    });
  }

  const workLogStartDate = input.workLogStartDate ?? input.workLogDate;
  const workLogEndDate = input.workLogEndDate ?? input.workLogDate ?? workLogStartDate;
  if (workLogStartDate || workLogEndDate || input.timeLogEmployeeIds.length > 0) {
    const start = workLogStartDate ? dateRangeForKey(workLogStartDate).gte : undefined;
    const end = workLogEndDate ? dateRangeForKey(workLogEndDate).lt : undefined;
    where.timeLogs = {
      some: {
        ...(start || end ? { logDate: { ...(start ? { gte: start } : {}), ...(end ? { lt: end } : {}) } } : {}),
        ...(input.timeLogEmployeeIds.length > 0
          ? { employeeId: { in: input.timeLogEmployeeIds } }
          : {})
      }
    };
  }

  const today = startOfTodayUtc();
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (input.quickFilter === 'active') {
    addCondition({ status: { in: [WorkTaskStatus.pending, WorkTaskStatus.in_progress, WorkTaskStatus.awaiting_review, WorkTaskStatus.on_hold] } });
  }
  if (input.quickFilter === 'hold') {
    addCondition({ status: WorkTaskStatus.on_hold });
  }
  if (input.quickFilter === 'overdue') {
    addCondition({ dueDate: { lt: today } });
    addCondition({ status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } });
  }
  if (input.quickFilter === 'today') {
    addCondition({ dueDate: { gte: today, lt: tomorrow } });
    addCondition({ status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } });
  }
  if (input.quickFilter === 'awaiting_review') {
    addCondition({ status: WorkTaskStatus.awaiting_review });
  }
  if (input.quickFilter === 'completed') {
    addCondition({ status: WorkTaskStatus.completed });
  }
  if (input.quickFilter === 'time_logged_today') {
    addCondition({ timeLogs: { some: { logDate: { gte: today, lt: tomorrow } } } });
  }
  if (input.dueState === 'today') {
    addCondition({ dueDate: {
      gte: today,
      lt: tomorrow
    } });
  }

  if (input.dueState === 'overdue') {
    addCondition({ dueDate: {
      lt: today
    } });
    addCondition({ status: { notIn: [WorkTaskStatus.completed, WorkTaskStatus.cancelled] } });
  }

  if (input.dueState === 'upcoming') {
    addCondition({ dueDate: {
      gte: today
    } });
  }

  if (input.dueState === 'none') {
    addCondition({ dueDate: null });
  }

  return where;
};

const listAllTasks = async (
  ctx: WorkContext,
  input: z.infer<typeof tenantListTasksSchema>
) => {
  const tasks = await prisma.workTask.findMany({
    where: buildTenantTaskWhere(ctx.tenantId, input),
    include: workTaskInclude,
    orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
    skip: (input.page - 1) * input.pageSize,
    take: input.pageSize
  });

  return tasks.map((task) => applyEmployeeTimeLogSummary(
    summarizeTask(task, computeTaskPermissions(task, actorPermissionInput(ctx, null))),
    input
  ));
};

const listAllCategories = async (ctx: WorkContext) => {
  const categories = await prisma.workCategory.findMany({
    where: {
      tenantId: ctx.tenantId,
      archivedAt: null
    },
    include: workCategoryInclude,
    orderBy: [{ name: 'asc' }]
  });

  return categories.map((category) =>
    summarizeCategory(category, {
      canEdit: true,
      canArchive: true,
      canCreateTask: true
    })
  );
};

const listTenantFilterEmployees = async (
  ctx: WorkContext,
  input: z.infer<typeof tenantListTasksSchema>,
  mode: 'assignee' | 'time_log'
) => {
  const employees = await getTenantAssignableEmployees(ctx);
  if (input.emptyFilters.includes('project') || input.emptyFilters.includes('category')) {
    return [];
  }

  const taskScope = {
    tenantId: ctx.tenantId,
    archivedAt: null,
    ...(input.projectIds.length > 0 ? { workspaceProjectId: { in: input.projectIds } } : {}),
    ...(input.categoryIds.length > 0 ? { categoryId: { in: input.categoryIds } } : {})
  } satisfies Prisma.WorkTaskWhereInput;
  if (mode === 'time_log') {
    return getTenantActiveEmployeesForFilter(ctx);
  }

  const tasks = await prisma.workTask.findMany({
    where: taskScope,
    select: { assigneeEmployeeId: true }
  });
  const scopedEmployeeIds = new Set(tasks.map((task) => task.assigneeEmployeeId).filter((id): id is string => Boolean(id)));
  return employees.filter((employee) => scopedEmployeeIds.has(employee.id));
};

export const getWorkManagementTenantData = async (ctx: WorkContext, input: unknown = {}) => {
  assertTenantAdmin(ctx);
  const parsedInput = tenantListTasksSchema.parse(input);

  const taskWhere = buildTenantTaskWhere(ctx.tenantId, parsedInput);
  const holdFilterInput = { ...parsedInput, quickFilter: 'hold' as const, dueState: 'all' as const };
  const workLogStartDate = parsedInput.workLogStartDate ?? parsedInput.workLogDate;
  const workLogEndDate = parsedInput.workLogEndDate ?? parsedInput.workLogDate ?? workLogStartDate;
  const workLogStart = workLogStartDate ? dateRangeForKey(workLogStartDate).gte : undefined;
  const workLogEnd = workLogEndDate ? dateRangeForKey(workLogEndDate).lt : undefined;
  const loggedEmployeeIds = parsedInput.timeLogEmployeeIds.length > 0
    ? parsedInput.timeLogEmployeeIds
    : parsedInput.assigneeEmployeeIds;
  const [
    categories,
    tasks,
    totalTasks,
    holdTaskCount,
    employees,
    assigneeFilterEmployees,
    timeLogFilterEmployees,
    workspaceProjects,
    statusCounts,
    assigneeGroups,
    loggedTime
  ] = await Promise.all([
    listAllCategories(ctx),
    listAllTasks(ctx, parsedInput),
    prisma.workTask.count({ where: taskWhere }),
    prisma.workTask.count({ where: buildTenantTaskWhere(ctx.tenantId, holdFilterInput) }),
    getTenantAssignableEmployees(ctx),
    listTenantFilterEmployees(ctx, parsedInput, 'assignee'),
    listTenantFilterEmployees(ctx, parsedInput, 'time_log'),
    prisma.workspaceProject.findMany({
      where: { tenantId: ctx.tenantId },
      select: {
        id: true,
        projectCode: true,
        name: true,
        managerEmployeeId: true,
        client: {
          select: {
            id: true,
            clientCode: true,
            displayName: true
          }
        },
        members: {
          where: { removedAt: null },
          select: { employeeId: true }
        },
        workCategories: {
          where: { archivedAt: null },
          select: { id: true, name: true, categoryColor: true },
          orderBy: { name: 'asc' }
        }
      },
      orderBy: { name: 'asc' }
    }),
    prisma.workTask.groupBy({
      by: ['status'],
      where: taskWhere,
      _count: { _all: true }
    }),
    prisma.workTask.findMany({
      where: taskWhere,
      select: { assigneeEmployeeId: true },
      distinct: ['assigneeEmployeeId']
    }),
    prisma.workTimeLog.aggregate({
      where: {
        tenantId: ctx.tenantId,
        task: taskWhere,
        ...(workLogStart || workLogEnd
          ? { logDate: { ...(workLogStart ? { gte: workLogStart } : {}), ...(workLogEnd ? { lt: workLogEnd } : {}) } }
          : {}),
        ...(loggedEmployeeIds.length > 0
          ? { employeeId: { in: loggedEmployeeIds } }
          : {})
      },
      _sum: { minutesSpent: true }
    })
  ]);

  const completedCount = statusCounts.find((item) => item.status === WorkTaskStatus.completed)?._count._all ?? 0;

  return {
    categories,
    tasks,
    employees,
    filterEmployees: parsedInput.timeLogEmployeeIds.length > 0 || parsedInput.workLogDate || parsedInput.workLogStartDate || parsedInput.workLogEndDate
      ? timeLogFilterEmployees
      : assigneeFilterEmployees,
    assigneeFilterEmployees,
    timeLogFilterEmployees,
    assignableEmployees: employees,
    taskMeta: { page: parsedInput.page, pageSize: parsedInput.pageSize, total: totalTasks, totalPages: Math.max(1, Math.ceil(totalTasks / parsedInput.pageSize)) },
    holdTaskCount,
    taskKpis: {
      open: totalTasks - completedCount,
      completed: completedCount,
      employees: assigneeGroups.filter((item) => item.assigneeEmployeeId !== null).length,
      timeLoggedMinutes: loggedTime._sum.minutesSpent ?? 0
    },
    workspaceProjects
  };
};

const teamActivitySchema = z.object({
  workLogDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  search: z.string().trim().max(200).optional(),
  projectIds: z.array(z.string().min(1)).default([])
});

export const getWorkManagementTenantTeamActivityData = async (
  ctx: WorkContext,
  input: unknown,
  options: { selfOnly?: boolean } = {}
) => {
  if (!options.selfOnly) {
    assertTenantAdmin(ctx);
  }
  const parsedInput = teamActivitySchema.parse(input);
  const workLogRange = dateRangeForKey(parsedInput.workLogDate);
  const actorEmployee = options.selfOnly ? await getActorEmployee(ctx) : null;
  const taskWhere: Prisma.WorkTaskWhereInput = {
    tenantId: ctx.tenantId,
    archivedAt: null,
    ...(parsedInput.projectIds.length > 0
      ? { workspaceProjectId: { in: parsedInput.projectIds } }
      : {}),
    ...(parsedInput.search
      ? { title: { contains: parsedInput.search, mode: 'insensitive' as const } }
      : {}),
    OR: options.selfOnly && actorEmployee
      ? [
          { assigneeEmployeeId: actorEmployee.id, completedAt: null },
          { assigneeEmployeeId: actorEmployee.id, completedAt: { gte: workLogRange.gte } },
          { timeLogs: { some: { employeeId: actorEmployee.id, logDate: workLogRange } } }
        ]
      : [
          { completedAt: null },
          { completedAt: { gte: workLogRange.gte } },
          { timeLogs: { some: { logDate: workLogRange } } }
        ]
  };

  const [tasks, employees, workspaceProjects] = await Promise.all([
    prisma.workTask.findMany({
      where: taskWhere,
      include: {
        ...workTaskInclude,
        timeLogs: {
          where: {
            logDate: workLogRange,
            ...(actorEmployee ? { employeeId: actorEmployee.id } : {})
          },
          select: { employeeId: true, minutesSpent: true, logDate: true }
        },
        reviews: {
          select: {
            id: true,
            cycleNumber: true,
            status: true,
            reviewerEmployeeId: true,
            reviewerMembershipId: true
          }
        }
      },
      orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }]
    }),
    actorEmployee
      ? Promise.resolve([{
          id: actorEmployee.id,
          membershipId: actorEmployee.membershipId ?? '',
          displayName: actorEmployee.displayName,
          email: actorEmployee.email
        }])
      : getTenantAssignableEmployees(ctx),
    prisma.workspaceProject.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(parsedInput.projectIds.length > 0 ? { id: { in: parsedInput.projectIds } } : {})
      },
      select: {
        id: true,
        projectCode: true,
        name: true,
        managerEmployeeId: true,
        client: { select: { id: true, clientCode: true, displayName: true } },
        members: { where: { removedAt: null }, select: { employeeId: true } },
        workCategories: {
          where: { archivedAt: null },
          select: { id: true, name: true, categoryColor: true },
          orderBy: { name: 'asc' }
        }
      },
      orderBy: { name: 'asc' }
    })
  ]);

  const taskLogTotals = tasks.length
    ? await prisma.workTimeLog.groupBy({
        by: ['taskId'],
        where: { tenantId: ctx.tenantId, taskId: { in: tasks.map((task) => task.id) } },
        _sum: { minutesSpent: true }
      })
    : [];
  const totalMinutesByTaskId = new Map(
    taskLogTotals.map((item) => [item.taskId, item._sum.minutesSpent ?? 0])
  );
  const historicalLoggerIds = Array.from(new Set(
    tasks.flatMap((task) => task.timeLogs.map((entry) => entry.employeeId))
  ));
  const historicalLoggers = historicalLoggerIds.length > 0
    ? await prisma.employee.findMany({
        where: {
          tenantId: ctx.tenantId,
          id: { in: historicalLoggerIds }
        },
        select: {
          id: true,
          membershipId: true,
          displayName: true,
          email: true
        }
      })
    : [];
  const activityEmployees = Array.from(new Map(
    [
      ...employees,
      ...historicalLoggers.map((employee) => ({
        id: employee.id,
        membershipId: employee.membershipId ?? '',
        displayName: employee.displayName,
        email: employee.email
      }))
    ].map((employee) => [employee.id, employee])
  ).values());

  return {
    employees: activityEmployees,
    workspaceProjects,
    tasks: tasks.map((task) => ({
      ...summarizeTask(task, computeTaskPermissions(task, actorPermissionInput(ctx, null)), parsedInput.workLogDate),
      totalTimeLoggedMinutes: totalMinutesByTaskId.get(task.id) ?? 0
    }))
  };
};

const teamActivitySummarySchema = z.object({
  workLogStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workLogEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  projectIds: z.array(z.string().min(1)).default([]),
  search: z.string().trim().max(200).optional(),
  employeeIds: z.array(z.string().min(1)).optional(),
  includeDetails: z.boolean().default(true),
  employeeId: z.string().min(1).optional()
}).superRefine((input, context) => {
  const start = new Date(`${input.workLogStartDate}T00:00:00.000Z`);
  const end = new Date(`${input.workLogEndDate}T00:00:00.000Z`);
  const isValidDate = (date: Date, value: string) =>
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;

  if (!isValidDate(start, input.workLogStartDate)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['workLogStartDate'], message: 'Invalid start date' });
  }
  if (!isValidDate(end, input.workLogEndDate)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['workLogEndDate'], message: 'Invalid end date' });
  }
  if (isValidDate(start, input.workLogStartDate) && isValidDate(end, input.workLogEndDate)) {
    const dayCount = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (dayCount < 1) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['workLogEndDate'], message: 'End date must be on or after start date' });
    } else if (dayCount > 366) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['workLogEndDate'], message: 'Date range cannot exceed 366 days' });
    }
  }
});

export const getWorkManagementTenantTeamActivitySummaryData = async (
  ctx: WorkContext,
  input: unknown,
  options: { allowReportingManagers?: boolean; selfOnly?: boolean } = {}
) => {
  if (!options.allowReportingManagers && !options.selfOnly) assertTenantAdmin(ctx);
  const parsedInput = teamActivitySummarySchema.parse(input);
  const start = dateRangeForKey(parsedInput.workLogStartDate).gte;
  const end = dateRangeForKey(parsedInput.workLogEndDate).lt;

  const actorEmployee = ctx.role === 'tenant_admin' ? null : await getActorEmployee(ctx);
  if (!options.selfOnly && actorEmployee && actorEmployee.directReports.length === 0) {
    throw new ForbiddenError('Reporting manager access is required for the team view');
  }
  const scopedEmployees = options.selfOnly && actorEmployee
    ? [{
        id: actorEmployee.id,
        membershipId: actorEmployee.membershipId ?? '',
        displayName: actorEmployee.displayName,
        email: actorEmployee.email
      }]
    : actorEmployee
    ? actorEmployee.directReports
        .filter((employee) => Boolean(employee.membershipId) && isActiveEmploymentStatus(employee.employmentStatus))
        .map((employee) => ({
          id: employee.id,
          membershipId: employee.membershipId!,
          displayName: employee.displayName,
          email: employee.email
        }))
    : await getTenantAssignableEmployees(ctx);
  const requestedEmployees = parsedInput.employeeId
    ? scopedEmployees.filter((employee) => employee.id === parsedInput.employeeId)
    : parsedInput.employeeIds !== undefined
      ? scopedEmployees.filter((employee) => parsedInput.employeeIds!.includes(employee.id))
      : scopedEmployees;
  const requestedEmployeeIds = requestedEmployees.map((employee) => employee.id);

  const [employees, workspaceProjects, logs] = await Promise.all([
    Promise.resolve(requestedEmployees),
    prisma.workspaceProject.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(parsedInput.projectIds.length > 0 ? { id: { in: parsedInput.projectIds } } : {})
      },
      select: {
        id: true,
        projectCode: true,
        name: true,
        managerEmployeeId: true,
        client: { select: { id: true, clientCode: true, displayName: true } },
        members: { where: { removedAt: null }, select: { employeeId: true } },
        workCategories: {
          where: { archivedAt: null },
          select: { id: true, name: true },
          orderBy: { name: 'asc' }
        }
      },
      orderBy: { name: 'asc' }
    }),
    prisma.workTimeLog.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(requestedEmployeeIds ? { employeeId: { in: requestedEmployeeIds } } : {}),
        logDate: { gte: start, lt: end },
        task: {
          archivedAt: null,
          ...(parsedInput.projectIds.length > 0
            ? { workspaceProjectId: { in: parsedInput.projectIds } }
            : {}),
          ...(parsedInput.search
            ? { title: { contains: parsedInput.search, mode: 'insensitive' as const } }
            : {})
        }
      },
      select: {
        employeeId: true,
        logDate: true,
        minutesSpent: true,
        task: { select: { workspaceProjectId: true } }
      },
      orderBy: { logDate: 'asc' }
    })
  ]);

  const summaries = new Map<string, {
    employeeId: string;
    date: string;
    totalMinutes: number;
    logCount: number;
    projectMinutes: Record<string, number>;
  }>();
  const totalsByEmployeeId = new Map(employees.map((employee) => [employee.id, {
    employeeId: employee.id,
    totalMinutes: 0,
    logCount: 0,
    projectMinutes: {} as Record<string, number>
  }]));
  logs.forEach((log) => {
    const date = log.logDate.toISOString().slice(0, 10);
    const key = `${log.employeeId}:${date}`;
    const summary = summaries.get(key) ?? {
      employeeId: log.employeeId,
      date,
      totalMinutes: 0,
      logCount: 0,
      projectMinutes: {}
    };
    summary.totalMinutes += log.minutesSpent;
    summary.logCount += 1;
    const projectId = log.task.workspaceProjectId ?? UNASSIGNED_PROJECT_ID;
    summary.projectMinutes[projectId] =
      (summary.projectMinutes[projectId] ?? 0) + log.minutesSpent;
    summaries.set(key, summary);

    const employeeTotal = totalsByEmployeeId.get(log.employeeId);
    if (employeeTotal) {
      employeeTotal.totalMinutes += log.minutesSpent;
      employeeTotal.logCount += 1;
      employeeTotal.projectMinutes[projectId] =
        (employeeTotal.projectMinutes[projectId] ?? 0) + log.minutesSpent;
    }
  });

  const employeeTotals = Array.from(totalsByEmployeeId.values());

  return {
    employees,
    workspaceProjects,
    employeeTotals,
    dailySummaries: parsedInput.includeDetails
      ? Array.from(summaries.values()).sort(
          (left, right) => left.date.localeCompare(right.date) || left.employeeId.localeCompare(right.employeeId)
        )
      : [],
  };
};

export const listWorkTasksForTenant = async (input: unknown, ctx: WorkContext) => {
  assertTenantAdmin(ctx);
  const parsedInput = tenantListTasksSchema.parse(input);

  return {
    tasks: await listAllTasks(ctx, parsedInput)
  };
};

export const getWorkTaskForTenant = async (taskId: string, ctx: WorkContext) => {
  assertTenantAdmin(ctx);
  const task = await ensureTaskRecord(taskId, ctx.tenantId);
  const settings = await getTenantSettings(ctx.tenantId, ctx);
  const policy: TimeLogPolicy = {
    timeZone: settings.defaultTimezone,
    editRestrictionEnabled: settings.timeLogEditRestrictionEnabled
  };
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, null));

  return {
    task: {
      ...summarizeTask(task, permissions),
      timeLogs: task.timeLogs.map((entry) => serializeTimeLog(entry, task, ctx, policy)),
      activity: task.activityEvents.map((entry) => ({
        id: entry.id,
        entityType: entry.entityType,
        entityId: entry.entityId,
        eventType: entry.eventType,
        metadata: entry.metadata ?? {},
        createdAt: entry.createdAt.toISOString(),
        actor: {
          membershipId: entry.actorMembership.id,
          employeeId: entry.actorEmployee?.id ?? null,
          displayName:
            entry.actorEmployee?.displayName ?? entry.actorMembership.user.displayName,
          email: entry.actorEmployee?.email ?? entry.actorMembership.user.email
        }
      }))
    }
  };
};

export const listWorkCategories = async (ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  return {
    categories: await listVisibleCategories(ctx, actorEmployee)
  };
};

export const createWorkCategory = async (
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  if (!actorEmployee) {
    throw new ForbiddenError('A linked employee profile is required to create categories');
  }
  const parsedInput = categorySchema.parse(input);
  if (!parsedInput.workspaceProjectId) throw new ValidationError('A project is required for every new category');
  const shareWithDirectReports = resolveCategoryShareWithDirectReports(
    parsedInput.shareWithDirectReports,
    actorEmployee.directReports.length
  );
  const workspaceLinks = await resolveWorkspaceLinks(ctx.tenantId, { workspaceProjectId: parsedInput.workspaceProjectId });
  await ensureProjectCategoryManagementAccess(workspaceLinks.workspaceProjectId, ctx, actorEmployee);

  const existing = await prisma.workCategory.findFirst({
    where: {
      tenantId: ctx.tenantId,
      name: {
        equals: parsedInput.name.trim(),
        mode: 'insensitive'
      }
    }
  });

  if (existing) {
    throw new ConflictError('Category name already exists');
  }

  const category = await prisma.workCategory.create({
    data: {
      tenantId: ctx.tenantId,
      name: parsedInput.name.trim(),
      description: parsedInput.description?.trim() || null,
      shareWithDirectReports,
      createdByMembershipId: ctx.membershipId,
      createdByEmployeeId: actorEmployee.id,
      workspaceProjectId: workspaceLinks.workspaceProjectId
    } as Prisma.WorkCategoryUncheckedCreateInput,
    include: workCategoryInclude
  });

  await createActivityEvent({
    tenantId: ctx.tenantId,
    categoryId: category.id,
    actorMembershipId: ctx.membershipId,
    actorEmployeeId: actorEmployee.id,
    entityType: 'category',
    entityId: category.id,
    eventType: 'work_category_created'
  });

  return {
    category: summarizeCategory(category, {
      canEdit: true,
      canArchive: true,
      canCreateTask: true
    })
  };
};

export const updateWorkCategory = async (
  categoryId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const category = await ensureCategoryManageAccess(categoryId, ctx);
  await ensureProjectCategoryManagementAccess(category.workspaceProjectId, ctx, actorEmployee);
  const parsedInput = categorySchema.parse(input);
  const shareWithDirectReports = resolveCategoryShareWithDirectReports(
    parsedInput.shareWithDirectReports,
    actorEmployee?.directReports.length ?? 0,
    category.shareWithDirectReports
  );
  const workspaceLinks = await resolveWorkspaceLinks(ctx.tenantId, { workspaceProjectId: parsedInput.workspaceProjectId ?? category.workspaceProjectId }, category.workspaceProjectId);

  const duplicate = await prisma.workCategory.findFirst({
    where: {
      tenantId: ctx.tenantId,
      id: {
        not: category.id
      },
      name: {
        equals: parsedInput.name.trim(),
        mode: 'insensitive'
      }
    }
  });

  if (duplicate) {
    throw new ConflictError('Category name already exists');
  }

  const updatedCategory = await prisma.workCategory.update({
    where: {
      id: category.id
    },
    data: {
      name: parsedInput.name.trim(),
      description: parsedInput.description?.trim() || null,
      shareWithDirectReports,
      workspaceProjectId: workspaceLinks.workspaceProjectId
    } as Prisma.WorkCategoryUncheckedUpdateInput,
    include: workCategoryInclude
  });

  await createActivityEvent({
    tenantId: ctx.tenantId,
    categoryId: category.id,
    actorMembershipId: ctx.membershipId,
    actorEmployeeId: actorEmployee?.id ?? null,
    entityType: 'category',
    entityId: category.id,
    eventType: 'work_category_updated'
  });

  return {
    category: summarizeCategory(updatedCategory, {
      canEdit: true,
      canArchive: true,
      canCreateTask: true
    })
  };
};

export const archiveWorkCategory = async (
  categoryId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const category = await ensureCategoryManageAccess(categoryId, ctx);
  await ensureProjectCategoryManagementAccess(category.workspaceProjectId, ctx, actorEmployee);
  const parsedInput = archiveSchema.parse(input);

  const activeTaskCount = await prisma.workTask.count({
    where: {
      tenantId: ctx.tenantId,
      categoryId,
      archivedAt: null
    }
  });

  if (activeTaskCount > 0) {
    throw new ConflictError('Archive or move all tasks before archiving the category');
  }

  await prisma.workCategory.update({
    where: {
      id: category.id
    },
    data: {
      status: 'archived',
      archivedAt: new Date()
    }
  });

  await createActivityEvent({
    tenantId: ctx.tenantId,
    categoryId: category.id,
    actorMembershipId: ctx.membershipId,
    actorEmployeeId: actorEmployee?.id ?? null,
    entityType: 'category',
    entityId: category.id,
    eventType: 'work_category_archived',
    metadata: {
      reason: parsedInput.reason ?? null
    }
  });

  return {
    success: true
  };
};

export const listWorkTasks = async (
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await getActorEmployee(ctx);
  const parsedInput = listTasksSchema.parse(input);

  if (parsedInput.view === 'team' && actorEmployee.directReports.length === 0) {
    throw new ForbiddenError('Reporting manager access is required for the team view');
  }

  const pagination = parsedInput.page && parsedInput.pageSize
    ? { page: parsedInput.page, pageSize: parsedInput.pageSize }
    : undefined;
  const timeZone = (await getTenantSettings(ctx.tenantId, ctx)).defaultTimezone;
  const [tasks, total] = await Promise.all([
    listTasksInternal(ctx, actorEmployee, parsedInput, timeZone, pagination),
    pagination
      ? prisma.workTask.count({
          where: buildTaskWhere(ctx.tenantId, actorEmployee, parsedInput, timeZone)
        })
      : Promise.resolve(0)
  ]);

  return {
    tasks,
    pagination: pagination
      ? {
          ...pagination,
          total,
          totalPages: Math.max(1, Math.ceil(total / pagination.pageSize))
        }
      : null
  };
};

export const listMyAssignedTasks = async (ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  return {
    tasks: await listTasksInternal(ctx, actorEmployee, {
      view: 'my',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    })
  };
};

export const listManagerTeamTasks = async (ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  if (actorEmployee.directReports.length === 0) {
    throw new ForbiddenError('Reporting manager access is required');
  }

  return {
    tasks: await listTasksInternal(ctx, actorEmployee, {
      view: 'team',
      taskType: WorkTaskType.normal,
      dueState: 'all',
      includeArchived: false,
      activeFirst: true
    })
  };
};

export const createWorkTask = async (
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const parsedInput = taskSchema.parse(input);
  assertTeamScopeAssignee(actorEmployee, parsedInput.assigneeEmployeeId, parsedInput.scope);
  const isBucket = parsedInput.taskType === WorkTaskType.bucket;
  const category = parsedInput.categoryId
    ? await ensureCategoryManageAccess(parsedInput.categoryId, ctx)
    : null;
  if (!isBucket && !category) {
    throw new ValidationError('A category is required for normal tasks');
  }
  if (category?.archivedAt) {
    throw new ConflictError('Archived categories cannot receive new tasks');
  }
  const workspaceLinks = await resolveWorkspaceLinks(ctx.tenantId, parsedInput, category?.workspaceProjectId);
  if (!workspaceLinks.workspaceProjectId) {
    throw new ValidationError('A workspace project is required for new tasks');
  }

  let assignee = parsedInput.assigneeEmployeeId && actorEmployee
    ? await resolveProjectAssignableEmployee(
        ctx,
        workspaceLinks.workspaceProjectId,
        actorEmployee.id,
        parsedInput.assigneeEmployeeId
      )
    : parsedInput.assigneeEmployeeId
      ? await resolveAssignableEmployee(ctx, actorEmployee, parsedInput.assigneeEmployeeId)
      : null;
  if (assignee && workspaceLinks.workspaceProjectId && !await isWorkspaceProjectMember(ctx.tenantId, workspaceLinks.workspaceProjectId, assignee.id)) {
    assignee = null;
  }
  if (!isBucket && !assignee) {
    throw new ForbiddenError('You can assign project tasks only to active members of this project');
  }
  const creatorEmployee = actorEmployee ?? assignee;
  if (!creatorEmployee) {
    throw new ValidationError('An employee is required to create this task');
  }

  const startDate = parseOptionalDate(parsedInput.startDate, 'Start date');
  const dueDate = parseOptionalDate(parsedInput.dueDate, 'Due date');
  validateTaskDateRange(startDate, dueDate);

  const task = await prisma.$transaction(async (tx) => {
    const createdTask = await tx.workTask.create({
      data: {
        tenantId: ctx.tenantId,
        categoryId: category?.id ?? null,
        title: parsedInput.title.trim(),
        description: parsedInput.description?.trim() || null,
        assigneeEmployeeId: assignee?.id ?? null,
        assigneeMembershipId: assignee?.membershipId ?? null,
        assignedByMembershipId: ctx.membershipId,
        startDate,
        dueDate,
        estimatedMinutes: parsedInput.estimatedMinutes ?? null,
        priority: parsedInput.priority,
        taskType: parsedInput.taskType,
        bucketStatus: isBucket ? WorkTaskBucketStatus.finalised : null,
        originatedFromBucket: isBucket,
        createdByMembershipId: ctx.membershipId,
        createdByEmployeeId: creatorEmployee.id,
        workspaceProjectId: workspaceLinks.workspaceProjectId
      },
      include: workTaskInclude
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: category?.id ?? null,
      taskId: createdTask.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'task',
      entityId: createdTask.id,
      eventType: 'work_task_created',
      workspaceProjectId: workspaceLinks.workspaceProjectId,
      metadata: {
        assigneeEmployeeId: assignee?.id ?? null,
        taskType: parsedInput.taskType
      }
    }, tx);

    return createdTask;
  });

  if (assignee) {
    await notifyWorkTaskAssignment(task.id, ctx);
  }

  return {
    task: summarizeTask(task, computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee)))
  };
};

export const getWorkTask = async (taskId: string, ctx: WorkContext) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const settings = await getTenantSettings(ctx.tenantId, ctx);
  const policy: TimeLogPolicy = {
    timeZone: settings.defaultTimezone,
    editRestrictionEnabled: settings.timeLogEditRestrictionEnabled
  };
  const basePermissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const isProjectManager = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  const permissions = {
    ...basePermissions,
    canEdit: basePermissions.canEdit || isProjectManager,
      canArchive: basePermissions.canArchive,
    canReassign: basePermissions.canReassign || isProjectManager
  };
  const [reviews, reviewerOptions] = await Promise.all([
    getReviewHistoryForTask(task.id, ctx.tenantId),
    task.workspaceProjectId && task.assigneeMembershipId === ctx.membershipId
      ? getProjectReviewers(ctx.tenantId, task.workspaceProjectId)
      : Promise.resolve([])
  ]);

  return {
    task: {
      ...summarizeTask(task, permissions),
      timeLogs: task.timeLogs.map((entry) => serializeTimeLog(entry, task, ctx, policy)),
      activity: task.activityEvents.map((entry) => ({
        id: entry.id,
        entityType: entry.entityType,
        entityId: entry.entityId,
        eventType: entry.eventType,
        metadata: entry.metadata ?? {},
        createdAt: entry.createdAt.toISOString(),
        actor: {
          membershipId: entry.actorMembership.id,
          employeeId: entry.actorEmployee?.id ?? null,
          displayName:
            entry.actorEmployee?.displayName ?? entry.actorMembership.user.displayName,
          email: entry.actorEmployee?.email ?? entry.actorMembership.user.email
        }
      })),
      reviews,
      reviewerOptions: reviewerOptions
        .filter((employee) => employee.id !== task.assigneeEmployeeId && employee.membershipId !== ctx.membershipId)
        .map((employee) => ({ id: employee.id, membershipId: employee.membershipId ?? '', displayName: employee.displayName, email: employee.email }))
    }
  };
};

export const updateWorkTask = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const parsedInput = updateTaskSchema.parse(input);
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const hasProjectManagerAccess = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  if (!permissions.canEdit && !hasProjectManagerAccess) {
    throw new ForbiddenError('Only the task creator, project manager, or tenant administrator can edit this task');
  }

  let nextCategoryId = task.categoryId;
  if (parsedInput.categoryId && parsedInput.categoryId !== task.categoryId) {
    if (!hasProjectManagerAccess) {
      await ensureCategoryManageAccess(parsedInput.categoryId, ctx);
    }
    nextCategoryId = parsedInput.categoryId;
  }
  const workspaceLinks = await resolveWorkspaceLinks(ctx.tenantId, {
    workspaceProjectId: parsedInput.workspaceProjectId === undefined ? task.workspaceProjectId : parsedInput.workspaceProjectId,
  });
  const nextTaskType = parsedInput.taskType ?? task.taskType;
  const isConvertingToBucket = nextTaskType === WorkTaskType.bucket && task.taskType !== WorkTaskType.bucket;
  const bucketMoveReason = parsedInput.reason?.trim() || null;
  if (isConvertingToBucket) {
    if (task.status === WorkTaskStatus.completed || task.status === WorkTaskStatus.cancelled) {
      throw new ConflictError('Completed or cancelled tasks cannot be moved to the bucket.');
    }
    if (task.status === WorkTaskStatus.awaiting_review) {
      throw new ConflictError('Tasks awaiting review cannot be moved to the bucket. Complete or return the task first.');
    }
    if (task.status !== WorkTaskStatus.pending && task.status !== WorkTaskStatus.in_progress) {
      throw new ConflictError('Only pending or in-progress tasks can be moved to the bucket.');
    }
    if (task.status === WorkTaskStatus.in_progress && !bucketMoveReason) {
      throw new ValidationError('Please provide a reason before moving an in-progress task to the bucket.');
    }
  }
  const nextStartDate =
    parsedInput.startDate === undefined
      ? task.startDate
      : parseOptionalDate(parsedInput.startDate, 'Start date');
  const nextDueDate =
    parsedInput.dueDate === undefined
      ? task.dueDate
      : parseOptionalDate(parsedInput.dueDate, 'Due date');
  validateTaskDateRange(nextStartDate, nextDueDate);

  const updatedTask = await prisma.$transaction(async (tx) => {
    const nextTask = await tx.workTask.update({
      where: {
        id: task.id
      },
      data: {
        categoryId: nextCategoryId,
        taskType: nextTaskType,
        ...(isConvertingToBucket
          ? {
              assigneeEmployeeId: null,
              assigneeMembershipId: null,
              originatedFromBucket: true
            }
          : {}),
        title: parsedInput.title?.trim() ?? task.title,
        description:
          parsedInput.description === undefined
            ? task.description
            : parsedInput.description?.trim() || null,
        startDate: nextStartDate,
        dueDate: nextDueDate,
        estimatedMinutes:
          parsedInput.estimatedMinutes === undefined
            ? task.estimatedMinutes
            : parsedInput.estimatedMinutes ?? null,
        priority: parsedInput.priority ?? task.priority,
        bucketStatus: nextTaskType === WorkTaskType.bucket
          ? WorkTaskBucketStatus.finalised
          : null,
        workspaceProjectId: workspaceLinks.workspaceProjectId,
        status: isConvertingToBucket && task.status === WorkTaskStatus.in_progress
          ? WorkTaskStatus.pending
          : task.status
      },
      include: workTaskInclude
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: nextTask.categoryId,
      taskId: nextTask.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'task',
      entityId: nextTask.id,
      eventType: 'work_task_updated',
      workspaceProjectId: workspaceLinks.workspaceProjectId,
      metadata: {
        estimatedMinutesChanged:
          task.estimatedMinutes !==
          (parsedInput.estimatedMinutes === undefined
            ? task.estimatedMinutes
            : parsedInput.estimatedMinutes ?? null),
        previousEstimatedMinutes: task.estimatedMinutes,
        newEstimatedMinutes:
          parsedInput.estimatedMinutes === undefined
            ? task.estimatedMinutes
            : parsedInput.estimatedMinutes ?? null,
        previousTaskType: task.taskType,
        newTaskType: nextTaskType,
        taskTypeChanged: task.taskType !== nextTaskType,
        reason: bucketMoveReason
      }
    }, tx);

    return nextTask;
  });

  return {
    task: summarizeTask(updatedTask, computeTaskPermissions(updatedTask, actorPermissionInput(ctx, actorEmployee)))
  };
};

export const archiveWorkTask = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const hasProjectManagerAccess = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  if (!permissions.canArchive && !hasProjectManagerAccess) {
    throw new ForbiddenError('Only the task creator, project manager, or tenant administrator can archive this task');
  }

  const parsedInput = archiveSchema.parse(input);

  const restore = parsedInput.restore === true;
  await prisma.workTask.update({
    where: {
      id: task.id
    },
    data: {
      archivedAt: restore ? null : new Date()
    }
  });

  await createActivityEvent({
    tenantId: ctx.tenantId,
    categoryId: task.categoryId,
    taskId: task.id,
    actorMembershipId: ctx.membershipId,
    actorEmployeeId: actorEmployee?.id ?? null,
    entityType: 'task',
    entityId: task.id,
    eventType: restore ? 'work_task_restored' : 'work_task_archived',
    metadata: {
      reason: parsedInput.reason ?? null
    }
  });

  return {
    success: true
  };
};

export const updateWorkTaskStatus = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const parsedInput = taskStatusSchema.parse(input);
  if (parsedInput.status === WorkTaskStatus.on_hold && !parsedInput.reason?.trim()) {
    throw new ValidationError('A reason is required when pausing a task');
  }
  if (parsedInput.status === WorkTaskStatus.on_hold && (!parsedInput.logDate?.trim() || !parsedInput.minutesSpent)) {
    throw new ValidationError('Work date and time spent are required when pausing a task');
  }
  if (parsedInput.status === WorkTaskStatus.on_hold && !actorEmployee) {
    throw new ForbiddenError('An employee account is required to record pause time');
  }
  const isBucketStart =
    task.taskType === WorkTaskType.bucket &&
    parsedInput.status === WorkTaskStatus.in_progress &&
    Boolean(actorEmployee);
  let nextCategoryId = task.categoryId;
  if (isBucketStart) {
    nextCategoryId = parsedInput.categoryId ?? task.categoryId;
    if (!nextCategoryId) {
      throw new ValidationError('A category is required when starting a bucket item');
    }
    if (nextCategoryId !== task.categoryId) {
      const category = await ensureCategoryBelongsToTenant(nextCategoryId, ctx.tenantId);
      if (category.archivedAt) {
        throw new ConflictError('Archived categories cannot receive new tasks');
      }
      if (category.workspaceProjectId !== task.workspaceProjectId) {
        throw new ValidationError('The selected category does not belong to this project');
      }
    }
  }
  const tenantSettings = await getTenantSettings(ctx.tenantId, ctx);
  const timeZone = isBucketStart ? tenantSettings.defaultTimezone : null;
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const hasProjectManagerAccess = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  if (!permissions.canUpdateStatus && !hasProjectManagerAccess && !isBucketStart) {
    throw new ForbiddenError('Only the task assignee, project manager, or tenant administrator can update status');
  }

  if (task.status === 'awaiting_review') {
    throw new ConflictError('A task awaiting review can only be approved or returned for changes by its reviewer');
  }
  if (task.status === WorkTaskStatus.completed && parsedInput.status === WorkTaskStatus.in_progress && !parsedInput.reason?.trim()) {
    throw new ValidationError('A reason is required when reopening a completed task');
  }
  const isReopeningCompletedTask = task.status === WorkTaskStatus.completed && parsedInput.status === WorkTaskStatus.in_progress;
  if (isReopeningCompletedTask && !parsedInput.dueDate?.trim()) {
    throw new ValidationError('A new end date is required when reopening a completed task');
  }
  const nextDueDate = isReopeningCompletedTask
    ? parseOptionalDate(parsedInput.dueDate, 'Due date')
    : task.dueDate;
  validateTaskDateRange(task.startDate, nextDueDate);
  const nextCompletedAt = parsedInput.status === 'completed' ? new Date() : null;
  const updatedTask = await prisma.$transaction(async (tx) => {
    const nextTask = await tx.workTask.update({
      where: {
        id: task.id
      },
      data: {
        status: parsedInput.status,
        categoryId: nextCategoryId,
        completedAt: nextCompletedAt,
        dueDate: nextDueDate,
        ...(isBucketStart
          ? {
              assigneeEmployeeId: task.assigneeEmployeeId ?? actorEmployee!.id,
              assigneeMembershipId: task.assigneeMembershipId ?? ctx.membershipId,
              taskType: WorkTaskType.normal,
              bucketStatus: null,
              startDate: task.startDate ?? startOfTodayInTimeZone(timeZone!)
            }
          : {})
      },
      include: workTaskInclude
    });

    if (parsedInput.status === WorkTaskStatus.on_hold) {
      const timeLog = await tx.workTimeLog.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: task.id,
          employeeId: actorEmployee!.id,
          membershipId: ctx.membershipId,
          logDate: parseOptionalDate(parsedInput.logDate, 'Log date') ?? new Date(),
          minutesSpent: parsedInput.minutesSpent!,
          notes: parsedInput.notes?.trim() || null,
          editWindowDays: tenantSettings.timeLogEditWindowDays
        }
      });

      await createActivityEvent({
        tenantId: ctx.tenantId,
        categoryId: nextTask.categoryId,
        taskId: task.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId: actorEmployee!.id,
        entityType: 'time_log',
        entityId: timeLog.id,
        eventType: 'work_task_time_logged',
        metadata: { minutesSpent: parsedInput.minutesSpent, notes: parsedInput.notes?.trim() || null }
      }, tx);
    }

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: nextTask.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'task',
      entityId: task.id,
      eventType: 'work_task_status_updated',
      metadata: {
        fromStatus: task.status,
        toStatus: parsedInput.status,
        reason: parsedInput.reason?.trim() || null,
        previousDueDate: task.dueDate?.toISOString() ?? null,
        newDueDate: nextDueDate?.toISOString() ?? null,
        bucketPromoted: isBucketStart
      }
    }, tx);

    return nextTask;
  });

  if (parsedInput.status === 'completed') {
    await notifyWorkTaskCompleted(task.id, ctx);
  }

  return {
    task: summarizeTask(updatedTask, computeTaskPermissions(updatedTask, actorPermissionInput(ctx, actorEmployee)))
  };
};

const startOfTodayInTimeZone = (timeZone: string) =>
  parseTimeZoneDateKey(formatDateKeyInTimeZone(new Date(), timeZone), timeZone);

export const completeWorkTask = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const tenantSettings = await getTenantSettings(ctx.tenantId, ctx);
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const hasProjectManagerAccess = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);

  if (task.assigneeMembershipId !== ctx.membershipId && ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Only the task assignee can complete this task');
  }

  if (!permissions.canUpdateStatus && !hasProjectManagerAccess) {
    throw new ForbiddenError('Only the task assignee, project manager, or tenant administrator can complete this task');
  }

  if (task.status === 'awaiting_review') {
    throw new ConflictError('A task awaiting review can only be approved or returned for changes by its reviewer');
  }

  const parsedInput = completeTaskSchema.parse(input);
  const completionNote = parsedInput.notes?.trim() || null;
  if (parsedInput.minutesSpent > 0 && !actorEmployee && ctx.role !== 'tenant_admin') {
    throw new NotFoundError('Employee');
  }

  const completedTask = await prisma.$transaction(async (tx) => {
    const nextTask = await tx.workTask.update({
      where: { id: task.id },
      data: {
        status: WorkTaskStatus.completed,
        completedAt: new Date()
      },
      include: workTaskInclude
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: task.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'task',
      entityId: task.id,
      eventType: 'work_task_status_updated',
      metadata: {
        fromStatus: task.status,
        toStatus: WorkTaskStatus.completed,
        completionNote
      }
    }, tx);

    if (parsedInput.minutesSpent > 0) {
      if (!actorEmployee || (!permissions.canUpdateStatus && !permissions.canLogTime)) {
        throw new ForbiddenError('Only the task assignee or tenant administrator can log completion time');
      }

      const timeLog = await tx.workTimeLog.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: task.id,
          employeeId: actorEmployee.id,
          membershipId: ctx.membershipId,
          logDate: parseOptionalDate(parsedInput.logDate, 'Log date') ?? new Date(),
          minutesSpent: parsedInput.minutesSpent,
          notes: completionNote || 'Task completed',
          editWindowDays: tenantSettings.timeLogEditWindowDays
        }
      });

      await createActivityEvent({
        tenantId: ctx.tenantId,
        categoryId: task.categoryId,
        taskId: task.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId: actorEmployee.id,
        entityType: 'time_log',
        entityId: timeLog.id,
        eventType: 'work_task_time_logged',
        metadata: {
          minutesSpent: parsedInput.minutesSpent
        }
      }, tx);
    }

    return nextTask;
  });

  await notifyWorkTaskCompleted(task.id, ctx);

  return {
    task: summarizeTask(completedTask, computeTaskPermissions(completedTask, actorPermissionInput(ctx, actorEmployee)))
  };
};

export const reassignWorkTask = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await resolveContextActor(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const tenantSettings = await getTenantSettings(ctx.tenantId, ctx);
  const permissions = computeTaskPermissions(task, actorPermissionInput(ctx, actorEmployee));
  const hasProjectManagerAccess = await isWorkspaceProjectManager(task.workspaceProjectId, ctx, actorEmployee);
  if (!permissions.canReassign && !hasProjectManagerAccess) {
    throw new ForbiddenError('Only the project manager, tenant administrator, or line manager of the assignee can reassign this task');
  }

  if ((task.status === 'completed' || task.status === 'cancelled') && !hasProjectManagerAccess && ctx.role !== 'tenant_admin') {
    throw new ConflictError('Completed or cancelled tasks cannot be reassigned');
  }

  const parsedInput = reassignTaskSchema.parse(input);
  assertTeamScopeAssignee(actorEmployee, parsedInput.assigneeEmployeeId, parsedInput.scope);
  if (parsedInput.status === WorkTaskStatus.on_hold && !parsedInput.reason?.trim()) {
    throw new ValidationError('A reason is required when pausing a task');
  }
  if (parsedInput.status === WorkTaskStatus.on_hold && (!parsedInput.logDate?.trim() || !parsedInput.minutesSpent)) {
    throw new ValidationError('Work date and time spent are required when pausing a task');
  }
  if (parsedInput.status === WorkTaskStatus.on_hold && !actorEmployee) {
    throw new ForbiddenError('An employee account is required to record pause time');
  }
  const nextStatus = parsedInput.status ?? task.status;
  let assignee = await resolveAssignableEmployee(ctx, actorEmployee, parsedInput.assigneeEmployeeId);
  if (assignee && task.workspaceProjectId && !await isWorkspaceProjectMember(ctx.tenantId, task.workspaceProjectId, assignee.id)) {
    assignee = null;
  }
  if (!assignee && actorEmployee && task.workspaceProjectId && hasProjectManagerAccess) {
    assignee = await resolveProjectAssignableEmployee(ctx, task.workspaceProjectId, actorEmployee.id, parsedInput.assigneeEmployeeId);
  }

  if (!assignee) {
    throw new ForbiddenError(
      'Project tasks can be reassigned only to active members of this project'
    );
  }

  const updatedTask = await prisma.$transaction(async (tx) => {
    const nextTask = await tx.workTask.update({
      where: {
        id: task.id
      },
      data: {
        assigneeEmployeeId: assignee.id,
        assigneeMembershipId: assignee.membershipId,
        assignedByMembershipId: ctx.membershipId,
        ...(parsedInput.status ? {
          status: nextStatus,
          completedAt: nextStatus === WorkTaskStatus.completed ? new Date() : null,
        } : {}),
        ...(task.taskType === WorkTaskType.bucket
          ? {
              taskType: WorkTaskType.normal,
              bucketStatus: null,
              originatedFromBucket: true
            }
          : {})
      },
      include: workTaskInclude
    });

    if (parsedInput.status === WorkTaskStatus.on_hold) {
      const timeLog = await tx.workTimeLog.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: task.id,
          employeeId: actorEmployee!.id,
          membershipId: ctx.membershipId,
          logDate: parseOptionalDate(parsedInput.logDate, 'Log date') ?? new Date(),
          minutesSpent: parsedInput.minutesSpent!,
          notes: parsedInput.notes?.trim() || null,
          editWindowDays: tenantSettings.timeLogEditWindowDays
        }
      });

      await createActivityEvent({
        tenantId: ctx.tenantId,
        categoryId: nextTask.categoryId,
        taskId: task.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId: actorEmployee!.id,
        entityType: 'time_log',
        entityId: timeLog.id,
        eventType: 'work_task_time_logged',
        metadata: { minutesSpent: parsedInput.minutesSpent, notes: parsedInput.notes?.trim() || null }
      }, tx);
    }

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: task.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'task',
      entityId: task.id,
      eventType: 'work_task_reassigned',
      metadata: {
        fromEmployeeId: task.assigneeEmployeeId,
        toEmployeeId: assignee.id,
        fromStatus: task.status,
        toStatus: nextStatus,
        reason: parsedInput.reason?.trim() || null
      }
    }, tx);

    return nextTask;
  });

  await notifyWorkTaskAssignment(task.id, ctx);

  return {
    task: summarizeTask(updatedTask, computeTaskPermissions(updatedTask, actorPermissionInput(ctx, actorEmployee)))
  };
};

export const listWorkTimeLogs = async (taskId: string, ctx: WorkContext) => {
  const actorEmployee = await getActorEmployee(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  const settings = await getTenantSettings(ctx.tenantId, ctx);
  const policy: TimeLogPolicy = {
    timeZone: settings.defaultTimezone,
    editRestrictionEnabled: settings.timeLogEditRestrictionEnabled
  };

  return {
    timeLogs: task.timeLogs.map((entry) => serializeTimeLog(entry, task, ctx, policy)),
    totalTimeLoggedMinutes: task.timeLogs.reduce(
      (total, entry) => total + entry.minutesSpent,
      0
    )
  };
};

export const createWorkTimeLog = async (
  taskId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const actorEmployee = await getActorEmployee(ctx);
  const task = await ensureTaskVisible(taskId, ctx, actorEmployee);
  assertTaskAssigneeCanLogTime(task, ctx);
  const settings = await getTenantSettings(ctx.tenantId, ctx);
  const policy: TimeLogPolicy = {
    timeZone: settings.defaultTimezone,
    editRestrictionEnabled: settings.timeLogEditRestrictionEnabled
  };
  const parsedInput = timeLogSchema.parse(input);

  const timeLog = await prisma.$transaction(async (tx) => {
    const createdTimeLog = await tx.workTimeLog.create({
      data: {
        tenantId: ctx.tenantId,
        taskId: task.id,
        employeeId: actorEmployee.id,
        membershipId: ctx.membershipId,
        logDate: parseOptionalDate(parsedInput.logDate, 'Log date') ?? new Date(),
        minutesSpent: parsedInput.minutesSpent,
        notes: parsedInput.notes?.trim() || null,
        editWindowDays: settings.timeLogEditWindowDays
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true
          }
        }
      }
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: task.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee.id,
      entityType: 'time_log',
      entityId: createdTimeLog.id,
      eventType: 'work_task_time_logged',
      metadata: {
        minutesSpent: parsedInput.minutesSpent
      }
    }, tx);

    return createdTimeLog;
  });

  return {
    timeLog: serializeTimeLog(timeLog, task, ctx, policy)
  };
};

export const updateWorkTimeLog = async (
  taskId: string,
  timeLogId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const { actorEmployee, task, timeLog, policy } = await ensureTimeLogManageAccess(taskId, timeLogId, ctx);
  const parsedInput = timeLogUpdateSchema.parse(input);

  const updatedTimeLog = await prisma.$transaction(async (tx) => {
    const nextTimeLog = await tx.workTimeLog.update({
      where: {
        id: timeLog.id
      },
      data: {
        logDate: parseOptionalDate(parsedInput.logDate, 'Log date') ?? timeLog.logDate,
        minutesSpent: parsedInput.minutesSpent,
        notes: parsedInput.notes?.trim() || null
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true
          }
        }
      }
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: task.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'time_log',
      entityId: nextTimeLog.id,
      eventType: 'work_task_time_log_updated',
      metadata: {
        previousMinutesSpent: timeLog.minutesSpent,
        minutesSpent: nextTimeLog.minutesSpent,
        previousLogDate: timeLog.logDate.toISOString(),
        logDate: nextTimeLog.logDate.toISOString(),
        previousNotes: timeLog.notes,
        notes: nextTimeLog.notes
      }
    }, tx);

    return nextTimeLog;
  });

  return {
    timeLog: serializeTimeLog(updatedTimeLog, task, ctx, policy)
  };
};

export const deleteWorkTimeLog = async (
  taskId: string,
  timeLogId: string,
  input: unknown,
  ctx: WorkContext
) => {
  const { actorEmployee, task, timeLog, policy } = await ensureTimeLogManageAccess(taskId, timeLogId, ctx);
  await prisma.$transaction(async (tx) => {
    await tx.workTimeLog.delete({
      where: {
        id: timeLog.id
      }
    });

    await createActivityEvent({
      tenantId: ctx.tenantId,
      categoryId: task.categoryId,
      taskId: task.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: actorEmployee?.id ?? null,
      entityType: 'time_log',
      entityId: timeLog.id,
      eventType: 'work_task_time_log_deleted',
      metadata: {
        minutesSpent: timeLog.minutesSpent
      }
    }, tx);
  });

  return {
    success: true
  };
};

export const workManagementUtils = {
  getAssignableEmployees,
  isActiveEmploymentStatus,
  computeTaskPermissions,
  canManagerShareCategory,
  resolveCategoryShareWithDirectReports,
  mergeManagerTeamProjectIds,
  validateTaskDateRange,
  isTimeLogEditable
};
