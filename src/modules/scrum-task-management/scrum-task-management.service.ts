import {
  Prisma,
  ScrumEpicStatus,
  ScrumPriority,
  ScrumProjectCreatorPolicy,
  ScrumProjectMemberStatus,
  ScrumProjectRole,
  ScrumProjectStatus,
  ScrumSprintStatus,
  ScrumStoryPointScale,
  ScrumStoryStatus,
  ScrumStoryType,
  ScrumTaskStatus,
  ScrumTaskType
} from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { notifyEvent } from '@/modules/notifications';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type ScrumContext = TenantScopedSession;

const PROJECT_KEY_PATTERN = /^[A-Z0-9]{2,10}$/;
const FIBONACCI_POINTS = [1, 2, 3, 5, 8, 13, 21];
const LINEAR_POINTS = [1, 2, 3, 4, 5];
const WEEKDAY_ORDER = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday'
] as const;
const PROJECT_LEAD_ROLES: ScrumProjectRole[] = [
  'product_owner',
  'scrum_master'
];
const BACKLOG_OWNER_ROLES: ScrumProjectRole[] = ['product_owner'];
// Roles allowed to manage any task in a project (assign, status-override, block).
// Currently identical to the project-lead roles; kept as a distinct named alias so the
// two concepts can diverge later without silently re-coupling unrelated call sites.
const BROAD_TASK_ROLES: ScrumProjectRole[] = PROJECT_LEAD_ROLES;

const projectConfigSchema = z.object({
  projectKey: z.string().trim().toUpperCase().regex(PROJECT_KEY_PATTERN),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(20000).optional().nullable(),
  sprintDurationWeeks: z.coerce.number().int().min(1).max(4).default(2),
  storyPointScale: z.nativeEnum(ScrumStoryPointScale).default('fibonacci'),
  definitionOfDone: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  workingDays: z.array(z.string().trim().min(1).max(16)).default([
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday'
  ]),
  defaultHoursPerDay: z.coerce.number().min(1).max(24).default(8)
});

const addMemberSchema = z.object({
  employeeId: z.string().min(1),
  role: z.nativeEnum(ScrumProjectRole),
  allocationPercent: z.coerce.number().int().min(1).max(100).default(100),
  hoursPerDay: z.coerce.number().min(1).max(24).default(8)
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(20000).optional().nullable(),
  sprintDurationWeeks: z.coerce.number().int().min(1).max(4).default(2),
  storyPointScale: z.nativeEnum(ScrumStoryPointScale).default('fibonacci'),
  definitionOfDone: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  workingDays: z.array(z.string().trim().min(1).max(16)).min(1).max(7).default([
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday'
  ]),
  defaultHoursPerDay: z.coerce.number().min(1).max(24).default(8)
});

const archiveProjectSchema = z.object({
  reason: z.string().trim().min(1).max(500)
});

const scrumSettingsUpdateSchema = z.object({
  projectCreatorPolicy: z.nativeEnum(ScrumProjectCreatorPolicy)
});

const updateMemberSchema = z.object({
  role: z.nativeEnum(ScrumProjectRole),
  allocationPercent: z.coerce.number().int().min(1).max(100).default(100),
  hoursPerDay: z.coerce.number().min(1).max(24).default(8)
});

const epicSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  startDate: z.string().trim().optional().nullable(),
  targetDate: z.string().trim().optional().nullable()
});

const storyReorderSchema = z.object({
  storyIds: z.array(z.string().min(1)).min(1)
});

const storyEstimateSchema = z.object({
  storyPoints: z.coerce.number().int().min(1).max(21)
});

const storySchema = z.object({
  epicId: z.string().min(1).optional().nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().optional().nullable(),
  storyType: z.nativeEnum(ScrumStoryType).default('user_story'),
  priority: z.nativeEnum(ScrumPriority).default('medium'),
  storyPoints: z.coerce.number().int().min(1).max(21).optional().nullable(),
  acceptanceCriteria: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  labels: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  assignedProjectMemberId: z.string().min(1).optional().nullable()
});

const sprintSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  goal: z.string().trim().min(1).max(500),
  startDate: z.string().trim().min(10),
  endDate: z.string().trim().min(10)
});

const sprintCompletionSchema = z.object({
  incompleteAction: z.enum(['move_to_backlog', 'move_to_sprint']).default('move_to_backlog'),
  targetSprintId: z.string().min(1).optional().nullable()
});

const taskSchema = z.object({
  parentTaskId: z.string().min(1).optional().nullable(),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(5000).optional().nullable(),
  taskType: z.nativeEnum(ScrumTaskType).default('development'),
  assigneeProjectMemberId: z.string().min(1).optional().nullable(),
  originalEstimateHours: z.coerce.number().min(0).max(999).default(0),
  remainingEstimateHours: z.coerce.number().min(0).max(999).optional().nullable(),
  priority: z.nativeEnum(ScrumPriority).default('medium'),
  dueDate: z.string().trim().optional().nullable()
});

const taskAssignmentSchema = z.object({
  assigneeProjectMemberId: z.string().min(1).optional().nullable()
});

const taskBlockSchema = z.object({
  blockerDescription: z.string().trim().min(1).max(500)
});

const statusSchema = z.object({
  status: z.nativeEnum(ScrumTaskStatus),
  blockerDescription: z.string().trim().max(500).optional().nullable()
});

const storyBoardStatusSchema = z.object({
  status: z.enum(['sprint_ready', 'in_sprint', 'done']),
  boardColumn: z.enum(['to_do', 'in_progress', 'in_review', 'done']).optional().nullable()
});

const timeLogSchema = z.object({
  hours: z.coerce.number().gt(0).lte(24),
  logDate: z.string().trim().min(10),
  description: z.string().trim().max(500).optional().nullable()
});

const commentSchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

const storyAttachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileUrl: z.string().trim().url(),
  storagePath: z.string().trim().min(1).max(1000),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(10 * 1024 * 1024)
});

const getTenantScope = (tenantId: string, ctx: ScrumContext) => {
  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Scrum resource');
  }
};

const parseDate = (value: string | null | undefined, field: string) => {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`${field} must be a valid date`);
  }

  return date;
};

const stripRichText = (value: string | null | undefined) =>
  (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const ensureDescriptionTextLength = (
  value: string | null | undefined,
  fieldLabel = 'Description',
  maxCharacters = 2000
) => {
  if (stripRichText(value).length > maxCharacters) {
    throw new ValidationError(`${fieldLabel} must be ${String(maxCharacters)} characters or fewer.`);
  }
};

// Rich-text descriptions are persisted as HTML and re-injected into the editor via innerHTML.
// The client editor only emits these formatting tags, so we allowlist them and strip everything
// else (including all attributes) server-side to neutralize stored-XSS vectors like
// `<img onerror=...>` or `<a href="javascript:...">` regardless of how a payload was crafted.
const RICH_TEXT_ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'u',
  'ul',
  'ol',
  'li'
]);

const sanitizeRichTextHtml = (value: string | null | undefined): string | null => {
  if (value == null) {
    return null;
  }

  const withoutDangerousBlocks = value
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, '');

  return withoutDangerousBlocks.replace(/<\/?\s*([a-zA-Z0-9]+)\b[^>]*>/g, (match, rawTag) => {
    const tag = String(rawTag).toLowerCase();
    if (!RICH_TEXT_ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (/^<\s*\//.test(match)) {
      return `</${tag}>`;
    }
    // Drop every attribute from allowed tags so no on*-handlers, javascript: URLs, or styles survive.
    return tag === 'br' ? '<br>' : `<${tag}>`;
  });
};

const isTenantAdmin = (ctx: ScrumContext) => ctx.role === 'tenant_admin';

const hasProjectRole = (
  member: { role: ScrumProjectRole } | null | undefined,
  roles: readonly ScrumProjectRole[]
) => Boolean(member && roles.includes(member.role));

const getCurrentEmployee = async (ctx: ScrumContext) => {
  if (ctx.role !== 'employee') {
    return null;
  }

  const employee = await prisma.employee.findFirst({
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
          employmentStatus: {
            not: 'terminated'
          }
        },
        select: {
          id: true
        }
      }
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee');
  }

  return employee;
};

export const getScrumSettings = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);

  return prisma.scrumSettings.upsert({
    where: {
      tenantId
    },
    create: {
      tenantId,
      projectCreatorPolicy: 'managers_and_tenant_admins'
    },
    update: {}
  });
};

export const canCreateScrumProject = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);

  if (isTenantAdmin(ctx)) {
    return true;
  }

  const [settings, employee] = await Promise.all([
    getScrumSettings(tenantId, ctx),
    getCurrentEmployee(ctx)
  ]);

  if (settings.projectCreatorPolicy === 'tenant_admin_only') {
    return false;
  }

  if (settings.projectCreatorPolicy === 'selected_employees') {
    return false;
  }

  return Boolean(employee && employee.directReports.length > 0);
};

const ensureCanCreateProject = async (tenantId: string, ctx: ScrumContext) => {
  if (!(await canCreateScrumProject(tenantId, ctx))) {
    throw new ForbiddenError('Only reporting managers and tenant admins can create Scrum projects');
  }
};

const getProject = async (projectId: string, ctx: ScrumContext) => {
  const project = await prisma.scrumProject.findFirst({
    where: {
      id: projectId,
      tenantId: ctx.tenantId
    }
  });

  if (!project) {
    throw new NotFoundError('Scrum project', projectId);
  }

  return project;
};

const getActiveProjectMember = async (projectId: string, ctx: ScrumContext) =>
  prisma.scrumProjectMember.findFirst({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      membershipId: ctx.membershipId,
      status: 'active'
    },
    include: {
      employee: true
    }
  });

const ensureProjectAccess = async (projectId: string, ctx: ScrumContext) => {
  const project = await getProject(projectId, ctx);

  if (isTenantAdmin(ctx)) {
    return { project, member: null };
  }

  const member = await getActiveProjectMember(projectId, ctx);
  if (!member) {
    throw new ForbiddenError('Project membership required');
  }

  return { project, member };
};

const ensureProjectRole = async (
  projectId: string,
  ctx: ScrumContext,
  roles: ScrumProjectRole[]
) => {
  const { project, member } = await ensureProjectAccess(projectId, ctx);

  if (isTenantAdmin(ctx)) {
    return { project, member };
  }

  if (!member || !roles.includes(member.role)) {
    throw new ForbiddenError('Project role does not allow this Scrum action');
  }

  return { project, member };
};

type ScrumPrismaClient = typeof prisma | Prisma.TransactionClient;

const createActivity = async (
  input: {
    tenantId: string;
    projectId: string;
    actorMembershipId: string;
    entityType: string;
    entityId: string;
    eventType: string;
    metadata?: Prisma.InputJsonValue;
  },
  // Pass the active transaction client to write the audit event atomically with its mutation.
  client: ScrumPrismaClient = prisma
) =>
  client.scrumActivityEvent.create({
    data: {
      tenantId: input.tenantId,
      projectId: input.projectId,
      actorMembershipId: input.actorMembershipId,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      metadata: input.metadata ?? {}
    }
  });

const formatProject = (project: {
  id: string;
  projectKey: string;
  name: string;
  description: string | null;
  status: ScrumProjectStatus;
  sprintDurationWeeks: number;
  storyPointScale: ScrumStoryPointScale;
  definitionOfDone: Prisma.JsonValue;
  workingDays: Prisma.JsonValue;
  defaultHoursPerDay: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    members?: number;
    stories?: number;
    tasks?: number;
    sprints?: number;
  };
}) => ({
  id: project.id,
  projectKey: project.projectKey,
  name: project.name,
  description: project.description,
  status: project.status,
  sprintDurationWeeks: project.sprintDurationWeeks,
  storyPointScale: project.storyPointScale,
  definitionOfDone: Array.isArray(project.definitionOfDone) ? project.definitionOfDone : [],
  workingDays: Array.isArray(project.workingDays) ? project.workingDays : [],
  defaultHoursPerDay: project.defaultHoursPerDay,
  archivedAt: project.archivedAt?.toISOString() ?? null,
  counts: project._count ?? {},
  createdAt: project.createdAt.toISOString(),
  updatedAt: project.updatedAt.toISOString()
});

const formatMember = (member: {
  id: string;
  role: ScrumProjectRole;
  allocationPercent: number;
  hoursPerDay: number;
  status: ScrumProjectMemberStatus;
  employee: {
    id: string;
    displayName: string;
    email: string;
    designation: string | null;
    employmentStatus?: string;
  };
}) => ({
  id: member.id,
  role: member.role,
  allocationPercent: member.allocationPercent,
  hoursPerDay: member.hoursPerDay,
  status: member.status,
  employee: member.employee
});

const formatEpic = (epic: {
  id: string;
  name: string;
  description: string | null;
  startDate: Date | null;
  targetDate: Date | null;
  status: ScrumEpicStatus;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  ...epic,
  startDate: epic.startDate?.toISOString() ?? null,
  targetDate: epic.targetDate?.toISOString() ?? null,
  createdAt: epic.createdAt.toISOString(),
  updatedAt: epic.updatedAt.toISOString()
});

const formatStory = (story: {
  id: string;
  storyKey: string;
  title: string;
  description: string | null;
  storyType: ScrumStoryType;
  priority: ScrumPriority;
  storyPoints: number | null;
  status: ScrumStoryStatus;
  sortOrder: number;
  sprintId: string | null;
  epicId: string | null;
  acceptanceCriteria: Prisma.JsonValue;
  labels: Prisma.JsonValue;
  assignedProjectMemberId: string | null;
  assignedProjectMember?: {
    employee: {
      displayName: string;
      email: string;
    };
  } | null;
  boardColumnHint?: string | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    tasks?: number;
  };
}) => ({
  ...story,
  acceptanceCriteria: Array.isArray(story.acceptanceCriteria) ? story.acceptanceCriteria : [],
  labels: Array.isArray(story.labels) ? story.labels : [],
  assignee: story.assignedProjectMember?.employee ?? null,
  boardColumnHint: story.boardColumnHint ?? null,
  taskCount: story._count?.tasks ?? 0,
  createdAt: story.createdAt.toISOString(),
  updatedAt: story.updatedAt.toISOString()
});

const formatTask = (task: {
  id: string;
  taskKey: string;
  title: string;
  description: string | null;
  taskType: ScrumTaskType;
  status: ScrumTaskStatus;
  priority: ScrumPriority;
  originalEstimateHours: number;
  remainingEstimateHours: number;
  timeLoggedHours: number;
  isBlocked: boolean;
  blockerDescription: string | null;
  dueDate: Date | null;
  storyId: string;
  parentTaskId: string | null;
  assigneeProjectMemberId: string | null;
  assigneeProjectMember?: {
    employee: {
      displayName: string;
      email: string;
    };
  } | null;
  story?: {
    storyKey: string;
    title: string;
  };
  createdAt: Date;
  updatedAt: Date;
}) => ({
  ...task,
  assignee: task.assigneeProjectMember?.employee ?? null,
  story: task.story ?? null,
  dueDate: task.dueDate?.toISOString() ?? null,
  createdAt: task.createdAt.toISOString(),
  updatedAt: task.updatedAt.toISOString()
});

const formatStoryAttachment = (
  attachment: {
    id: string;
    storyId: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    uploadedByMembershipId: string;
    createdAt: Date;
    uploadedByMembership: {
      id: string;
      user: {
        displayName: string;
        email: string | null;
      };
      employee: {
        displayName: string;
        email: string;
      } | null;
    };
  },
  canDeleteForAll: boolean,
  ctx: ScrumContext
) => ({
  id: attachment.id,
  storyId: attachment.storyId,
  fileName: attachment.fileName,
  fileUrl: attachment.fileUrl,
  storagePath: attachment.storagePath,
  mimeType: attachment.mimeType,
  fileSizeBytes: attachment.fileSizeBytes,
  uploadedByMembershipId: attachment.uploadedByMembershipId,
  uploadedBy: formatMembershipIdentity(attachment.uploadedByMembership),
  permissions: {
    canDelete: canDeleteForAll || attachment.uploadedByMembershipId === ctx.membershipId
  },
  createdAt: attachment.createdAt.toISOString()
});

const formatTimeLog = (timeLog: {
  id: string;
  hours: number;
  logDate: Date;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    displayName: string;
    email: string;
  };
}) => ({
  id: timeLog.id,
  hours: timeLog.hours,
  logDate: timeLog.logDate.toISOString(),
  description: timeLog.description,
  employee: timeLog.employee,
  createdAt: timeLog.createdAt.toISOString(),
  updatedAt: timeLog.updatedAt.toISOString()
});

const formatActivityEvent = (event: {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  metadata: Prisma.JsonValue;
  createdAt: Date;
  actorMembership: {
    id: string;
    user: {
      displayName: string;
      email: string | null;
    };
    employee: {
      displayName: string;
      email: string;
    } | null;
  };
}) => ({
  id: event.id,
  entityType: event.entityType,
  entityId: event.entityId,
  eventType: event.eventType,
  metadata: event.metadata ?? {},
  createdAt: event.createdAt.toISOString(),
  actor: {
    membershipId: event.actorMembership.id,
    displayName: (() => {
      const employeeDisplayName = event.actorMembership.employee
        ? event.actorMembership.employee.displayName
        : null;
      if (employeeDisplayName) {
        return employeeDisplayName;
      }
      if (event.actorMembership.user.displayName) {
        return event.actorMembership.user.displayName;
      }
      if (event.actorMembership.user.email) {
        return event.actorMembership.user.email;
      }
      return 'Unknown user';
    })(),
    email: (() => {
      const employeeEmail = event.actorMembership.employee
        ? event.actorMembership.employee.email
        : null;
      if (employeeEmail) {
        return employeeEmail;
      }
      return event.actorMembership.user.email ?? '';
    })()
  }
});

const formatMembershipIdentity = (membership: {
  id: string;
  user: {
    displayName: string;
    email: string | null;
  };
  employee: {
    displayName: string;
    email: string;
  } | null;
}) => ({
  membershipId: membership.id,
  displayName: (() => {
    const employeeDisplayName = membership.employee ? membership.employee.displayName : null;
    if (employeeDisplayName) {
      return employeeDisplayName;
    }
    if (membership.user.displayName) {
      return membership.user.displayName;
    }
    if (membership.user.email) {
      return membership.user.email;
    }
    return 'Unknown user';
  })(),
  email: membership.employee ? membership.employee.email : membership.user.email ?? ''
});

const formatStoryComment = (
  comment: {
    id: string;
    storyId: string;
    body: string;
    createdAt: Date;
    updatedAt: Date;
    authorMembershipId: string;
    authorMembership: {
      id: string;
      user: {
        displayName: string;
        email: string | null;
      };
      employee: {
        displayName: string;
        email: string;
      } | null;
    };
  },
  ctx: ScrumContext
) => ({
  id: comment.id,
  storyId: comment.storyId,
  body: comment.body,
  authorMembershipId: comment.authorMembershipId,
  author: formatMembershipIdentity(comment.authorMembership),
  permissions: {
    canEdit: comment.authorMembershipId === ctx.membershipId
  },
  createdAt: comment.createdAt.toISOString(),
  updatedAt: comment.updatedAt.toISOString()
});

const formatTaskComment = (
  comment: {
    id: string;
    taskId: string;
    body: string;
    createdAt: Date;
    updatedAt: Date;
    authorMembershipId: string;
    authorMembership: {
      id: string;
      user: {
        displayName: string;
        email: string | null;
      };
      employee: {
        displayName: string;
        email: string;
      } | null;
    };
  },
  ctx: ScrumContext
) => ({
  id: comment.id,
  taskId: comment.taskId,
  body: comment.body,
  authorMembershipId: comment.authorMembershipId,
  author: formatMembershipIdentity(comment.authorMembership),
  permissions: {
    canEdit: comment.authorMembershipId === ctx.membershipId
  },
  createdAt: comment.createdAt.toISOString(),
  updatedAt: comment.updatedAt.toISOString()
});

const safeFormatCollection = <T extends { id: string }, U>(
  items: T[],
  formatter: (item: T) => U,
  logContext: {
    tenantId: string;
    storyId: string;
    label: string;
  }
) => {
  const formatted: U[] = [];

  for (const item of items) {
    try {
      formatted.push(formatter(item));
    } catch (error) {
      logger.error(
        {
          err: error,
          tenantId: logContext.tenantId,
          storyId: logContext.storyId,
          itemId: item.id,
          label: logContext.label
        },
        'Unable to format story detail record; dropping row.'
      );
    }
  }

  return formatted;
};

// All sprint/capacity date math is normalized to UTC so working-day counts and date keys
// stay stable regardless of the server timezone (previously mixed local getDay/setHours with
// UTC toISOString, which could shift dates by a day in negative-offset timezones).
const getSprintDateRange = (startDate: Date, endDate: Date) => {
  const dates: Date[] = [];
  const cursor = new Date(startDate);
  cursor.setUTCHours(0, 0, 0, 0);
  const last = new Date(endDate);
  last.setUTCHours(0, 0, 0, 0);

  while (cursor <= last) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
};

const normalizeDateKey = (value: Date) => {
  const copy = new Date(value);
  copy.setUTCHours(0, 0, 0, 0);
  return copy.toISOString().slice(0, 10);
};

const countWorkingDays = (
  startDate: Date,
  endDate: Date,
  workingDays: string[],
  excludedDateKeys: Set<string>
) =>
  getSprintDateRange(startDate, endDate).reduce((total, date) => {
    const weekday = WEEKDAY_ORDER[date.getUTCDay()];
    const key = normalizeDateKey(date);
    if (!workingDays.includes(weekday) || excludedDateKeys.has(key)) {
      return total;
    }

    return total + 1;
  }, 0);

const getDueBucket = (dueDate: Date | null | undefined, today = new Date()) => {
  if (!dueDate) {
    return 'none';
  }

  const dueKey = normalizeDateKey(dueDate);
  const todayKey = normalizeDateKey(today);
  if (dueKey === todayKey) {
    return 'today';
  }

  return dueKey < todayKey ? 'overdue' : 'upcoming';
};

const DEFAULT_WORKING_DAYS_PER_WEEK = 5;

const getProjectWorkingDayCount = (workingDays: Prisma.JsonValue | null | undefined) => {
  if (Array.isArray(workingDays)) {
    const count = workingDays.filter((value) => typeof value === 'string').length;
    return count > 0 ? count : DEFAULT_WORKING_DAYS_PER_WEEK;
  }
  return DEFAULT_WORKING_DAYS_PER_WEEK;
};

// Weekly capacity honoring the project's configured working days, so governance workload risk
// matches the sprint capacity model (calculateSprintCapacityHours) instead of assuming 5 days.
const weeklyCapacityHours = (
  member: { hoursPerDay: number; allocationPercent: number },
  workingDaysPerWeek: number
) => member.hoursPerDay * workingDaysPerWeek * (member.allocationPercent / 100);

const buildSprintBurndown = (
  sprint: {
    startDate: Date;
    endDate: Date;
    committedPoints: number;
  },
  stories: Array<{
    storyPoints: number | null;
    status: ScrumStoryStatus;
    completedAt: Date | null;
    updatedAt: Date;
  }>
) => {
  const committedPoints = stories.reduce((total, story) => total + (story.storyPoints ?? 0), 0);
  const totalDays = Math.max(
    1,
    getSprintDateRange(sprint.startDate, sprint.endDate).length - 1
  );
  const completedByDay = new Map<string, number>();

  stories
    .filter((story) => story.status === 'done' && story.storyPoints)
    .forEach((story) => {
      // Prefer the recorded completion timestamp; fall back to updatedAt for legacy rows
      // completed before completedAt existed.
      const key = (story.completedAt ?? story.updatedAt).toISOString().slice(0, 10);
      completedByDay.set(key, (completedByDay.get(key) ?? 0) + (story.storyPoints ?? 0));
    });

  let remainingActual = committedPoints;
  const points = getSprintDateRange(sprint.startDate, sprint.endDate).map((date, index) => {
    const key = date.toISOString().slice(0, 10);
    remainingActual = Math.max(0, remainingActual - (completedByDay.get(key) ?? 0));
    const idealRemaining = Math.max(
      0,
      Number(((committedPoints * (totalDays - index)) / totalDays).toFixed(2))
    );

    return {
      date: key,
      idealRemaining,
      actualRemaining: Number(remainingActual.toFixed(2))
    };
  });

  return {
    committedPoints,
    completedPoints: committedPoints - remainingActual,
    points
  };
};

const getNextStoryKey = async (tenantId: string, projectId: string, projectKey: string) => {
  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId,
      projectId,
      storyKey: {
        startsWith: `${projectKey}-`
      }
    },
    select: {
      storyKey: true
    }
  });

  const maxSuffix = stories.reduce((max, story) => {
    const suffix = Number(story.storyKey.slice(projectKey.length + 1));
    return Number.isInteger(suffix) && suffix > max ? suffix : max;
  }, 0);

    return `${projectKey}-${String(maxSuffix + 1)}`;
};

const getNextTaskKey = async (tenantId: string, storyId: string, storyKey: string) => {
  // Derive the next suffix from the highest existing key rather than a row count, so deletes
  // don't cause key reuse. Collisions under concurrency are still possible and handled by the
  // retry loop in createScrumTask.
  const tasks = await prisma.scrumTask.findMany({
    where: {
      tenantId,
      storyId,
      taskKey: {
        startsWith: `${storyKey}-`
      }
    },
    select: {
      taskKey: true
    }
  });

  const maxSuffix = tasks.reduce((max, task) => {
    const suffix = Number(task.taskKey.slice(storyKey.length + 1));
    return Number.isInteger(suffix) && suffix > max ? suffix : max;
  }, 0);

  return `${storyKey}-${String(maxSuffix + 1)}`;
};

const validateStoryPoints = (scale: ScrumStoryPointScale, points: number | null | undefined) => {
  if (!points) {
    return;
  }

  const allowed = scale === 'fibonacci' ? FIBONACCI_POINTS : LINEAR_POINTS;
  if (!allowed.includes(points)) {
    throw new ValidationError(`Story points must match the ${scale} scale`);
  }
};

export const scrumTaskManagementUtils = {
  normalizeProjectKey: (value: string) => value.trim().toUpperCase(),
  isValidProjectKey: (value: string) => PROJECT_KEY_PATTERN.test(value.trim().toUpperCase()),
  isAllowedStoryPoints: (scale: ScrumStoryPointScale, points: number) =>
    (scale === 'fibonacci' ? FIBONACCI_POINTS : LINEAR_POINTS).includes(points),
  isProjectLeadRole: (role: ScrumProjectRole) => PROJECT_LEAD_ROLES.includes(role),
  isBroadTaskRole: (role: ScrumProjectRole) => BROAD_TASK_ROLES.includes(role),
  countWorkingDays: (
    startDate: Date,
    endDate: Date,
    workingDays: string[],
    excludedDateKeys: Set<string>
  ) => countWorkingDays(startDate, endDate, workingDays, excludedDateKeys),
  getDueBucket: (dueDate: Date | null | undefined, today?: Date) => getDueBucket(dueDate, today),
  sanitizeRichTextHtml: (value: string | null | undefined) => sanitizeRichTextHtml(value)
};

export const listScrumProjects = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);

  const [canCreateProject, employee] = await Promise.all([
    canCreateScrumProject(tenantId, ctx),
    getCurrentEmployee(ctx).catch(() => null)
  ]);

  const where: Prisma.ScrumProjectWhereInput = isTenantAdmin(ctx)
    ? {
        tenantId
      }
    : {
        tenantId,
        members: {
          some: {
            membershipId: ctx.membershipId,
            status: 'active'
          }
        }
      };

  const projects = await prisma.scrumProject.findMany({
    where,
    include: {
      _count: {
        select: {
          members: true,
          stories: true,
          tasks: true,
          sprints: true
        }
      }
    },
    orderBy: [{ updatedAt: 'desc' }]
  });

  return {
    projects: projects.map(formatProject),
    canCreateProject,
    currentEmployeeId: employee?.id ?? null
  };
};

export const getScrumProject = async (projectId: string, ctx: ScrumContext) => {
  const { project } = await ensureProjectAccess(projectId, ctx);

  return {
    project: formatProject(project)
  };
};

export const createScrumProject = async (
  tenantId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  getTenantScope(tenantId, ctx);
  await ensureCanCreateProject(tenantId, ctx);

  const parsed = projectConfigSchema.parse(input);
  ensureDescriptionTextLength(parsed.description);
  const description = sanitizeRichTextHtml(parsed.description);
  const employee = await getCurrentEmployee(ctx).catch(() => null);

  try {
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.scrumProject.create({
        data: {
          tenantId,
          projectKey: parsed.projectKey,
          name: parsed.name,
          description,
          sprintDurationWeeks: parsed.sprintDurationWeeks,
          storyPointScale: parsed.storyPointScale,
          definitionOfDone: parsed.definitionOfDone,
          workingDays: parsed.workingDays,
          defaultHoursPerDay: parsed.defaultHoursPerDay,
          createdByMembershipId: ctx.membershipId
        }
      });

      if (employee?.membershipId) {
        await tx.scrumProjectMember.create({
          data: {
            tenantId,
            projectId: created.id,
            membershipId: employee.membershipId,
            employeeId: employee.id,
            role: 'scrum_master',
            allocationPercent: 100,
            hoursPerDay: parsed.defaultHoursPerDay
          }
        });
      }

      await tx.scrumActivityEvent.create({
        data: {
          tenantId,
          projectId: created.id,
          actorMembershipId: ctx.membershipId,
          entityType: 'project',
          entityId: created.id,
          eventType: 'scrum_project_created',
          metadata: {
            projectKey: created.projectKey
          }
        }
      });

      return created;
    });

    return {
      project: formatProject(project)
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictError('Project key already exists for this tenant');
    }
    throw error;
  }
};

export const updateScrumProject = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  await ensureProjectRole(projectId, ctx, PROJECT_LEAD_ROLES);
  const parsed = updateProjectSchema.parse(input);
  ensureDescriptionTextLength(parsed.description);
  const description = sanitizeRichTextHtml(parsed.description);

  const project = await prisma.$transaction(async (tx) => {
    const updated = await tx.scrumProject.update({
      where: {
        id: projectId
      },
      data: {
        name: parsed.name,
        description,
        sprintDurationWeeks: parsed.sprintDurationWeeks,
        storyPointScale: parsed.storyPointScale,
        definitionOfDone: parsed.definitionOfDone,
        workingDays: parsed.workingDays,
        defaultHoursPerDay: parsed.defaultHoursPerDay
      },
      include: {
        _count: {
          select: {
            members: true,
            stories: true,
            tasks: true,
            sprints: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'project',
        entityId: updated.id,
        eventType: 'scrum_project_settings_changed'
      },
      tx
    );

    return updated;
  });

  return {
    project: formatProject(project)
  };
};

export const archiveScrumProject = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Only tenant admins can archive Scrum projects');
  }

  const parsed = archiveProjectSchema.parse(input);
  await getProject(projectId, ctx);

  const project = await prisma.$transaction(async (tx) => {
    const updated = await tx.scrumProject.update({
      where: {
        id: projectId
      },
      data: {
        status: 'archived',
        archivedAt: new Date()
      },
      include: {
        _count: {
          select: {
            members: true,
            stories: true,
            tasks: true,
            sprints: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'project',
        entityId: updated.id,
        eventType: 'scrum_project_archived',
        metadata: {
          reason: parsed.reason
        }
      },
      tx
    );

    return updated;
  });

  return {
    project: formatProject(project)
  };
};

export const getScrumProjectWorkspace = async (projectId: string, ctx: ScrumContext) => {
  const { project, member } = await ensureProjectAccess(projectId, ctx);
  const [members, sprints, epics, stories, tasks] = await Promise.all([
    prisma.scrumProjectMember.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: 'active'
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            designation: true
          }
        }
      },
      orderBy: [{ joinedAt: 'asc' }]
    }),
    prisma.scrumSprint.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: {
          not: 'cancelled'
        }
      },
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }]
    }),
    prisma.scrumEpic.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: {
          not: 'archived'
        }
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    }),
    prisma.scrumStory.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: {
          not: 'archived'
        }
      },
      include: {
        assignedProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        _count: {
          select: {
            tasks: true
          }
        }
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    }),
    prisma.scrumTask.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }]
    })
  ]);
  const storyBoardColumnHints = new Map<string, string>();
  if (stories.length) {
    const recentStoryStatusActivity = await prisma.scrumActivityEvent.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        entityType: 'story',
        entityId: {
          in: stories.map((story) => story.id)
        },
        eventType: 'scrum_story_status_updated'
      },
      select: {
        entityId: true,
        metadata: true,
        createdAt: true
      },
      orderBy: [{ createdAt: 'desc' }]
    });

    for (const activity of recentStoryStatusActivity) {
      if (storyBoardColumnHints.has(activity.entityId)) {
        continue;
      }
      const metadata =
        activity.metadata && typeof activity.metadata === 'object' && !Array.isArray(activity.metadata)
          ? (activity.metadata as Record<string, unknown>)
          : null;
      const boardColumn =
        metadata && typeof metadata.boardColumn === 'string' ? metadata.boardColumn : null;
      if (boardColumn) {
        storyBoardColumnHints.set(activity.entityId, boardColumn);
      }
    }
  }

  const activeSprint = sprints.find((sprint) => sprint.status === 'active') ?? null;

  const activeSprintStories = activeSprint
    ? stories.filter((story) => story.sprintId === activeSprint.id)
    : [];
  const completedPoints = activeSprintStories
    .filter((story) => story.status === 'done')
    .reduce((total, story) => total + (story.storyPoints ?? 0), 0);
  const committedPoints = activeSprintStories.reduce(
    (total, story) => total + (story.storyPoints ?? 0),
    0
  );

  return {
    project: formatProject(project),
    currentMember: member ? formatMember(member) : null,
    permissions: {
      canManageBacklog: isTenantAdmin(ctx) || hasProjectRole(member, BACKLOG_OWNER_ROLES),
      canPlanSprintScope: isTenantAdmin(ctx) || Boolean(member),
      canManageSprints: isTenantAdmin(ctx) || hasProjectRole(member, PROJECT_LEAD_ROLES),
      canManageMembers: isTenantAdmin(ctx) || hasProjectRole(member, PROJECT_LEAD_ROLES),
      canManageSettings: isTenantAdmin(ctx) || hasProjectRole(member, PROJECT_LEAD_ROLES),
      canArchive: isTenantAdmin(ctx)
    },
    members: members.map(formatMember),
    sprints: sprints.map(formatSprint),
    epics: epics.map(formatEpic),
    activeSprint: activeSprint
      ? {
          id: activeSprint.id,
          name: activeSprint.name,
          goal: activeSprint.goal,
          startDate: activeSprint.startDate.toISOString(),
          endDate: activeSprint.endDate.toISOString(),
          capacityHours: activeSprint.capacityHours,
          committedPoints: activeSprint.committedPoints,
          completedPoints: activeSprint.completedPoints
        }
      : null,
    stories: stories.map((story) =>
      formatStory({
        ...story,
        boardColumnHint: storyBoardColumnHints.get(story.id) ?? null
      })
    ),
    tasks: tasks.map(formatTask),
    dashboard: {
      totalStories: stories.length,
      backlogStories: stories.filter((story) => story.status === 'backlog').length,
      doneStories: stories.filter((story) => story.status === 'done').length,
      totalTasks: tasks.length,
      blockedTasks: tasks.filter((task) => task.isBlocked || task.status === 'blocked').length,
      committedPoints,
      completedPoints
    }
  };
};

export const getScrumProjectDashboard = async (projectId: string, ctx: ScrumContext) => {
  const workspace = await getScrumProjectWorkspace(projectId, ctx);

  return {
    project: workspace.project,
    activeSprint: workspace.activeSprint,
    dashboard: workspace.dashboard
  };
};

export const listScrumProjectMembers = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectAccess(projectId, ctx);

  const members = await prisma.scrumProjectMember.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: {
        not: 'removed'
      }
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          designation: true
        }
      }
    },
    orderBy: [{ joinedAt: 'asc' }]
  });

  return {
    members: members.map(formatMember)
  };
};

export const listAssignableEmployees = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectRole(projectId, ctx, PROJECT_LEAD_ROLES);

  const employees = await prisma.employee.findMany({
    where: {
      tenantId: ctx.tenantId,
      membershipId: {
        not: null
      },
      employmentStatus: {
        not: 'terminated'
      }
    },
    select: {
      id: true,
      membershipId: true,
      displayName: true,
      email: true,
      designation: true
    },
    orderBy: {
      displayName: 'asc'
    }
  });

  return { employees };
};

export const addScrumProjectMember = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const { project } = await ensureProjectRole(projectId, ctx, PROJECT_LEAD_ROLES);
  const parsed = addMemberSchema.parse(input);
  const employee = await prisma.employee.findFirst({
    where: {
      id: parsed.employeeId,
      tenantId: ctx.tenantId,
      membershipId: {
        not: null
      },
      employmentStatus: {
        not: 'terminated'
      }
    }
  });

  if (!employee?.membershipId) {
    throw new ValidationError('Project member must be an active employee with login access');
  }

  // Capture the narrowed (non-null) membershipId so it stays `string` inside the closure below;
  // TypeScript does not preserve property narrowing across a nested function boundary.
  const employeeMembershipId = employee.membershipId;

  const member = await prisma.$transaction(async (tx) => {
    const upserted = await tx.scrumProjectMember.upsert({
      where: {
        tenantId_projectId_membershipId: {
          tenantId: ctx.tenantId,
          projectId,
          membershipId: employeeMembershipId
        }
      },
      create: {
        tenantId: ctx.tenantId,
        projectId,
        membershipId: employeeMembershipId,
        employeeId: employee.id,
        role: parsed.role,
        allocationPercent: parsed.allocationPercent,
        hoursPerDay: parsed.hoursPerDay
      },
      update: {
        role: parsed.role,
        allocationPercent: parsed.allocationPercent,
        hoursPerDay: parsed.hoursPerDay,
        status: 'active',
        removedAt: null
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            designation: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'project_member',
        entityId: upserted.id,
        eventType: 'scrum_project_member_upserted',
        metadata: {
          role: upserted.role
        }
      },
      tx
    );

    return upserted;
  });

  await notifyScrumEvent({
    tenantId: ctx.tenantId,
    actorMembershipId: ctx.membershipId,
    recipientMembershipIds: [member.membershipId],
    entityType: 'scrum_project',
    entityId: project.id,
    title: `Added to ${project.name}`,
    message: `You were added to ${project.projectKey} as ${member.role.replaceAll('_', ' ')}.`,
    actionUrl: `/ess/projects/${project.id}`,
    eventType: 'scrum_project_member_added'
  });

  return {
    member: formatMember(member)
  };
};

export const updateScrumProjectMember = async (
  memberId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = updateMemberSchema.parse(input);
  const member = await prisma.scrumProjectMember.findFirst({
    where: {
      id: memberId,
      tenantId: ctx.tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          designation: true
        }
      }
    }
  });

  if (!member) {
    throw new NotFoundError('Scrum project member', memberId);
  }

  await ensureProjectRole(member.projectId, ctx, PROJECT_LEAD_ROLES);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumProjectMember.update({
      where: {
        id: memberId
      },
      data: {
        role: parsed.role,
        allocationPercent: parsed.allocationPercent,
        hoursPerDay: parsed.hoursPerDay
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            designation: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: member.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'project_member',
        entityId: next.id,
        eventType: 'scrum_project_member_updated',
        metadata: {
          role: next.role
        }
      },
      tx
    );

    return next;
  });

  return {
    member: formatMember(updated)
  };
};

export const removeScrumProjectMember = async (
  memberId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = archiveProjectSchema.parse(input);
  const member = await prisma.scrumProjectMember.findFirst({
    where: {
      id: memberId,
      tenantId: ctx.tenantId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          email: true,
          designation: true
        }
      }
    }
  });

  if (!member) {
    throw new NotFoundError('Scrum project member', memberId);
  }

  await ensureProjectRole(member.projectId, ctx, PROJECT_LEAD_ROLES);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumProjectMember.update({
      where: {
        id: memberId
      },
      data: {
        status: 'removed',
        removedAt: new Date()
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            designation: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: member.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'project_member',
        entityId: next.id,
        eventType: 'scrum_project_member_removed',
        metadata: {
          reason: parsed.reason
        }
      },
      tx
    );

    return next;
  });

  return {
    member: formatMember(updated)
  };
};

export const createScrumEpic = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  await ensureProjectRole(projectId, ctx, PROJECT_LEAD_ROLES);
  const parsed = epicSchema.parse(input);
  const epic = await prisma.scrumEpic.create({
    data: {
      tenantId: ctx.tenantId,
      projectId,
      name: parsed.name,
      description: parsed.description ?? null,
      startDate: parseDate(parsed.startDate, 'startDate'),
      targetDate: parseDate(parsed.targetDate, 'targetDate')
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'epic',
    entityId: epic.id,
    eventType: 'scrum_epic_created'
  });

  return { epic };
};

export const listScrumEpics = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectAccess(projectId, ctx);

  const epics = await prisma.scrumEpic.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: {
        not: 'archived'
      }
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
  });

  return { epics: epics.map(formatEpic) };
};

export const updateScrumEpic = async (
  epicId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = epicSchema.parse(input);
  const epic = await prisma.scrumEpic.findFirst({
    where: {
      id: epicId,
      tenantId: ctx.tenantId
    }
  });

  if (!epic) {
    throw new NotFoundError('Scrum epic', epicId);
  }

  await ensureProjectRole(epic.projectId, ctx, PROJECT_LEAD_ROLES);

  const updated = await prisma.scrumEpic.update({
    where: {
      id: epicId
    },
    data: {
      name: parsed.name,
      description: parsed.description ?? null,
      startDate: parseDate(parsed.startDate, 'startDate'),
      targetDate: parseDate(parsed.targetDate, 'targetDate')
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: epic.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'epic',
    entityId: updated.id,
    eventType: 'scrum_epic_updated'
  });

  return { epic: formatEpic(updated) };
};

export const listScrumBacklog = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectAccess(projectId, ctx);

  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: {
        not: 'archived'
      }
    },
    include: {
      assignedProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      _count: {
        select: {
          tasks: true
        }
      }
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
  });

  return { stories: stories.map(formatStory) };
};

export const createScrumStory = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const { project } = await ensureProjectRole(projectId, ctx, BACKLOG_OWNER_ROLES);
  const parsed = storySchema.parse(input);
  ensureDescriptionTextLength(parsed.description, 'Description', 5000);
  const description = sanitizeRichTextHtml(parsed.description);
  validateStoryPoints(project.storyPointScale, parsed.storyPoints);

  if (parsed.epicId) {
    const epicExists = await prisma.scrumEpic.count({
      where: {
        id: parsed.epicId,
        tenantId: ctx.tenantId,
        projectId
      }
    });
    if (!epicExists) {
      throw new NotFoundError('Scrum epic', parsed.epicId);
    }
  }

  const sortOrder = await prisma.scrumStory.count({
    where: {
      tenantId: ctx.tenantId,
      projectId
    }
  });

  let story;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const storyKey = await getNextStoryKey(ctx.tenantId, projectId, project.projectKey);
    try {
      story = await prisma.$transaction(async (tx) => {
        const created = await tx.scrumStory.create({
          data: {
            tenantId: ctx.tenantId,
            projectId,
            epicId: parsed.epicId ?? null,
            storyKey,
            title: parsed.title,
            description,
            storyType: parsed.storyType,
            priority: parsed.priority,
            storyPoints: parsed.storyPoints ?? null,
            acceptanceCriteria: parsed.acceptanceCriteria,
            labels: parsed.labels,
            sortOrder,
            assignedProjectMemberId: parsed.assignedProjectMemberId ?? null,
            createdByMembershipId: ctx.membershipId,
            status:
              parsed.storyPoints && parsed.acceptanceCriteria.length > 0
                ? 'sprint_ready'
                : 'backlog'
          },
          include: {
            _count: {
              select: {
                tasks: true
              }
            }
          }
        });

        await createActivity(
          {
            tenantId: ctx.tenantId,
            projectId,
            actorMembershipId: ctx.membershipId,
            entityType: 'story',
            entityId: created.id,
            eventType: 'scrum_story_created'
          },
          tx
        );

        return created;
      });
      break;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          continue;
        }
        if (error.code === 'P2003') {
          throw new ValidationError('Story references an invalid project relation (epic/member/user).');
        }
        if (error.code === 'P2025') {
          throw new NotFoundError('Related Scrum resource');
        }
      }
      throw error;
    }
  }

  if (!story) {
    throw new ConflictError('Story key conflict. Please try again.');
  }

  return {
    story: formatStory(story)
  };
};

export const updateScrumStory = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const existing = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      project: true
    }
  });
  if (!existing) {
    throw new NotFoundError('Scrum story', storyId);
  }

  const { project } = await ensureProjectRole(existing.projectId, ctx, BACKLOG_OWNER_ROLES);
  const parsed = storySchema.parse(input);
  ensureDescriptionTextLength(parsed.description, 'Description', 5000);
  const description = sanitizeRichTextHtml(parsed.description);
  validateStoryPoints(project.storyPointScale, parsed.storyPoints);

  if (parsed.epicId) {
    const epicExists = await prisma.scrumEpic.count({
      where: {
        id: parsed.epicId,
        tenantId: ctx.tenantId,
        projectId: existing.projectId
      }
    });
    if (!epicExists) {
      throw new NotFoundError('Scrum epic', parsed.epicId);
    }
  }

  let story;
  try {
    story = await prisma.$transaction(async (tx) => {
      const updated = await tx.scrumStory.update({
        where: {
          id: storyId
        },
        data: {
          epicId: parsed.epicId ?? null,
          title: parsed.title,
          description,
          storyType: parsed.storyType,
          priority: parsed.priority,
          storyPoints: parsed.storyPoints ?? null,
          acceptanceCriteria: parsed.acceptanceCriteria,
          labels: parsed.labels,
          assignedProjectMemberId: parsed.assignedProjectMemberId ?? null,
          status:
            existing.status === 'done' || existing.status === 'in_sprint'
              ? existing.status
              : parsed.storyPoints && parsed.acceptanceCriteria.length > 0
                ? 'sprint_ready'
                : 'backlog'
        },
        include: {
          _count: {
            select: {
              tasks: true
            }
          }
        }
      });

      await createActivity(
        {
          tenantId: ctx.tenantId,
          projectId: existing.projectId,
          actorMembershipId: ctx.membershipId,
          entityType: 'story',
          entityId: updated.id,
          eventType: 'scrum_story_updated'
        },
        tx
      );

      return updated;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2003') {
        throw new ValidationError('Story references an invalid project relation (epic/member/user).');
      }
      if (error.code === 'P2025') {
        throw new NotFoundError('Scrum story', storyId);
      }
    }
    throw error;
  }

  if (story.sprintId) {
    await refreshSprintPoints(story.sprintId, ctx.tenantId);
  }

  return {
    story: formatStory(story)
  };
};

export const reorderScrumStories = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  await ensureProjectRole(projectId, ctx, BACKLOG_OWNER_ROLES);
  const parsed = storyReorderSchema.parse(input);

  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      id: {
        in: parsed.storyIds
      }
    },
    select: {
      id: true
    }
  });

  if (stories.length !== parsed.storyIds.length) {
    throw new ValidationError('All reordered stories must belong to the same project');
  }

  await prisma.$transaction(async (tx) => {
    await Promise.all(
      parsed.storyIds.map((storyId, index) =>
        tx.scrumStory.update({
          where: {
            id: storyId
          },
          data: {
            sortOrder: index
          }
        })
      )
    );

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'story',
        entityId: projectId,
        eventType: 'scrum_story_reordered'
      },
      tx
    );
  });

  return listScrumBacklog(projectId, ctx);
};

export const estimateScrumStory = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = storyEstimateSchema.parse(input);
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      project: true,
      assignedProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      _count: {
        select: {
          tasks: true
        }
      }
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  await ensureProjectRole(story.projectId, ctx, BACKLOG_OWNER_ROLES);
  validateStoryPoints(story.project.storyPointScale, parsed.storyPoints);

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumStory.update({
      where: {
        id: storyId
      },
      data: {
        storyPoints: parsed.storyPoints,
        status:
          story.status === 'done' || story.status === 'in_sprint'
            ? story.status
            : (Array.isArray(story.acceptanceCriteria) ? story.acceptanceCriteria.length : 0) > 0
              ? 'sprint_ready'
              : 'backlog'
      },
      include: {
        assignedProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        _count: {
          select: {
            tasks: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: story.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'story',
        entityId: next.id,
        eventType: 'scrum_story_estimated',
        metadata: {
          storyPoints: parsed.storyPoints
        }
      },
      tx
    );

    return next;
  });

  if (updated.sprintId) {
    await refreshSprintPoints(updated.sprintId, ctx.tenantId);
  }

  return { story: formatStory(updated) };
};

export const createScrumSprint = async (
  projectId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  await ensureProjectRole(projectId, ctx, PROJECT_LEAD_ROLES);
  const parsed = sprintSchema.parse(input);
  const startDate = parseDate(parsed.startDate, 'startDate');
  const endDate = parseDate(parsed.endDate, 'endDate');
  if (!startDate || !endDate || startDate > endDate) {
    throw new ValidationError('Sprint start date must be on or before end date');
  }

  const sprintNumber =
    (await prisma.scrumSprint.count({
      where: {
        tenantId: ctx.tenantId,
        projectId
      }
    })) + 1;

  const capacityHours = await calculateSprintCapacityHours(projectId, startDate, endDate, ctx);
  const sprint = await prisma.$transaction(async (tx) => {
    const created = await tx.scrumSprint.create({
      data: {
        tenantId: ctx.tenantId,
        projectId,
        sprintNumber,
        name: parsed.name ?? `Sprint ${String(sprintNumber)}`,
        goal: parsed.goal,
        startDate,
        endDate,
        capacityHours
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'sprint',
        entityId: created.id,
        eventType: 'scrum_sprint_created'
      },
      tx
    );

    return created;
  });

  return { sprint: formatSprint(sprint) };
};

export const listScrumSprints = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectAccess(projectId, ctx);

  const sprints = await prisma.scrumSprint.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: {
        not: 'cancelled'
      }
    },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }]
  });

  return {
    sprints: sprints.map(formatSprint)
  };
};

const formatSprint = (sprint: {
  id: string;
  sprintNumber: number;
  name: string;
  goal: string;
  startDate: Date;
  endDate: Date;
  status: ScrumSprintStatus;
  capacityHours: number;
  committedPoints: number;
  completedPoints: number;
}) => ({
  ...sprint,
  startDate: sprint.startDate.toISOString(),
  endDate: sprint.endDate.toISOString()
});

const calculateSprintCapacityHours = async (
  projectId: string,
  startDate: Date,
  endDate: Date,
  ctx: ScrumContext
) => {
  const project = await prisma.scrumProject.findFirst({
    where: {
      id: projectId,
      tenantId: ctx.tenantId
    },
    select: {
      workingDays: true
    }
  });

  const members = await prisma.scrumProjectMember.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: 'active'
    },
    include: {
      employee: {
        select: {
          id: true,
          departmentId: true
        }
      }
    }
  });

  const holidayCandidates = await prisma.holiday.findMany({
    where: {
      tenantId: ctx.tenantId,
      holidayDate: {
        gte: startDate,
        lte: endDate
      }
    },
    select: {
      holidayDate: true,
      scope: true,
      departmentId: true
    }
  });

  const leaveRequests = await prisma.leaveRequest.findMany({
    where: {
      tenantId: ctx.tenantId,
      employeeId: {
        in: members.map((member) => member.employeeId)
      },
      status: 'approved',
      startDate: {
        lte: endDate
      },
      endDate: {
        gte: startDate
      }
    },
    select: {
      employeeId: true,
      startDate: true,
      endDate: true
    }
  });

  const configuredWorkingDays = Array.isArray(project?.workingDays)
    ? project.workingDays.filter((value): value is string => typeof value === 'string')
    : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

  return members.reduce((total, member) => {
    const excludedDateKeys = new Set<string>();

    holidayCandidates.forEach((holiday) => {
      if (holiday.scope === 'tenant') {
        excludedDateKeys.add(normalizeDateKey(holiday.holidayDate));
        return;
      }

      if (holiday.departmentId === member.employee.departmentId) {
        excludedDateKeys.add(normalizeDateKey(holiday.holidayDate));
      }
    });

    leaveRequests
      .filter((leave) => leave.employeeId === member.employeeId)
      .forEach((leave) => {
        getSprintDateRange(leave.startDate, leave.endDate).forEach((date) => {
          excludedDateKeys.add(normalizeDateKey(date));
        });
      });

    const memberWorkingDays = countWorkingDays(
      startDate,
      endDate,
      configuredWorkingDays,
      excludedDateKeys
    );

    return (
      total +
      memberWorkingDays * member.hoursPerDay * (member.allocationPercent / 100)
    );
  }, 0);
};

export const moveStoryToSprint = async (
  storyId: string,
  sprintId: string,
  ctx: ScrumContext
) => {
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      project: true
    }
  });
  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }
  await ensureProjectAccess(story.projectId, ctx);

  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId,
      projectId: story.projectId,
      status: {
        not: 'completed'
      }
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }

  const updated = await prisma.scrumStory.update({
    where: {
      id: storyId
    },
    data: {
      sprintId,
      status: 'sprint_ready',
      completedAt: null
    },
    include: {
      _count: {
        select: {
          tasks: true
        }
      }
    }
  });

  await refreshSprintPoints(sprintId, ctx.tenantId);
  return { story: formatStory(updated) };
};

export const removeStoryFromSprint = async (storyId: string, ctx: ScrumContext) => {
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      assignedProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      _count: {
        select: {
          tasks: true
        }
      }
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  await ensureProjectAccess(story.projectId, ctx);

  const priorSprintId = story.sprintId;
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumStory.update({
      where: {
        id: storyId
      },
      data: {
        sprintId: null,
        status:
          (Array.isArray(story.acceptanceCriteria) ? story.acceptanceCriteria.length : 0) > 0 &&
          story.storyPoints
            ? 'sprint_ready'
            : 'backlog',
        completedAt: null
      },
      include: {
        assignedProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        _count: {
          select: {
            tasks: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: story.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'story',
        entityId: next.id,
        eventType: 'scrum_story_removed_from_sprint'
      },
      tx
    );

    return next;
  });

  if (priorSprintId) {
    await refreshSprintPoints(priorSprintId, ctx.tenantId);
  }

  return { story: formatStory(updated) };
};

export const updateScrumStoryBoardStatus = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = storyBoardStatusSchema.parse(input);
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      assignedProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      _count: {
        select: {
          tasks: true
        }
      }
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  await ensureProjectAccess(story.projectId, ctx);

  const activeSprint = await prisma.scrumSprint.findFirst({
    where: {
      tenantId: ctx.tenantId,
      projectId: story.projectId,
      status: 'active'
    },
    select: {
      id: true
    }
  });

  if (!activeSprint) {
    throw new ConflictError('No active sprint available for board updates');
  }

  if (story.sprintId !== activeSprint.id) {
    throw new ValidationError('Story must belong to the active sprint for board status updates');
  }

  let currentBoardColumnHint: string | null = null;
  if (parsed.boardColumn) {
    const latestStatusActivity = await prisma.scrumActivityEvent.findFirst({
      where: {
        tenantId: ctx.tenantId,
        projectId: story.projectId,
        entityType: 'story',
        entityId: storyId,
        eventType: 'scrum_story_status_updated'
      },
      select: {
        metadata: true
      },
      orderBy: [{ createdAt: 'desc' }]
    });

    const latestMetadata =
      latestStatusActivity?.metadata &&
      typeof latestStatusActivity.metadata === 'object' &&
      !Array.isArray(latestStatusActivity.metadata)
        ? (latestStatusActivity.metadata as Record<string, unknown>)
        : null;

    currentBoardColumnHint =
      latestMetadata && typeof latestMetadata.boardColumn === 'string'
        ? latestMetadata.boardColumn
        : null;
  }

  if (story.status === parsed.status && currentBoardColumnHint === (parsed.boardColumn ?? null)) {
    return {
      story: formatStory({
        ...story,
        boardColumnHint: currentBoardColumnHint
      })
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next =
      story.status === parsed.status
        ? story
        : await tx.scrumStory.update({
            where: {
              id: storyId
            },
            data: {
              status: parsed.status,
              // Track the moment a story reaches done so the burndown can plot true completion timing
              // instead of updatedAt (which drifts on any later edit). Cleared if it leaves done.
              completedAt: parsed.status === 'done' ? new Date() : null
            },
            include: {
              assignedProjectMember: {
                include: {
                  employee: {
                    select: {
                      displayName: true,
                      email: true
                    }
                  }
                }
              },
              _count: {
                select: {
                  tasks: true
                }
              }
            }
          });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: story.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'story',
        entityId: storyId,
        eventType: 'scrum_story_status_updated',
        metadata: {
          source: 'board',
          fromStatus: story.status,
          toStatus: parsed.status,
          boardColumn: parsed.boardColumn ?? null
        }
      },
      tx
    );

    return next;
  });

  return { story: formatStory(updated) };
};

export const getScrumStoryDetail = async (storyId: string, ctx: ScrumContext) => {
  type StoryDetailRecord = Parameters<typeof formatStory>[0] & {
    tenantId: string;
    projectId: string;
  };

  let story: StoryDetailRecord | null = null;
  try {
    story = await prisma.scrumStory.findFirst({
      where: {
        id: storyId,
        tenantId: ctx.tenantId
      },
      include: {
        assignedProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        _count: {
          select: {
            tasks: true
          }
        }
      }
    });
  } catch (error) {
    logger.error(
      {
        err: error,
        tenantId: ctx.tenantId,
        storyId
      },
      'Unable to load story detail with related data; retrying with base story record.'
    );

    story = await prisma.scrumStory.findFirst({
      where: {
        id: storyId,
        tenantId: ctx.tenantId
      }
    });
  }

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  const { member } = await ensureProjectAccess(story.projectId, ctx);
  const canManageAnyTask =
    isTenantAdmin(ctx) || Boolean(member && BROAD_TASK_ROLES.includes(member.role));
  const canManageStoryAttachments = isTenantAdmin(ctx) || Boolean(member);
  const canDeleteAnyStoryAttachment =
    isTenantAdmin(ctx) || Boolean(member && PROJECT_LEAD_ROLES.includes(member.role));
  type StoryTaskRecord = Parameters<typeof formatTask>[0] & {
    assigneeProjectMember?: {
      membershipId: string;
      employee: {
        displayName: string;
        email: string;
      };
    } | null;
    story?: {
      storyKey: string;
      title: string;
    } | null;
  };
  type StoryAttachmentRecord = Parameters<typeof formatStoryAttachment>[0];
  type StoryCommentRecord = Parameters<typeof formatStoryComment>[0];

  let tasks: StoryTaskRecord[] = [];
  try {
    tasks = await prisma.scrumTask.findMany({
      where: {
        tenantId: ctx.tenantId,
        storyId
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }]
    });
  } catch (error) {
    logger.error(
      {
        err: error,
        tenantId: ctx.tenantId,
        storyId
      },
      'Unable to load story tasks with related data; retrying with base task records.'
    );

    try {
      tasks = await prisma.scrumTask.findMany({
        where: {
          tenantId: ctx.tenantId,
          storyId
        },
        orderBy: [{ updatedAt: 'desc' }]
      });
    } catch (fallbackError) {
      logger.error(
        {
          err: fallbackError,
          tenantId: ctx.tenantId,
          storyId
        },
        'Unable to load base story tasks; returning empty task list.'
      );
    }
  }

  let comments: StoryCommentRecord[] = [];
  try {
    comments = await prisma.scrumStoryComment.findMany({
      where: {
        tenantId: ctx.tenantId,
        storyId
      },
      include: {
        authorMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            },
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: [{ createdAt: 'asc' }]
    });
  } catch (error) {
    logger.error(
      {
        err: error,
        tenantId: ctx.tenantId,
        storyId
      },
      'Unable to load story comments; returning empty list.'
    );
  }

  let attachments: StoryAttachmentRecord[] = [];
  try {
    attachments = await prisma.scrumStoryAttachment.findMany({
      where: {
        tenantId: ctx.tenantId,
        storyId
      },
      include: {
        uploadedByMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            },
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: [{ createdAt: 'desc' }]
    });
  } catch (error) {
    logger.error(
      {
        err: error,
        tenantId: ctx.tenantId,
        storyId
      },
      'Unable to load story attachments; returning empty list.'
    );
  }

  const taskIds = tasks.map((task) => task.id);
  let timeLogs: Array<{
    id: string;
    hours: number;
    logDate: Date;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
    employee: {
      displayName: string;
      email: string;
    };
  }> = [];

  if (taskIds.length) {
    try {
      timeLogs = await prisma.scrumTimeLog.findMany({
        where: {
          tenantId: ctx.tenantId,
          projectId: story.projectId,
          taskId: {
            in: taskIds
          }
        },
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        },
        orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }],
        take: 100
      });
    } catch (error) {
      logger.error(
        {
          err: error,
          tenantId: ctx.tenantId,
          storyId
        },
        'Unable to load story time logs; returning empty list.'
      );
    }
  }

  const activityFilters: Prisma.ScrumActivityEventWhereInput[] = [
    {
      entityType: 'story',
      entityId: storyId
    }
  ];

  if (taskIds.length) {
    activityFilters.push({
      entityType: 'task',
      entityId: {
        in: taskIds
      }
    });
  }

  let activity: Array<{
    id: string;
    entityType: string;
    entityId: string;
    eventType: string;
    metadata: Prisma.JsonValue;
    createdAt: Date;
    actorMembership: {
      id: string;
      user: {
        displayName: string;
        email: string | null;
      };
      employee: {
        displayName: string;
        email: string;
      } | null;
    };
  }> = [];

  try {
    activity = await prisma.scrumActivityEvent.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId: story.projectId,
        OR: activityFilters
      },
      include: {
        actorMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            },
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 40
    });
  } catch (error) {
    logger.error(
      {
        err: error,
        tenantId: ctx.tenantId,
        storyId
      },
      'Unable to load story activity; returning empty list.'
    );
  }

  const formattedStory = formatStory(story);
  const formattedTasks = safeFormatCollection(
    tasks,
    (task) => {
      const isAssignee = task.assigneeProjectMember?.membershipId === ctx.membershipId;
      return {
        ...formatTask(task),
        permissions: {
          canEdit: canManageAnyTask || isAssignee,
          canAssign: canManageAnyTask,
          canManageBlockers: canManageAnyTask || isAssignee,
          canLogTime: isTenantAdmin(ctx) || Boolean(member)
        }
      };
    },
    {
      tenantId: ctx.tenantId,
      storyId,
      label: 'task'
    }
  );
  const formattedAttachments = safeFormatCollection(
    attachments,
    (attachment) => formatStoryAttachment(attachment, canDeleteAnyStoryAttachment, ctx),
    {
      tenantId: ctx.tenantId,
      storyId,
      label: 'attachment'
    }
  );
  const formattedComments = safeFormatCollection(
    comments,
    (comment) => formatStoryComment(comment, ctx),
    {
      tenantId: ctx.tenantId,
      storyId,
      label: 'comment'
    }
  );
  const formattedTimeLogs = safeFormatCollection(
    timeLogs,
    formatTimeLog,
    {
      tenantId: ctx.tenantId,
      storyId,
      label: 'time_log'
    }
  );
  const formattedActivity = safeFormatCollection(
    activity,
    formatActivityEvent,
    {
      tenantId: ctx.tenantId,
      storyId,
      label: 'activity'
    }
  );

  return {
    story: formattedStory,
    tasks: formattedTasks,
    attachments: formattedAttachments,
    comments: formattedComments,
    timeLogs: formattedTimeLogs,
    activity: formattedActivity,
    permissions: {
      canEditStory: isTenantAdmin(ctx) || hasProjectRole(member, BACKLOG_OWNER_ROLES),
      canMoveStatus: isTenantAdmin(ctx) || Boolean(member),
      canCreateTask: isTenantAdmin(ctx) || Boolean(member),
      canComment: isTenantAdmin(ctx) || Boolean(member),
      canManageAttachments: canManageStoryAttachments
    }
  };
};

export const listScrumStoryComments = async (storyId: string, ctx: ScrumContext) => {
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  await ensureProjectAccess(story.projectId, ctx);

  const comments = await prisma.scrumStoryComment.findMany({
    where: {
      tenantId: ctx.tenantId,
      storyId
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: [{ createdAt: 'asc' }]
  });

  return {
    comments: comments.map((comment) => formatStoryComment(comment, ctx))
  };
};

export const createScrumStoryComment = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = commentSchema.parse(input);
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  await ensureProjectAccess(story.projectId, ctx);

  const comment = await prisma.scrumStoryComment.create({
    data: {
      tenantId: ctx.tenantId,
      projectId: story.projectId,
      storyId,
      authorMembershipId: ctx.membershipId,
      body: parsed.body
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: story.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'story',
    entityId: storyId,
    eventType: 'scrum_story_comment_added'
  });

  return {
    comment: formatStoryComment(comment, ctx)
  };
};

export const updateScrumStoryComment = async (
  storyId: string,
  commentId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = commentSchema.parse(input);
  const comment = await prisma.scrumStoryComment.findFirst({
    where: {
      id: commentId,
      storyId,
      tenantId: ctx.tenantId
    },
    include: {
      story: {
        select: {
          projectId: true
        }
      }
    }
  });

  if (!comment) {
    throw new NotFoundError('Scrum story comment', commentId);
  }

  await ensureProjectAccess(comment.story.projectId, ctx);

  if (comment.authorMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('You can only edit your own story comments');
  }

  const updated = await prisma.scrumStoryComment.update({
    where: {
      id: commentId
    },
    data: {
      body: parsed.body
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: comment.story.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'story',
    entityId: storyId,
    eventType: 'scrum_story_comment_updated',
    metadata: {
      commentId
    }
  });

  return {
    comment: formatStoryComment(updated, ctx)
  };
};

export const createScrumStoryAttachment = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = storyAttachmentSchema.parse(input);
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }

  const { member } = await ensureProjectAccess(story.projectId, ctx);
  const canDeleteAny =
    isTenantAdmin(ctx) || Boolean(member && PROJECT_LEAD_ROLES.includes(member.role));

  const attachment = await prisma.scrumStoryAttachment.create({
    data: {
      tenantId: ctx.tenantId,
      projectId: story.projectId,
      storyId,
      uploadedByMembershipId: ctx.membershipId,
      fileName: parsed.fileName,
      fileUrl: parsed.fileUrl,
      storagePath: parsed.storagePath,
      mimeType: parsed.mimeType ?? null,
      fileSizeBytes: parsed.fileSizeBytes
    },
    include: {
      uploadedByMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: story.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'story',
    entityId: storyId,
    eventType: 'scrum_story_attachment_added',
    metadata: {
      attachmentId: attachment.id,
      fileName: attachment.fileName
    }
  });

  return {
    attachment: formatStoryAttachment(attachment, canDeleteAny, ctx)
  };
};

export const removeScrumStoryAttachment = async (
  storyId: string,
  attachmentId: string,
  ctx: ScrumContext
) => {
  const attachment = await prisma.scrumStoryAttachment.findFirst({
    where: {
      id: attachmentId,
      storyId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      tenantId: true,
      projectId: true,
      storyId: true,
      uploadedByMembershipId: true,
      fileName: true,
      storagePath: true
    }
  });

  if (!attachment) {
    throw new NotFoundError('Scrum story attachment', attachmentId);
  }

  const { member } = await ensureProjectAccess(attachment.projectId, ctx);
  const canDeleteAny =
    isTenantAdmin(ctx) || Boolean(member && PROJECT_LEAD_ROLES.includes(member.role));
  const canDeleteOwn = attachment.uploadedByMembershipId === ctx.membershipId;

  if (!canDeleteAny && !canDeleteOwn) {
    throw new ForbiddenError('Only uploader or project leads can remove this attachment');
  }

  await prisma.scrumStoryAttachment.delete({
    where: {
      id: attachment.id
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: attachment.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'story',
    entityId: storyId,
    eventType: 'scrum_story_attachment_removed',
    metadata: {
      attachmentId: attachment.id,
      fileName: attachment.fileName
    }
  });

  return {
    attachment: {
      id: attachment.id,
      storyId: attachment.storyId,
      fileName: attachment.fileName,
      storagePath: attachment.storagePath
    }
  };
};

export const listScrumTaskComments = async (taskId: string, ctx: ScrumContext) => {
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  await ensureProjectAccess(task.projectId, ctx);

  const comments = await prisma.scrumTaskComment.findMany({
    where: {
      tenantId: ctx.tenantId,
      taskId
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: [{ createdAt: 'asc' }]
  });

  return {
    comments: comments.map((comment) => formatTaskComment(comment, ctx))
  };
};

export const createScrumTaskComment = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = commentSchema.parse(input);
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    select: {
      id: true,
      projectId: true
    }
  });

  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  await ensureProjectAccess(task.projectId, ctx);

  const comment = await prisma.scrumTaskComment.create({
    data: {
      tenantId: ctx.tenantId,
      projectId: task.projectId,
      taskId,
      authorMembershipId: ctx.membershipId,
      body: parsed.body
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: task.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'task',
    entityId: taskId,
    eventType: 'scrum_task_comment_added'
  });

  return {
    comment: formatTaskComment(comment, ctx)
  };
};

export const updateScrumTaskComment = async (
  taskId: string,
  commentId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = commentSchema.parse(input);
  const comment = await prisma.scrumTaskComment.findFirst({
    where: {
      id: commentId,
      taskId,
      tenantId: ctx.tenantId
    },
    include: {
      task: {
        select: {
          projectId: true
        }
      }
    }
  });

  if (!comment) {
    throw new NotFoundError('Scrum task comment', commentId);
  }

  await ensureProjectAccess(comment.task.projectId, ctx);

  if (comment.authorMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('You can only edit your own task comments');
  }

  const updated = await prisma.scrumTaskComment.update({
    where: {
      id: commentId
    },
    data: {
      body: parsed.body
    },
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    }
  });

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: comment.task.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'task',
    entityId: taskId,
    eventType: 'scrum_task_comment_updated',
    metadata: {
      commentId
    }
  });

  return {
    comment: formatTaskComment(updated, ctx)
  };
};

export const startScrumSprint = async (sprintId: string, ctx: ScrumContext) => {
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId
    },
    include: {
      project: true
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }
  await ensureProjectRole(sprint.projectId, ctx, PROJECT_LEAD_ROLES);

  const activeSprint = await prisma.scrumSprint.findFirst({
    where: {
      tenantId: ctx.tenantId,
      projectId: sprint.projectId,
      status: 'active',
      id: {
        not: sprintId
      }
    }
  });
  if (activeSprint) {
    throw new ConflictError('Only one active sprint is allowed per project');
  }

  const storyCount = await prisma.scrumStory.count({
    where: {
      tenantId: ctx.tenantId,
      sprintId
    }
  });
  if (storyCount === 0) {
    throw new ConflictError('Sprint must have at least one committed story before start');
  }

  const updated = await prisma.scrumSprint.update({
    where: {
      id: sprintId
    },
    data: {
      status: 'active',
      startedAt: new Date()
    }
  });

  await refreshSprintPoints(sprintId, ctx.tenantId);
  await notifyScrumEvent({
    tenantId: ctx.tenantId,
    actorMembershipId: ctx.membershipId,
    recipientMembershipIds: await getProjectRecipientMembershipIds(sprint.projectId, ctx.tenantId),
    entityType: 'scrum_sprint',
    entityId: sprintId,
    title: `${sprint.name} started`,
    message: `${sprint.project.projectKey} ${sprint.name} is now active.`,
    actionUrl: `/ess/projects/${sprint.projectId}/board`,
    eventType: 'scrum_sprint_started'
  });

  return { sprint: formatSprint(updated) };
};

export const updateScrumSprint = async (
  sprintId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = sprintSchema.parse(input);
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }

  await ensureProjectRole(sprint.projectId, ctx, PROJECT_LEAD_ROLES);

  if (sprint.status === 'completed' || sprint.status === 'cancelled') {
    throw new ConflictError('Completed or cancelled sprints cannot be edited');
  }

  const startDate = parseDate(parsed.startDate, 'startDate');
  const endDate = parseDate(parsed.endDate, 'endDate');
  if (!startDate || !endDate || startDate > endDate) {
    throw new ValidationError('Sprint start date must be on or before end date');
  }

  const capacityHours = await calculateSprintCapacityHours(
    sprint.projectId,
    startDate,
    endDate,
    ctx
  );

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumSprint.update({
      where: {
        id: sprintId
      },
      data: {
        name: parsed.name ?? sprint.name,
        goal: parsed.goal,
        startDate,
        endDate,
        capacityHours
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: sprint.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'sprint',
        entityId: next.id,
        eventType: 'scrum_sprint_updated'
      },
      tx
    );

    return next;
  });

  return { sprint: formatSprint(updated) };
};

export const completeScrumSprint = async (
  sprintId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = sprintCompletionSchema.parse(input);
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }
  await ensureProjectRole(sprint.projectId, ctx, PROJECT_LEAD_ROLES);
  if (sprint.status !== 'active') {
    throw new ConflictError('Only active sprints can be completed');
  }

  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId: ctx.tenantId,
      sprintId
    }
  });
  const completedPoints = stories
    .filter((story) => story.status === 'done')
    .reduce((total, story) => total + (story.storyPoints ?? 0), 0);
  const committedPoints = stories.reduce(
    (total, story) => total + (story.storyPoints ?? 0),
    0
  );

  const incompleteStories = stories.filter((story) => story.status !== 'done');
  let targetSprintId: string | null = null;

  if (parsed.incompleteAction === 'move_to_sprint') {
    if (!parsed.targetSprintId) {
      throw new ValidationError('Choose a target sprint for incomplete stories');
    }

    if (parsed.targetSprintId === sprintId) {
      throw new ValidationError('Target sprint must be different from the sprint being completed');
    }

    const targetSprint = await prisma.scrumSprint.findFirst({
      where: {
        id: parsed.targetSprintId,
        tenantId: ctx.tenantId,
        projectId: sprint.projectId,
        status: {
          in: ['planned', 'active']
        }
      }
    });

    if (!targetSprint) {
      throw new ValidationError('Target sprint must be a planned or active sprint in this project');
    }

    targetSprintId = targetSprint.id;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (incompleteStories.length) {
      await tx.scrumStory.updateMany({
        where: {
          tenantId: ctx.tenantId,
          sprintId,
          status: {
            not: 'done'
          }
        },
        data: targetSprintId
          ? {
              sprintId: targetSprintId,
              status: 'in_sprint'
            }
          : {
              sprintId: null,
              status: 'backlog'
            }
      });
    }

    const nextSprint = await tx.scrumSprint.update({
      where: {
        id: sprintId
      },
      data: {
        status: 'completed',
        completedAt: new Date(),
        committedPoints,
        completedPoints
      }
    });

    await tx.scrumActivityEvent.create({
      data: {
        tenantId: ctx.tenantId,
        projectId: sprint.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'sprint',
        entityId: sprintId,
        eventType: 'scrum_sprint_completed',
        metadata: {
          incompleteAction: parsed.incompleteAction,
          incompleteStories: incompleteStories.length,
          targetSprintId
        }
      }
    });

    return nextSprint;
  });

  if (targetSprintId) {
    await refreshSprintPoints(targetSprintId, ctx.tenantId);
  }
  await refreshSprintPoints(sprintId, ctx.tenantId);

  return { sprint: formatSprint(updated) };
};

export const createScrumTask = async (
  storyId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const story = await prisma.scrumStory.findFirst({
    where: {
      id: storyId,
      tenantId: ctx.tenantId
    },
    include: {
      project: true
    }
  });
  if (!story) {
    throw new NotFoundError('Scrum story', storyId);
  }
  await ensureProjectAccess(story.projectId, ctx);

  const parsed = taskSchema.parse(input);
  if (parsed.assigneeProjectMemberId) {
    await ensureMemberInProject(parsed.assigneeProjectMemberId, story.projectId, ctx);
  }

  let task;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taskKey = await getNextTaskKey(ctx.tenantId, storyId, story.storyKey);
    try {
      task = await prisma.$transaction(async (tx) => {
        const created = await tx.scrumTask.create({
          data: {
            tenantId: ctx.tenantId,
            projectId: story.projectId,
            storyId,
            parentTaskId: parsed.parentTaskId ?? null,
            taskKey,
            title: parsed.title,
            description: parsed.description ?? null,
            taskType: parsed.taskType,
            assigneeProjectMemberId: parsed.assigneeProjectMemberId ?? null,
            originalEstimateHours: parsed.originalEstimateHours,
            remainingEstimateHours:
              parsed.remainingEstimateHours ?? parsed.originalEstimateHours,
            priority: parsed.priority,
            dueDate: parseDate(parsed.dueDate, 'dueDate'),
            createdByMembershipId: ctx.membershipId
          },
          include: {
            assigneeProjectMember: {
              include: {
                employee: {
                  select: {
                    displayName: true,
                    email: true
                  }
                }
              }
            },
            story: {
              select: {
                storyKey: true,
                title: true
              }
            }
          }
        });

        await createActivity(
          {
            tenantId: ctx.tenantId,
            projectId: story.projectId,
            actorMembershipId: ctx.membershipId,
            entityType: 'task',
            entityId: created.id,
            eventType: 'scrum_task_created'
          },
          tx
        );

        return created;
      });
      break;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          continue;
        }
        if (error.code === 'P2003') {
          throw new ValidationError('Task references an invalid project relation (story/member/user).');
        }
        if (error.code === 'P2025') {
          throw new NotFoundError('Related Scrum resource');
        }
      }
      throw error;
    }
  }

  if (!task) {
    throw new ConflictError('Task key conflict. Please try again.');
  }
  await maybeNotifyTaskAssignment(task.id, ctx);
  return { task: formatTask(task) };
};

const ensureMemberInProject = async (
  memberId: string,
  projectId: string,
  ctx: ScrumContext
) => {
  const member = await prisma.scrumProjectMember.findFirst({
    where: {
      id: memberId,
      tenantId: ctx.tenantId,
      projectId,
      status: 'active'
    }
  });
  if (!member) {
    throw new ValidationError('Assignee must be an active project member');
  }
  return member;
};

export const updateScrumTaskStatus = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = statusSchema.parse(input);
  if (parsed.status === 'blocked' && !parsed.blockerDescription) {
    throw new ValidationError('Blocked tasks require a blocker description');
  }

  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    include: {
      assigneeProjectMember: true
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  const { member } = await ensureProjectAccess(task.projectId, ctx);
  const canUpdateAny = isTenantAdmin(ctx) || Boolean(member && BROAD_TASK_ROLES.includes(member.role));
  const isAssignee = task.assigneeProjectMember?.membershipId === ctx.membershipId;
  if (!canUpdateAny && !isAssignee) {
    throw new ForbiddenError('Only assignees and project leads can update this task');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumTask.update({
      where: {
        id: taskId
      },
      data: {
        status: parsed.status,
        isBlocked: parsed.status === 'blocked',
        blockerDescription: parsed.status === 'blocked' ? parsed.blockerDescription : null
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'task',
        entityId: task.id,
        eventType: parsed.status === 'blocked' ? 'scrum_task_blocked' : 'scrum_task_status_changed',
        metadata: {
          status: parsed.status,
          blockerDescription: parsed.blockerDescription ?? null
        }
      },
      tx
    );

    return next;
  });

  if (parsed.status === 'blocked') {
    await notifyScrumEvent({
      tenantId: ctx.tenantId,
      actorMembershipId: ctx.membershipId,
      recipientMembershipIds: await getProjectLeadMembershipIds(task.projectId, ctx.tenantId),
      entityType: 'scrum_task',
      entityId: task.id,
      title: `${task.taskKey} is blocked`,
      message: parsed.blockerDescription ?? 'A task was marked blocked.',
      actionUrl: `/ess/projects/${task.projectId}/board`,
      eventType: 'scrum_task_blocked'
    });
  }

  return { task: formatTask(updated) };
};

export const updateScrumTask = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = taskSchema.parse(input);
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    include: {
      assigneeProjectMember: true,
      story: {
        include: {
          project: true
        }
      }
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  const { member } = await ensureProjectAccess(task.projectId, ctx);
  const canUpdateAny =
    isTenantAdmin(ctx) || Boolean(member && BROAD_TASK_ROLES.includes(member.role));
  const isAssignee = task.assigneeProjectMember?.membershipId === ctx.membershipId;
  if (!canUpdateAny && !isAssignee) {
    throw new ForbiddenError('Only assignees and project leads can edit this task');
  }

  if (parsed.assigneeProjectMemberId) {
    await ensureMemberInProject(parsed.assigneeProjectMemberId, task.projectId, ctx);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumTask.update({
      where: {
        id: taskId
      },
      data: {
        title: parsed.title,
        description: parsed.description ?? null,
        taskType: parsed.taskType,
        assigneeProjectMemberId: parsed.assigneeProjectMemberId ?? null,
        originalEstimateHours: parsed.originalEstimateHours,
        remainingEstimateHours:
          parsed.remainingEstimateHours ?? parsed.originalEstimateHours,
        priority: parsed.priority,
        dueDate: parseDate(parsed.dueDate, 'dueDate'),
        parentTaskId: parsed.parentTaskId ?? null
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'task',
        entityId: task.id,
        eventType: 'scrum_task_updated'
      },
      tx
    );

    return next;
  });

  if (parsed.assigneeProjectMemberId !== task.assigneeProjectMemberId) {
    await maybeNotifyTaskAssignment(task.id, ctx);
  }

  return { task: formatTask(updated) };
};

export const assignScrumTask = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = taskAssignmentSchema.parse(input);
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  await ensureProjectRole(task.projectId, ctx, BROAD_TASK_ROLES);
  if (parsed.assigneeProjectMemberId) {
    await ensureMemberInProject(parsed.assigneeProjectMemberId, task.projectId, ctx);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.scrumTask.update({
      where: {
        id: taskId
      },
      data: {
        assigneeProjectMemberId: parsed.assigneeProjectMemberId ?? null
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'task',
        entityId: task.id,
        eventType: 'scrum_task_assignee_changed',
        metadata: {
          assigneeProjectMemberId: parsed.assigneeProjectMemberId ?? null
        }
      },
      tx
    );

    return next;
  });

  await maybeNotifyTaskAssignment(task.id, ctx);

  return { task: formatTask(updated) };
};

export const blockScrumTask = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) =>
  updateScrumTaskStatus(
    taskId,
    {
      status: 'blocked',
      blockerDescription: taskBlockSchema.parse(input).blockerDescription
    },
    ctx
  );

export const unblockScrumTask = async (taskId: string, ctx: ScrumContext) => {
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  const nextStatus =
    task.timeLoggedHours > 0 || task.remainingEstimateHours < task.originalEstimateHours
      ? 'in_progress'
      : 'to_do';

  const updated = await updateScrumTaskStatus(
    taskId,
    {
      status: nextStatus,
      blockerDescription: null
    },
    ctx
  );

  await createActivity({
    tenantId: ctx.tenantId,
    projectId: task.projectId,
    actorMembershipId: ctx.membershipId,
    entityType: 'task',
    entityId: task.id,
    eventType: 'scrum_task_unblocked'
  });

  return updated;
};

export const logScrumTaskTime = async (
  taskId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  const parsed = timeLogSchema.parse(input);
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    include: {
      assigneeProjectMember: true
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  const member = await getActiveProjectMember(task.projectId, ctx);
  if (!member) {
    throw new ForbiddenError('Project membership required to log time');
  }

  const canLog = task.assigneeProjectMemberId === member.id || BROAD_TASK_ROLES.includes(member.role);
  if (!canLog) {
    throw new ForbiddenError('Only task assignee or project leads can log time');
  }

  const remainingEstimateHours = Math.max(
    0,
    task.remainingEstimateHours - parsed.hours
  );

  const result = await prisma.$transaction(async (tx) => {
    const timeLog = await tx.scrumTimeLog.create({
      data: {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        taskId: task.id,
        projectMemberId: member.id,
        membershipId: ctx.membershipId,
        employeeId: member.employeeId,
        hours: parsed.hours,
        logDate: parseDate(parsed.logDate, 'logDate') ?? new Date(),
        description: parsed.description ?? null
      }
    });

    const updatedTask = await tx.scrumTask.update({
      where: {
        id: task.id
      },
      data: {
        timeLoggedHours: {
          increment: parsed.hours
        },
        remainingEstimateHours
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      }
    });

    await createActivity(
      {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        actorMembershipId: ctx.membershipId,
        entityType: 'task',
        entityId: task.id,
        eventType: 'scrum_task_time_logged',
        metadata: {
          hours: parsed.hours
        }
      },
      tx
    );

    return { timeLog, task: updatedTask };
  });

  return {
    timeLog: {
      ...result.timeLog,
      logDate: result.timeLog.logDate.toISOString(),
      createdAt: result.timeLog.createdAt.toISOString(),
      updatedAt: result.timeLog.updatedAt.toISOString()
    },
    task: formatTask(result.task)
  };
};

export const getScrumTaskDetail = async (taskId: string, ctx: ScrumContext) => {
  const task = await prisma.scrumTask.findFirst({
    where: {
      id: taskId,
      tenantId: ctx.tenantId
    },
    include: {
      assigneeProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      story: {
        select: {
          id: true,
          storyKey: true,
          title: true
        }
      }
    }
  });
  if (!task) {
    throw new NotFoundError('Scrum task', taskId);
  }

  const { member } = await ensureProjectAccess(task.projectId, ctx);
  const canUpdateAny =
    isTenantAdmin(ctx) || Boolean(member && BROAD_TASK_ROLES.includes(member.role));
  const isAssignee = task.assigneeProjectMember?.membershipId === ctx.membershipId;
  const activityFilters: Prisma.ScrumActivityEventWhereInput[] = [
    {
      entityType: 'task',
      entityId: taskId
    }
  ];

  if (task.storyId) {
    activityFilters.push({
      entityType: 'story',
      entityId: task.storyId
    });
  }

  const [timeLogs, activity] = await Promise.all([
    prisma.scrumTimeLog.findMany({
      where: {
        tenantId: ctx.tenantId,
        taskId
      },
      include: {
        employee: {
          select: {
            displayName: true,
            email: true
          }
        }
      },
      orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }]
    }),
    prisma.scrumActivityEvent.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId: task.projectId,
        OR: activityFilters
      },
      include: {
        actorMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            },
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 20
    })
  ]);

  return {
    task: formatTask(task),
    timeLogs: timeLogs.map(formatTimeLog),
    activity: activity.map(formatActivityEvent),
    permissions: {
      canEdit: canUpdateAny || isAssignee,
      canAssign: canUpdateAny,
      canLogTime: Boolean(member),
      canManageBlockers: canUpdateAny || isAssignee
    }
  };
};

export const updateScrumSettings = async (
  tenantId: string,
  input: unknown,
  ctx: ScrumContext
) => {
  getTenantScope(tenantId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance settings');
  }

  const parsed = scrumSettingsUpdateSchema.parse(input);
  return prisma.scrumSettings.upsert({
    where: {
      tenantId
    },
    create: {
      tenantId,
      projectCreatorPolicy: parsed.projectCreatorPolicy
    },
    update: {
      projectCreatorPolicy: parsed.projectCreatorPolicy
    }
  });
};

export const getSprintBoard = async (sprintId: string, ctx: ScrumContext) => {
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }
  await ensureProjectAccess(sprint.projectId, ctx);

  const tasks = await prisma.scrumTask.findMany({
    where: {
      tenantId: ctx.tenantId,
      story: {
        sprintId
      }
    },
    include: {
      assigneeProjectMember: {
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      story: {
        select: {
          storyKey: true,
          title: true
        }
      }
    },
    orderBy: [{ updatedAt: 'desc' }]
  });

  return {
    sprint: formatSprint(sprint),
    columns: {
      to_do: tasks.filter((task) => task.status === 'to_do').map(formatTask),
      in_progress: tasks.filter((task) => task.status === 'in_progress').map(formatTask),
      in_review: tasks.filter((task) => task.status === 'in_review').map(formatTask),
      done: tasks.filter((task) => task.status === 'done').map(formatTask),
      blocked: tasks.filter((task) => task.status === 'blocked').map(formatTask)
    }
  };
};

export const getScrumSprintBurndown = async (sprintId: string, ctx: ScrumContext) => {
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId: ctx.tenantId
    }
  });
  if (!sprint) {
    throw new NotFoundError('Scrum sprint', sprintId);
  }
  await ensureProjectAccess(sprint.projectId, ctx);

  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId: ctx.tenantId,
      sprintId
    },
    select: {
      storyPoints: true,
      status: true,
      completedAt: true,
      updatedAt: true
    }
  });

  const burndown = buildSprintBurndown(sprint, stories);

  return {
    sprint: formatSprint(sprint),
    burndown
  };
};

export const getScrumProjectVelocity = async (projectId: string, ctx: ScrumContext) => {
  await ensureProjectAccess(projectId, ctx);

  const sprints = await prisma.scrumSprint.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId,
      status: 'completed'
    },
    orderBy: [{ completedAt: 'desc' }, { sprintNumber: 'desc' }],
    take: 8
  });

  const history = sprints
    .map((sprint) => ({
      sprintId: sprint.id,
      name: sprint.name,
      sprintNumber: sprint.sprintNumber,
      committedPoints: sprint.committedPoints,
      completedPoints: sprint.completedPoints,
      completionRate:
        sprint.committedPoints > 0
          ? Number(((sprint.completedPoints / sprint.committedPoints) * 100).toFixed(1))
          : 0,
      completedAt: sprint.completedAt?.toISOString() ?? null
    }))
    .reverse();

  const totals = history.reduce(
    (result, sprint) => ({
      committed: result.committed + sprint.committedPoints,
      completed: result.completed + sprint.completedPoints
    }),
    { committed: 0, completed: 0 }
  );

  return {
    velocity: {
      averageCommitted: history.length
        ? Number((totals.committed / history.length).toFixed(1))
        : 0,
      averageCompleted: history.length
        ? Number((totals.completed / history.length).toFixed(1))
        : 0,
      predictability:
        totals.committed > 0
          ? Number(((totals.completed / totals.committed) * 100).toFixed(1))
          : 0,
      history
    }
  };
};

export const getScrumGovernanceOverview = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance');
  }

  const [projects, activeSprints, blockedTasks] = await Promise.all([
    prisma.scrumProject.findMany({
      where: {
        tenantId
      },
      include: {
        _count: {
          select: {
            members: true,
            stories: true,
            tasks: true,
            sprints: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }]
    }),
    prisma.scrumSprint.count({
      where: {
        tenantId,
        status: 'active'
      }
    }),
    prisma.scrumTask.count({
      where: {
        tenantId,
        OR: [{ isBlocked: true }, { status: 'blocked' }]
      }
    })
  ]);

  return {
    projects: projects.map(formatProject),
    summary: {
      totalProjects: projects.length,
      activeProjects: projects.filter((project) => project.status === 'active').length,
      activeSprints,
      blockedTasks
    }
  };
};

export const listScrumGovernanceProjects = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance');
  }

  const projects = await prisma.scrumProject.findMany({
    where: {
      tenantId
    },
    include: {
      members: {
        where: {
          status: 'active'
        },
        include: {
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      sprints: {
        where: {
          status: {
            in: ['planned', 'active']
          }
        },
        orderBy: [{ startDate: 'asc' }]
      },
      tasks: {
        where: {
          OR: [{ isBlocked: true }, { status: 'blocked' }]
        }
      },
      _count: {
        select: {
          stories: true,
          tasks: true,
          members: true
        }
      }
    },
    orderBy: [{ updatedAt: 'desc' }]
  });

  return {
    projects: projects.map((project) => {
      const members = project.members;
      const productOwner = members.find((member) => member.role === 'product_owner');
      const scrumMaster = members.find((member) => member.role === 'scrum_master');
      const totalRemainingHours = project.tasks.reduce(
        (total, task) => total + task.remainingEstimateHours,
        0
      );
      const workingDaysPerWeek = getProjectWorkingDayCount(project.workingDays);
      const availableHours = members.reduce(
        (total, member) => total + weeklyCapacityHours(member, workingDaysPerWeek),
        0
      );

      return {
        project: formatProject(project),
        activeSprint: (() => {
          const activeSprint = project.sprints.find((sprint) => sprint.status === 'active');
          return activeSprint ? formatSprint(activeSprint) : null;
        })(),
        nextSprint: (() => {
          const nextSprint = project.sprints.find((sprint) => sprint.status === 'planned');
          return nextSprint ? formatSprint(nextSprint) : null;
        })(),
        blockedTasks: project.tasks.length,
        workloadRisk:
          availableHours > 0 && totalRemainingHours > availableHours * 1.1
            ? 'high'
            : availableHours > 0 && totalRemainingHours > availableHours * 0.85
              ? 'watch'
              : 'healthy',
        missingRoles: [
          !productOwner ? 'Product Owner' : null,
          !scrumMaster ? 'Scrum Master' : null
        ].filter((value): value is string => Boolean(value)),
        owners: {
          productOwner: productOwner?.employee ?? null,
          scrumMaster: scrumMaster?.employee ?? null
        }
      };
    })
  };
};

export const getScrumGovernanceProject = async (projectId: string, ctx: ScrumContext) => {
  const project = await getProject(projectId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance');
  }

  const [members, sprints, tasks, auditPreview] = await Promise.all([
    prisma.scrumProjectMember.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: {
          not: 'removed'
        }
      },
      include: {
        employee: {
          select: {
            id: true,
            displayName: true,
            email: true,
            designation: true,
            employmentStatus: true
          }
        }
      },
      orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }]
    }),
    prisma.scrumSprint.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId,
        status: {
          not: 'cancelled'
        }
      },
      orderBy: [{ startDate: 'desc' }]
    }),
    prisma.scrumTask.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId
      },
      include: {
        assigneeProjectMember: {
          include: {
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        },
        story: {
          select: {
            storyKey: true,
            title: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }]
    }),
    prisma.scrumActivityEvent.findMany({
      where: {
        tenantId: ctx.tenantId,
        projectId
      },
      include: {
        actorMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            },
            employee: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 8
    })
  ]);

  const activeSprint = sprints.find((sprint) => sprint.status === 'active') ?? null;
  const blockedTasks = tasks.filter((task) => task.isBlocked || task.status === 'blocked');
  const workingDaysPerWeek = getProjectWorkingDayCount(project.workingDays);
  const workload = members.map((member) => {
    const memberTasks = tasks.filter((task) => task.assigneeProjectMemberId === member.id);
    const remainingHours = memberTasks.reduce(
      (total, task) => total + task.remainingEstimateHours,
      0
    );
    const blockedCount = memberTasks.filter(
      (task) => task.isBlocked || task.status === 'blocked'
    ).length;
    const weeklyCapacity = weeklyCapacityHours(member, workingDaysPerWeek);

    return {
      memberId: member.id,
      role: member.role,
      status: member.status,
      employee: member.employee,
      taskCount: memberTasks.length,
      blockedCount,
      remainingHours,
      weeklyCapacity,
      risk:
        weeklyCapacity > 0 && remainingHours > weeklyCapacity * 1.1
          ? 'high'
          : weeklyCapacity > 0 && remainingHours > weeklyCapacity * 0.85
            ? 'watch'
            : 'healthy'
    };
  });

  return {
    project: formatProject(project),
    activeSprint: activeSprint ? formatSprint(activeSprint) : null,
    sprints: sprints.map(formatSprint),
    members: members.map(formatMember),
    blockedTasks: blockedTasks.map(formatTask),
    workload,
    recentActivity: auditPreview.map(formatActivityEvent)
  };
};

export const listScrumGovernanceAudit = async (projectId: string, ctx: ScrumContext) => {
  const project = await getProject(projectId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance audit');
  }

  const events = await prisma.scrumActivityEvent.findMany({
    where: {
      tenantId: ctx.tenantId,
      projectId
    },
    include: {
      actorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          },
          employee: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 200
  });

  return {
    project: formatProject(project),
    events: events.map(formatActivityEvent)
  };
};

export const getScrumGovernanceReports = async (tenantId: string, ctx: ScrumContext) => {
  getTenantScope(tenantId, ctx);
  if (!isTenantAdmin(ctx)) {
    throw new ForbiddenError('Tenant admin session required for Scrum governance reports');
  }

  const [projects, tasks, sprints, members] = await Promise.all([
    prisma.scrumProject.findMany({
      where: {
        tenantId
      },
      select: {
        id: true,
        projectKey: true,
        name: true,
        status: true,
        workingDays: true
      }
    }),
    prisma.scrumTask.findMany({
      where: {
        tenantId
      },
      select: {
        id: true,
        projectId: true,
        assigneeProjectMemberId: true,
        remainingEstimateHours: true,
        isBlocked: true,
        status: true
      }
    }),
    prisma.scrumSprint.findMany({
      where: {
        tenantId,
        status: 'completed'
      },
      select: {
        id: true,
        projectId: true,
        committedPoints: true,
        completedPoints: true
      }
    }),
    prisma.scrumProjectMember.findMany({
      where: {
        tenantId,
        status: 'active'
      },
      select: {
        id: true,
        projectId: true,
        allocationPercent: true,
        hoursPerDay: true,
        employee: {
          select: {
            displayName: true
          }
        }
      }
    })
  ]);

  const byProject = projects.map((project) => {
    const projectTasks = tasks.filter((task) => task.projectId === project.id);
    const projectSprints = sprints.filter((sprint) => sprint.projectId === project.id);
    const projectMembers = members.filter((member) => member.projectId === project.id);
    const remainingHours = projectTasks.reduce(
      (total, task) => total + task.remainingEstimateHours,
      0
    );
    const blockedTasks = projectTasks.filter(
      (task) => task.isBlocked || task.status === 'blocked'
    ).length;
    const workingDaysPerWeek = getProjectWorkingDayCount(project.workingDays);
    const capacity = projectMembers.reduce(
      (total, member) => total + weeklyCapacityHours(member, workingDaysPerWeek),
      0
    );
    const committedPoints = projectSprints.reduce(
      (total, sprint) => total + sprint.committedPoints,
      0
    );
    const completedPoints = projectSprints.reduce(
      (total, sprint) => total + sprint.completedPoints,
      0
    );

    const { workingDays, ...projectSummary } = project;
    void workingDays;

    return {
      project: projectSummary,
      blockedTasks,
      remainingHours,
      weeklyCapacity: capacity,
      predictability:
        committedPoints > 0
          ? Number(((completedPoints / committedPoints) * 100).toFixed(1))
          : 0,
      memberRiskCount: projectMembers.filter((member) => {
        const memberHours = projectTasks
          .filter((task) => task.assigneeProjectMemberId === member.id)
          .reduce((total, task) => total + task.remainingEstimateHours, 0);
        const memberCapacity = weeklyCapacityHours(member, workingDaysPerWeek);
        return memberCapacity > 0 && memberHours > memberCapacity * 1.1;
      }).length
    };
  });

  return {
    summary: {
      totalProjects: projects.length,
      blockedTasks: tasks.filter((task) => task.isBlocked || task.status === 'blocked').length,
      overloadedMembers: byProject.reduce((total, project) => total + project.memberRiskCount, 0),
      averagePredictability: byProject.length
        ? Number(
            (
              byProject.reduce((total, project) => total + project.predictability, 0) /
              byProject.length
            ).toFixed(1)
          )
        : 0
    },
    projects: byProject
  };
};

export const exportScrumGovernanceReports = async (tenantId: string, ctx: ScrumContext) => {
  const reports = await getScrumGovernanceReports(tenantId, ctx);
  const adminProjects = await prisma.scrumProject.findMany({
    where: {
      tenantId
    },
    select: {
      id: true
    }
  });

  await Promise.all(
    adminProjects.map((project) =>
      createActivity({
        tenantId,
        projectId: project.id,
        actorMembershipId: ctx.membershipId,
        entityType: 'report',
        entityId: 'tenant-governance-report',
        eventType: 'scrum_governance_report_exported',
        metadata: {
          exportScope: 'tenant',
          projectCount: reports.summary.totalProjects
        }
      })
    )
  );

  return {
    exportedAt: new Date().toISOString(),
    ...reports
  };
};

const refreshSprintPoints = async (sprintId: string, tenantId: string) => {
  const sprint = await prisma.scrumSprint.findFirst({
    where: {
      id: sprintId,
      tenantId
    },
    select: {
      status: true
    }
  });

  // Never recompute points for a frozen sprint. A completed sprint snapshots its committed and
  // completed totals at completion time; incomplete stories are moved out (their sprintId is
  // cleared), so recomputing here would collapse committedPoints down to completedPoints and
  // make velocity/predictability always read ~100%.
  if (!sprint || sprint.status === 'completed' || sprint.status === 'cancelled') {
    return;
  }

  const stories = await prisma.scrumStory.findMany({
    where: {
      tenantId,
      sprintId
    }
  });
  const committedPoints = stories.reduce(
    (total, story) => total + (story.storyPoints ?? 0),
    0
  );
  const completedPoints = stories
    .filter((story) => story.status === 'done')
    .reduce((total, story) => total + (story.storyPoints ?? 0), 0);

  await prisma.scrumSprint.update({
    where: {
      id: sprintId
    },
    data: {
      committedPoints,
      completedPoints
    }
  });
};

const getProjectRecipientMembershipIds = async (projectId: string, tenantId: string) => {
  const members = await prisma.scrumProjectMember.findMany({
    where: {
      tenantId,
      projectId,
      status: 'active'
    },
    select: {
      membershipId: true
    }
  });

  return members.map((member) => member.membershipId);
};

const getProjectLeadMembershipIds = async (projectId: string, tenantId: string) => {
  const members = await prisma.scrumProjectMember.findMany({
    where: {
      tenantId,
      projectId,
      status: 'active',
      role: {
        in: PROJECT_LEAD_ROLES
      }
    },
    select: {
      membershipId: true
    }
  });

  return members.map((member) => member.membershipId);
};

const maybeNotifyTaskAssignment = async (taskId: string, ctx: ScrumContext) => {
  const task = await prisma.scrumTask.findUnique({
    where: {
      id: taskId
    },
    include: {
      assigneeProjectMember: true,
      project: true
    }
  });

  if (!task?.assigneeProjectMember) {
    return;
  }

  await notifyScrumEvent({
    tenantId: ctx.tenantId,
    actorMembershipId: ctx.membershipId,
    recipientMembershipIds: [task.assigneeProjectMember.membershipId],
    entityType: 'scrum_task',
    entityId: task.id,
    title: `${task.taskKey} assigned`,
    message: `You were assigned ${task.title}.`,
    actionUrl: `/ess/projects/${task.projectId}/board`,
    eventType: 'scrum_task_assigned'
  });
};

const notifyScrumEvent = async (input: {
  tenantId: string;
  actorMembershipId: string;
  recipientMembershipIds: string[];
  entityType: string;
  entityId: string;
  title: string;
  message: string;
  actionUrl: string;
  eventType: string;
}) => {
  try {
    // notifyEvent's optional context arg is unused by the implementation, so we omit it rather
    // than fabricate a partial session via an unsafe `as ScrumContext` cast.
    await notifyEvent({
      tenantId: input.tenantId,
      eventType: input.eventType,
      actorMembershipId: input.actorMembershipId,
      recipientMembershipIds: input.recipientMembershipIds,
      recipientEmployeeIds: [],
      entityType: input.entityType,
      entityId: input.entityId,
      title: input.title,
      message: input.message,
      actionUrl: input.actionUrl,
      metadata: {}
    });
  } catch (error) {
    logger.warn({
      service: 'scrum-task-management',
      message: 'Scrum notification side effect failed',
      eventType: input.eventType,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  }
};
