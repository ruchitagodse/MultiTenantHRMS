import {
  EmailTemplateVariant,
  HelpdeskPriority,
  HelpdeskStatus,
  HelpdeskTicketActivityEventType,
  Prisma
} from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { sendConfiguredEmail } from '@/modules/email/emailjs-runtime';
import { isNotificationChannelEnabled } from '@/modules/notification-preferences';
import {
  notifyHelpdeskTicketClosed,
  notifyHelpdeskTicketCreated,
  notifyHelpdeskTicketPriorityChanged,
  notifyHelpdeskTicketReplied,
  notifyHelpdeskTicketStatusChanged
} from '@/modules/notifications';
import { prisma } from '@/shared/db/prisma';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import {
  HELPDESK_ALLOWED_ATTACHMENT_TYPES,
  HELPDESK_MAX_ATTACHMENT_SIZE_BYTES,
  getHelpdeskAttachmentValidationError
} from '@/shared/helpdesk/helpdesk-attachment-policy';

const HELP_DESK_CATEGORY_DEFAULTS = [
  {
    name: 'Leave',
    code: 'leave',
    description: 'Questions about leave application, balance, and approvals.'
  },
  {
    name: 'Attendance',
    code: 'attendance',
    description: 'Issues related to attendance login, logout, and break tracking.'
  },
  {
    name: 'Salary',
    code: 'salary',
    description: 'Salary clarifications and compensation support requests.'
  },
  {
    name: 'Payroll',
    code: 'payroll',
    description: 'Payroll processing questions and monthly payout issues.'
  },
  {
    name: 'IT Support',
    code: 'it_support',
    description: 'Technical or access issues requiring IT help.'
  },
  {
    name: 'General Query',
    code: 'general_query',
    description: 'General HR or platform-related support requests.'
  }
] as const;

const MAX_ATTACHMENT_SIZE_BYTES = HELPDESK_MAX_ATTACHMENT_SIZE_BYTES;
const ALLOWED_ATTACHMENT_TYPES = HELPDESK_ALLOWED_ATTACHMENT_TYPES;

type HelpdeskContext = TenantScopedSession;

type UploadedAttachmentInput = {
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
};

const createCategorySchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(50),
  description: z.string().trim().max(240).optional().nullable()
});

const updateCategorySchema = z.object({
  categoryId: z.string().min(1),
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  code: z.string().trim().min(2).max(50).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  isActive: z.boolean().optional()
});

const listTicketsSchema = z.object({
  tenantId: z.string().min(1),
  view: z.enum(['own', 'team', 'all']).default('own'),
  search: z.string().trim().optional(),
  status: z.nativeEnum(HelpdeskStatus).optional(),
  priority: z.nativeEnum(HelpdeskPriority).optional(),
  categoryId: z.string().min(1).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional()
});

const createTicketSchema = z.object({
  tenantId: z.string().min(1),
  categoryId: z.string().min(1),
  priority: z.nativeEnum(HelpdeskPriority).default(HelpdeskPriority.medium),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(3).max(5000),
  notifyLineManager: z.boolean().default(false),
  attachments: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(240),
        fileUrl: z.string().trim().min(1),
        storagePath: z.string().trim().min(1).max(500),
        mimeType: z.string().trim().min(1).max(120),
        fileSizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_SIZE_BYTES)
      })
    )
    .max(10)
    .default([])
});

const addReplySchema = z.object({
  ticketId: z.string().min(1),
  tenantId: z.string().min(1),
  message: z.string().trim().min(1).max(5000),
  attachments: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(240),
        fileUrl: z.string().trim().min(1),
        storagePath: z.string().trim().min(1).max(500),
        mimeType: z.string().trim().min(1).max(120),
        fileSizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_SIZE_BYTES)
      })
    )
    .max(10)
    .default([])
});

const updateStatusSchema = z.object({
  ticketId: z.string().min(1),
  tenantId: z.string().min(1),
  status: z.nativeEnum(HelpdeskStatus)
});

const updatePrioritySchema = z.object({
  ticketId: z.string().min(1),
  tenantId: z.string().min(1),
  priority: z.nativeEnum(HelpdeskPriority)
});

const closeTicketSchema = z.object({
  ticketId: z.string().min(1),
  tenantId: z.string().min(1)
});

const normalizeCode = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const ensureTenantScope = (tenantId: string, ctx: HelpdeskContext) => {
  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Helpdesk resource');
  }
};

const ensureTenantAdmin = (ctx: HelpdeskContext) => {
  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureEmployee = async (ctx: HelpdeskContext) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: ctx.tenantId,
      membershipId: ctx.membershipId,
      employmentStatus: {
        not: 'terminated'
      }
    },
    select: {
      id: true,
      displayName: true,
      email: true,
      manager: {
        select: {
          membershipId: true,
          displayName: true
        }
      },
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

const ensureCategoryDefaults = async (tenantId: string) => {
  await prisma.helpdeskCategory.createMany({
    data: HELP_DESK_CATEGORY_DEFAULTS.map((category) => ({
      tenantId,
      name: category.name,
      code: category.code,
      description: category.description,
      isActive: true
    })),
    skipDuplicates: true
  });
};

const validateAttachmentPayload = (attachments: UploadedAttachmentInput[]) => {
  const validationError = getHelpdeskAttachmentValidationError(
    attachments.map((attachment) => ({
      size: attachment.fileSizeBytes,
      type: attachment.mimeType ?? ''
    }))
  );
  if (validationError) {
    throw new ValidationError(validationError);
  }

  for (const attachment of attachments) {
    if (attachment.fileSizeBytes <= 0) {
      throw new ValidationError('Attachment file size must be greater than zero');
    }

    if (attachment.fileSizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
      throw new ValidationError('Attachment size exceeds 10 MB limit');
    }

    if (!attachment.mimeType || !ALLOWED_ATTACHMENT_TYPES.has(attachment.mimeType)) {
      throw new ValidationError('Unsupported attachment type');
    }
  }
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'helpdesk',
    auditEvent: true,
    message,
    ...payload
  });
};

const formatCategory = (category: {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: category.id,
  tenantId: category.tenantId,
  name: category.name,
  code: category.code,
  description: category.description,
  isActive: category.isActive,
  createdAt: category.createdAt.toISOString(),
  updatedAt: category.updatedAt.toISOString()
});

const baseTicketInclude = {
  category: true,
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
  },
  lineManagerMembership: {
    include: {
      user: {
        select: {
          displayName: true,
          email: true
        }
      }
    }
  },
  replies: {
    include: {
      authorMembership: {
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      },
      authorEmployee: {
        select: {
          id: true,
          displayName: true
        }
      },
      attachments: true
    },
    orderBy: {
      createdAt: 'asc' as const
    }
  },
  attachments: {
    where: {
      replyId: null
    },
    orderBy: {
      createdAt: 'asc' as const
    }
  },
  activities: {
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
          displayName: true
        }
      }
    },
    orderBy: {
      createdAt: 'asc' as const
    }
  },
  _count: {
    select: {
      replies: true,
      attachments: true
    }
  }
};

type HelpdeskTicketWithRelations = Prisma.HelpdeskTicketGetPayload<{
  include: typeof baseTicketInclude;
}>;

const formatAttachment = (attachment: {
  id: string;
  ticketId: string;
  replyId: string | null;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  createdAt: Date;
}) => ({
  id: attachment.id,
  ticketId: attachment.ticketId,
  replyId: attachment.replyId,
  fileName: attachment.fileName,
  fileUrl: attachment.fileUrl,
  storagePath: attachment.storagePath,
  mimeType: attachment.mimeType,
  fileSizeBytes: attachment.fileSizeBytes,
  createdAt: attachment.createdAt.toISOString()
});

const formatTicketSummary = (ticket: {
  id: string;
  tenantId: string;
  ticketNumber: string;
  categoryId: string;
  subject: string;
  message: string;
  status: HelpdeskStatus;
  priority: HelpdeskPriority;
  lineManagerMembershipId: string | null;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  category: {
    id: string;
    name: string;
    code: string;
  };
  createdByMembership: {
    id: string;
    role: string;
    user: {
      displayName: string;
      email: string;
    };
  };
  createdByEmployee: {
    id: string;
    displayName: string;
    email: string;
  } | null;
  _count: {
    replies: number;
    attachments: number;
  };
}) => ({
  id: ticket.id,
  tenantId: ticket.tenantId,
  ticketNumber: ticket.ticketNumber,
  categoryId: ticket.categoryId,
  subject: ticket.subject,
  message: ticket.message,
  status: ticket.status,
  priority: ticket.priority,
  lineManagerMembershipId: ticket.lineManagerMembershipId,
  category: {
    id: ticket.category.id,
    name: ticket.category.name,
    code: ticket.category.code
  },
  createdBy: {
    membershipId: ticket.createdByMembership.id,
    role: ticket.createdByMembership.role,
    displayName: ticket.createdByMembership.user.displayName,
    email: ticket.createdByMembership.user.email,
    employeeId: ticket.createdByEmployee?.id ?? null
  },
  repliesCount: ticket._count.replies,
  attachmentsCount: ticket._count.attachments,
  createdAt: ticket.createdAt.toISOString(),
  updatedAt: ticket.updatedAt.toISOString(),
  closedAt: ticket.closedAt?.toISOString() ?? null
});

const formatTicketDetail = (ticket: HelpdeskTicketWithRelations) => ({
  ...formatTicketSummary(ticket),
  lineManager: ticket.lineManagerMembership
    ? {
        membershipId: ticket.lineManagerMembership.id,
        displayName: ticket.lineManagerMembership.user.displayName,
        email: ticket.lineManagerMembership.user.email
      }
    : null,
  replies: ticket.replies.map((reply) => ({
    id: reply.id,
    message: reply.message,
    author: {
      membershipId: reply.authorMembership.id,
      role: reply.authorMembership.role,
      displayName: reply.authorMembership.user.displayName,
      email: reply.authorMembership.user.email,
      employeeId: reply.authorEmployee?.id ?? null
    },
    attachments: reply.attachments.map(formatAttachment),
    createdAt: reply.createdAt.toISOString(),
    updatedAt: reply.updatedAt.toISOString()
  })),
  attachments: ticket.attachments.map(formatAttachment),
  activities: ticket.activities.map((activity) => ({
    id: activity.id,
    eventType: activity.eventType,
    eventLabel: activity.eventLabel,
    actor: {
      membershipId: activity.actorMembership.id,
      role: activity.actorMembership.role,
      displayName: activity.actorMembership.user.displayName,
      email: activity.actorMembership.user.email,
      employeeId: activity.actorEmployee?.id ?? null
    },
    eventPayload: activity.eventPayloadJson,
    createdAt: activity.createdAt.toISOString()
  }))
});

const resolveVisibleEmployeeIdsForManager = async (ctx: HelpdeskContext) => {
  const employee = await ensureEmployee(ctx);
  return employee.directReports.map((report) => report.id);
};

const ensureTicketVisible = async (ticketId: string, tenantId: string, ctx: HelpdeskContext) => {
  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: ticketId,
      tenantId
    },
    include: baseTicketInclude
  });

  if (!ticket) {
    throw new NotFoundError('Helpdesk ticket', ticketId);
  }

  if (ctx.role === 'tenant_admin') {
    return ticket;
  }

  if (ticket.createdByMembershipId === ctx.membershipId) {
    return ticket;
  }

  const reportEmployeeIds = await resolveVisibleEmployeeIdsForManager(ctx);
  if (ticket.createdByEmployeeId && reportEmployeeIds.includes(ticket.createdByEmployeeId)) {
    return ticket;
  }

  throw new NotFoundError('Helpdesk ticket', ticketId);
};

const createTicketActivity = async (input: {
  tx: Prisma.TransactionClient | typeof prisma;
  tenantId: string;
  ticketId: string;
  actorMembershipId: string;
  actorEmployeeId?: string | null;
  eventType: HelpdeskTicketActivityEventType;
  eventLabel: string;
  payload?: Record<string, unknown> | null;
}) =>
  input.tx.helpdeskTicketActivity.create({
    data: {
      tenantId: input.tenantId,
      ticketId: input.ticketId,
      actorMembershipId: input.actorMembershipId,
      actorEmployeeId: input.actorEmployeeId ?? null,
      eventType: input.eventType,
      eventLabel: input.eventLabel,
      eventPayloadJson: input.payload
        ? (input.payload as Prisma.InputJsonValue)
        : Prisma.JsonNull
    }
  });

const resolveTicketRecipients = async (ticketId: string, tenantId: string) => {
  const [ticket, tenantAdmins] = await Promise.all([
    prisma.helpdeskTicket.findFirst({
      where: {
        id: ticketId,
        tenantId
      },
      select: {
        createdByMembershipId: true,
        lineManagerMembershipId: true
      }
    }),
    prisma.membership.findMany({
      where: {
        tenantId,
        role: 'tenant_admin',
        status: 'active'
      },
      select: {
        id: true
      }
    })
  ]);

  if (!ticket) {
    return [];
  }

  return Array.from(
    new Set([
      ...tenantAdmins.map((admin) => admin.id),
      ticket.createdByMembershipId,
      ticket.lineManagerMembershipId ?? ''
    ].filter(Boolean))
  );
};

const sendHelpdeskWorkflowEmail = async (input: {
  tenantId: string;
  variant: EmailTemplateVariant;
  recipientMembershipIds: string[];
  subjectFallback: string;
  bodyFallback: string;
  templateData: Record<string, string | number | null | undefined>;
}) => {
  if (!(await isNotificationChannelEnabled(input.tenantId, 'helpdesk', 'email'))) {
    return;
  }

  const recipients = await prisma.membership.findMany({
    where: {
      tenantId: input.tenantId,
      id: {
        in: input.recipientMembershipIds
      },
      status: 'active'
    },
    include: {
      user: {
        select: {
          email: true,
          displayName: true
        }
      }
    }
  });

  await Promise.all(
    recipients
      .map((recipient) => ({
        email: recipient.user.email,
        displayName: recipient.user.displayName
      }))
      .filter((recipient) => Boolean(recipient.email))
      .map((recipient) =>
        sendConfiguredEmail({
          tenantId: input.tenantId,
          category: 'helpdesk',
          variant: input.variant,
          toEmail: recipient.email,
          subjectFallback: input.subjectFallback,
          bodyFallbackHtml: `<p>${input.bodyFallback}</p>`,
          bodyPlainText: input.bodyFallback,
          templateData: {
            ...input.templateData,
            recipient_name: recipient.displayName
          }
        })
      )
  );
};

const buildHelpdeskTemplateData = (input: {
  ticket: {
    ticketNumber: string;
    subject: string;
    message: string;
    status: HelpdeskStatus;
    priority: HelpdeskPriority;
    category: {
      name: string;
      code: string;
    };
  };
  actorName: string;
  replyMessage?: string | null;
}) => ({
  ticket_number: input.ticket.ticketNumber,
  ticket_subject: input.ticket.subject,
  ticket_message: input.ticket.message,
  ticket_status: input.ticket.status,
  ticket_priority: input.ticket.priority,
  ticket_category: input.ticket.category.name,
  ticket_category_code: input.ticket.category.code,
  ticket_url: '/helpdesk',
  actor_name: input.actorName,
  reply_message: input.replyMessage ?? ''
});

const generateNextTicketNumber = async (
  tx: Prisma.TransactionClient | typeof prisma,
  tenantId: string
) => {
  const settings = await tx.helpdeskSettings.upsert({
    where: {
      tenantId
    },
    create: {
      tenantId,
      ticketPrefix: 'HDT',
      nextTicketSequence: 2
    },
    update: {
      nextTicketSequence: {
        increment: 1
      }
    },
    select: {
      ticketPrefix: true,
      nextTicketSequence: true
    }
  });

  const sequence = settings.nextTicketSequence - 1;
  const prefix = settings.ticketPrefix.trim().toUpperCase() || 'HDT';
  return `${prefix}-${String(sequence).padStart(6, '0')}`;
};

export const listHelpdeskCategories = async (
  tenantId: string,
  ctx: HelpdeskContext,
  options?: {
    includeInactive?: boolean;
  }
) => {
  ensureTenantScope(tenantId, ctx);
  const includeInactive = options?.includeInactive ?? false;
  if (includeInactive) {
    ensureTenantAdmin(ctx);
  }

  await ensureCategoryDefaults(tenantId);

  const categories = await prisma.helpdeskCategory.findMany({
    where: {
      tenantId,
      ...(includeInactive ? {} : { isActive: true })
    },
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
  });

  return categories.map(formatCategory);
};

export const createHelpdeskCategory = async (
  input: z.input<typeof createCategorySchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = createCategorySchema.parse(input);
  const code = normalizeCode(parsedInput.code);

  const existing = await prisma.helpdeskCategory.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      OR: [
        {
          name: {
            equals: parsedInput.name.trim(),
            mode: 'insensitive'
          }
        },
        {
          code: {
            equals: code,
            mode: 'insensitive'
          }
        }
      ]
    }
  });

  if (existing) {
    throw new ConflictError('Helpdesk category name or code already exists');
  }

  const category = await prisma.helpdeskCategory.create({
    data: {
      tenantId: parsedInput.tenantId,
      name: parsedInput.name.trim(),
      code,
      description: parsedInput.description?.trim() || null,
      isActive: true
    }
  });

  logAuditEvent('Helpdesk category created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    categoryId: category.id
  });

  return formatCategory(category);
};

export const updateHelpdeskCategory = async (
  input: z.input<typeof updateCategorySchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantAdmin(ctx);
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = updateCategorySchema.parse(input);

  const category = await prisma.helpdeskCategory.findFirst({
    where: {
      id: parsedInput.categoryId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Helpdesk category', parsedInput.categoryId);
  }

  const nextName = parsedInput.name?.trim() ?? category.name;
  const nextCode = parsedInput.code ? normalizeCode(parsedInput.code) : category.code;

  const duplicate = await prisma.helpdeskCategory.findFirst({
    where: {
      tenantId: parsedInput.tenantId,
      id: {
        not: category.id
      },
      OR: [
        {
          name: {
            equals: nextName,
            mode: 'insensitive'
          }
        },
        {
          code: {
            equals: nextCode,
            mode: 'insensitive'
          }
        }
      ]
    }
  });

  if (duplicate) {
    throw new ConflictError('Helpdesk category name or code already exists');
  }

  const updatedCategory = await prisma.helpdeskCategory.update({
    where: {
      id: category.id
    },
    data: {
      name: nextName,
      code: nextCode,
      description:
        parsedInput.description === undefined
          ? category.description
          : parsedInput.description?.trim() || null,
      isActive: parsedInput.isActive ?? category.isActive
    }
  });

  logAuditEvent('Helpdesk category updated', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    categoryId: category.id
  });

  return formatCategory(updatedCategory);
};

export const setHelpdeskCategoryActiveState = async (
  input: {
    categoryId: string;
    tenantId: string;
    isActive: boolean;
  },
  ctx: HelpdeskContext
) => updateHelpdeskCategory(input, ctx);

export const listHelpdeskTickets = async (
  input: z.input<typeof listTicketsSchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = listTicketsSchema.parse(input);

  const where: Record<string, unknown> = {
    tenantId: parsedInput.tenantId
  };

  if (parsedInput.status) {
    where.status = parsedInput.status;
  }

  if (parsedInput.priority) {
    where.priority = parsedInput.priority;
  }

  if (parsedInput.categoryId) {
    where.categoryId = parsedInput.categoryId;
  }

  if (parsedInput.dateFrom || parsedInput.dateTo) {
    where.createdAt = {
      ...(parsedInput.dateFrom ? { gte: new Date(parsedInput.dateFrom) } : {}),
      ...(parsedInput.dateTo ? { lte: new Date(parsedInput.dateTo) } : {})
    };
  }

  const searchValue = parsedInput.search?.trim();
  if (searchValue) {
    where.OR = [
      {
        ticketNumber: {
          contains: searchValue,
          mode: 'insensitive'
        }
      },
      {
        subject: {
          contains: searchValue,
          mode: 'insensitive'
        }
      },
      {
        createdByEmployee: {
          displayName: {
            contains: searchValue,
            mode: 'insensitive'
          }
        }
      }
    ];
  }

  if (ctx.role === 'tenant_admin') {
    // Full tenant queue
  } else if (parsedInput.view === 'team') {
    const employeeIds = await resolveVisibleEmployeeIdsForManager(ctx);
    if (employeeIds.length === 0) {
      return {
        tickets: [],
        view: parsedInput.view
      };
    }
    where.createdByEmployeeId = {
      in: employeeIds
    };
  } else {
    where.createdByMembershipId = ctx.membershipId;
  }

  const tickets = await prisma.helpdeskTicket.findMany({
    where,
    include: {
      category: true,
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
      },
      _count: {
        select: {
          replies: true,
          attachments: true
        }
      }
    },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }]
  });

  return {
    tickets: tickets.map(formatTicketSummary),
    view: parsedInput.view
  };
};

export const getHelpdeskWorkspaceData = async (
  input: {
    tenantId: string;
    view: 'own' | 'team' | 'all';
  },
  ctx: HelpdeskContext
) => {
  const [categories, ticketData] = await Promise.all([
    listHelpdeskCategories(input.tenantId, ctx, {
      includeInactive: ctx.role === 'tenant_admin'
    }),
    listHelpdeskTickets(
      {
        tenantId: input.tenantId,
        view: input.view
      },
      ctx
    )
  ]);

  return {
    categories,
    tickets: ticketData.tickets,
    view: ticketData.view
  };
};

export const createHelpdeskTicket = async (
  input: z.input<typeof createTicketSchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = createTicketSchema.parse(input);
  validateAttachmentPayload(parsedInput.attachments);

  await ensureCategoryDefaults(parsedInput.tenantId);

  const category = await prisma.helpdeskCategory.findFirst({
    where: {
      id: parsedInput.categoryId,
      tenantId: parsedInput.tenantId
    }
  });

  if (!category) {
    throw new NotFoundError('Helpdesk category', parsedInput.categoryId);
  }

  if (!category.isActive) {
    throw new ValidationError('Selected helpdesk category is inactive');
  }

  const employee = ctx.role === 'employee' ? await ensureEmployee(ctx) : null;
  const lineManagerMembershipId =
    parsedInput.notifyLineManager && employee?.manager?.membershipId
      ? employee.manager.membershipId
      : null;

  const ticket = await prisma.$transaction(async (tx) => {
    const ticketNumber = await generateNextTicketNumber(tx, parsedInput.tenantId);
    const createdTicket = await tx.helpdeskTicket.create({
      data: {
        tenantId: parsedInput.tenantId,
        ticketNumber,
        categoryId: parsedInput.categoryId,
        createdByMembershipId: ctx.membershipId,
        createdByEmployeeId: employee?.id ?? null,
        lineManagerMembershipId,
        subject: parsedInput.subject.trim(),
        message: parsedInput.message.trim(),
        status: HelpdeskStatus.new,
        priority: parsedInput.priority
      }
    });

    await createTicketActivity({
      tx,
      tenantId: parsedInput.tenantId,
      ticketId: createdTicket.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: employee?.id ?? null,
      eventType: HelpdeskTicketActivityEventType.created,
      eventLabel: 'Ticket created',
      payload: {
        ticketNumber,
        status: HelpdeskStatus.new,
        priority: parsedInput.priority
      }
    });

    for (const attachment of parsedInput.attachments) {
      await tx.helpdeskTicketAttachment.create({
        data: {
          tenantId: parsedInput.tenantId,
          ticketId: createdTicket.id,
          uploadedByMembershipId: ctx.membershipId,
          replyId: null,
          fileName: attachment.fileName.trim(),
          fileUrl: attachment.fileUrl,
          storagePath: attachment.storagePath,
          mimeType: attachment.mimeType,
          fileSizeBytes: attachment.fileSizeBytes
        }
      });

      await createTicketActivity({
        tx,
        tenantId: parsedInput.tenantId,
        ticketId: createdTicket.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId: employee?.id ?? null,
        eventType: HelpdeskTicketActivityEventType.attachment_uploaded,
        eventLabel: 'Attachment uploaded',
        payload: {
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          fileSizeBytes: attachment.fileSizeBytes
        }
      });
    }

    return tx.helpdeskTicket.findFirstOrThrow({
      where: {
        id: createdTicket.id
      },
      include: baseTicketInclude
    });
  });

  logAuditEvent('Helpdesk ticket created', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber
  });

  await notifyHelpdeskTicketCreated({
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    actorMembershipId: ctx.membershipId
  });

  const recipientMembershipIds = await resolveTicketRecipients(
    ticket.id,
    parsedInput.tenantId
  );
  await sendHelpdeskWorkflowEmail({
    tenantId: parsedInput.tenantId,
    variant: EmailTemplateVariant.ticket_created,
    recipientMembershipIds,
    subjectFallback: `Helpdesk ticket ${ticket.ticketNumber} created`,
    bodyFallback: `${ticket.createdByMembership.user.displayName} created helpdesk ticket ${ticket.ticketNumber}.`,
    templateData: buildHelpdeskTemplateData({
      ticket,
      actorName: ctx.displayName
    })
  });

  return formatTicketDetail(ticket);
};

export const getHelpdeskTicketById = async (
  ticketId: string,
  tenantId: string,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(tenantId, ctx);
  const ticket = await ensureTicketVisible(ticketId, tenantId, ctx);
  return formatTicketDetail(ticket);
};

export const addHelpdeskTicketReply = async (
  input: z.input<typeof addReplySchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = addReplySchema.parse(input);
  validateAttachmentPayload(parsedInput.attachments);

  const visibleTicket = await ensureTicketVisible(
    parsedInput.ticketId,
    parsedInput.tenantId,
    ctx
  );

  const sessionEmployee = ctx.role === 'employee' ? await ensureEmployee(ctx) : null;

  const ticket = await prisma.$transaction(async (tx) => {
    const reply = await tx.helpdeskTicketReply.create({
      data: {
        tenantId: parsedInput.tenantId,
        ticketId: visibleTicket.id,
        authorMembershipId: ctx.membershipId,
        authorEmployeeId: sessionEmployee?.id ?? null,
        message: parsedInput.message.trim()
      }
    });

    await tx.helpdeskTicket.update({
      where: {
        id: visibleTicket.id
      },
      data: {
        status:
          visibleTicket.status === HelpdeskStatus.new
            ? HelpdeskStatus.open
            : visibleTicket.status
      }
    });

    await createTicketActivity({
      tx,
      tenantId: parsedInput.tenantId,
      ticketId: visibleTicket.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: sessionEmployee?.id ?? null,
      eventType: HelpdeskTicketActivityEventType.reply_added,
      eventLabel: 'Reply added',
      payload: {
        replyId: reply.id
      }
    });

    for (const attachment of parsedInput.attachments) {
      await tx.helpdeskTicketAttachment.create({
        data: {
          tenantId: parsedInput.tenantId,
          ticketId: visibleTicket.id,
          replyId: reply.id,
          uploadedByMembershipId: ctx.membershipId,
          fileName: attachment.fileName.trim(),
          fileUrl: attachment.fileUrl,
          storagePath: attachment.storagePath,
          mimeType: attachment.mimeType,
          fileSizeBytes: attachment.fileSizeBytes
        }
      });

      await createTicketActivity({
        tx,
        tenantId: parsedInput.tenantId,
        ticketId: visibleTicket.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId: sessionEmployee?.id ?? null,
        eventType: HelpdeskTicketActivityEventType.attachment_uploaded,
        eventLabel: 'Attachment uploaded',
        payload: {
          replyId: reply.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          fileSizeBytes: attachment.fileSizeBytes
        }
      });
    }

    return tx.helpdeskTicket.findFirstOrThrow({
      where: {
        id: visibleTicket.id
      },
      include: baseTicketInclude
    });
  });

  logAuditEvent('Helpdesk ticket reply added', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ticketId: visibleTicket.id
  });

  await notifyHelpdeskTicketReplied({
    tenantId: parsedInput.tenantId,
    ticketId: visibleTicket.id,
    actorMembershipId: ctx.membershipId
  });

  const recipientMembershipIds = await resolveTicketRecipients(
    visibleTicket.id,
    parsedInput.tenantId
  );
  await sendHelpdeskWorkflowEmail({
    tenantId: parsedInput.tenantId,
    variant: EmailTemplateVariant.ticket_reply_added,
    recipientMembershipIds,
    subjectFallback: `Helpdesk ticket ${ticket.ticketNumber} reply added`,
    bodyFallback: `${ctx.displayName} added a reply to ticket ${ticket.ticketNumber}.`,
    templateData: buildHelpdeskTemplateData({
      ticket,
      actorName: ctx.displayName,
      replyMessage: parsedInput.message.trim()
    })
  });

  return formatTicketDetail(ticket);
};

export const updateHelpdeskTicketStatus = async (
  input: z.input<typeof updateStatusSchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = updateStatusSchema.parse(input);

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: parsedInput.ticketId,
      tenantId: parsedInput.tenantId
    },
    include: baseTicketInclude
  });

  if (!ticket) {
    throw new NotFoundError('Helpdesk ticket', parsedInput.ticketId);
  }

  if (ticket.status === parsedInput.status) {
    return formatTicketDetail(ticket);
  }

  const updatedTicket = await prisma.$transaction(async (tx) => {
    const nextTicket = await tx.helpdeskTicket.update({
      where: {
        id: ticket.id
      },
      data: {
        status: parsedInput.status,
        closedAt: parsedInput.status === HelpdeskStatus.closed ? new Date() : null,
        closedByMembershipId:
          parsedInput.status === HelpdeskStatus.closed ? ctx.membershipId : null
      }
    });

    await createTicketActivity({
      tx,
      tenantId: parsedInput.tenantId,
      ticketId: ticket.id,
      actorMembershipId: ctx.membershipId,
      eventType:
        parsedInput.status === HelpdeskStatus.closed
          ? HelpdeskTicketActivityEventType.closed
          : ticket.status === HelpdeskStatus.closed
            ? HelpdeskTicketActivityEventType.reopened
            : HelpdeskTicketActivityEventType.status_changed,
      eventLabel:
        parsedInput.status === HelpdeskStatus.closed
          ? 'Ticket closed'
          : ticket.status === HelpdeskStatus.closed
            ? 'Ticket reopened'
            : 'Ticket status changed',
      payload: {
        from: ticket.status,
        to: parsedInput.status
      }
    });

    return tx.helpdeskTicket.findFirstOrThrow({
      where: {
        id: nextTicket.id
      },
      include: baseTicketInclude
    });
  });

  logAuditEvent('Helpdesk ticket status changed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    previousStatus: ticket.status,
    nextStatus: parsedInput.status
  });

  await notifyHelpdeskTicketStatusChanged({
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    actorMembershipId: ctx.membershipId
  });

  const recipientMembershipIds = await resolveTicketRecipients(
    ticket.id,
    parsedInput.tenantId
  );
  await sendHelpdeskWorkflowEmail({
    tenantId: parsedInput.tenantId,
    variant: EmailTemplateVariant.ticket_status_changed,
    recipientMembershipIds,
    subjectFallback: `Helpdesk ticket ${updatedTicket.ticketNumber} status updated`,
    bodyFallback: `Ticket ${updatedTicket.ticketNumber} status changed from ${ticket.status} to ${parsedInput.status}.`,
    templateData: buildHelpdeskTemplateData({
      ticket: updatedTicket,
      actorName: ctx.displayName
    })
  });

  return formatTicketDetail(updatedTicket);
};

export const updateHelpdeskTicketPriority = async (
  input: z.input<typeof updatePrioritySchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const parsedInput = updatePrioritySchema.parse(input);

  const ticket = await prisma.helpdeskTicket.findFirst({
    where: {
      id: parsedInput.ticketId,
      tenantId: parsedInput.tenantId
    },
    include: baseTicketInclude
  });

  if (!ticket) {
    throw new NotFoundError('Helpdesk ticket', parsedInput.ticketId);
  }

  if (ticket.priority === parsedInput.priority) {
    return formatTicketDetail(ticket);
  }

  const updatedTicket = await prisma.$transaction(async (tx) => {
    const nextTicket = await tx.helpdeskTicket.update({
      where: {
        id: ticket.id
      },
      data: {
        priority: parsedInput.priority
      }
    });

    await createTicketActivity({
      tx,
      tenantId: parsedInput.tenantId,
      ticketId: ticket.id,
      actorMembershipId: ctx.membershipId,
      eventType: HelpdeskTicketActivityEventType.priority_changed,
      eventLabel: 'Ticket priority changed',
      payload: {
        from: ticket.priority,
        to: parsedInput.priority
      }
    });

    return tx.helpdeskTicket.findFirstOrThrow({
      where: {
        id: nextTicket.id
      },
      include: baseTicketInclude
    });
  });

  logAuditEvent('Helpdesk ticket priority changed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    previousPriority: ticket.priority,
    nextPriority: parsedInput.priority
  });

  await notifyHelpdeskTicketPriorityChanged({
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    actorMembershipId: ctx.membershipId
  });

  const recipientMembershipIds = await resolveTicketRecipients(
    ticket.id,
    parsedInput.tenantId
  );
  await sendHelpdeskWorkflowEmail({
    tenantId: parsedInput.tenantId,
    variant: EmailTemplateVariant.ticket_priority_changed,
    recipientMembershipIds,
    subjectFallback: `Helpdesk ticket ${updatedTicket.ticketNumber} priority updated`,
    bodyFallback: `Ticket ${updatedTicket.ticketNumber} priority changed from ${ticket.priority} to ${parsedInput.priority}.`,
    templateData: buildHelpdeskTemplateData({
      ticket: updatedTicket,
      actorName: ctx.displayName
    })
  });

  return formatTicketDetail(updatedTicket);
};

export const closeHelpdeskTicket = async (
  input: z.input<typeof closeTicketSchema>,
  ctx: HelpdeskContext
) => {
  ensureTenantScope(input.tenantId, ctx);
  const parsedInput = closeTicketSchema.parse(input);

  const ticket = await ensureTicketVisible(parsedInput.ticketId, parsedInput.tenantId, ctx);

  if (ctx.role !== 'tenant_admin' && ticket.createdByMembershipId !== ctx.membershipId) {
    throw new ForbiddenError('Only ticket creator or tenant admin can close ticket');
  }

  if (
    ctx.role === 'employee' &&
    ticket.createdByMembershipId === ctx.membershipId &&
    ticket.status !== HelpdeskStatus.resolved
  ) {
    throw new ConflictError('Employees can close only resolved tickets');
  }

  if (ticket.status === HelpdeskStatus.closed) {
    return formatTicketDetail(ticket);
  }

  const sessionEmployee = ctx.role === 'employee' ? await ensureEmployee(ctx) : null;

  const closedTicket = await prisma.$transaction(async (tx) => {
    await tx.helpdeskTicket.update({
      where: {
        id: ticket.id
      },
      data: {
        status: HelpdeskStatus.closed,
        closedAt: new Date(),
        closedByMembershipId: ctx.membershipId
      }
    });

    await createTicketActivity({
      tx,
      tenantId: parsedInput.tenantId,
      ticketId: ticket.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId: sessionEmployee?.id ?? null,
      eventType: HelpdeskTicketActivityEventType.closed,
      eventLabel: 'Ticket closed',
      payload: {
        from: ticket.status,
        to: HelpdeskStatus.closed
      }
    });

    return tx.helpdeskTicket.findFirstOrThrow({
      where: {
        id: ticket.id
      },
      include: baseTicketInclude
    });
  });

  logAuditEvent('Helpdesk ticket closed', {
    actorUserId: ctx.userId,
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id
  });

  await notifyHelpdeskTicketClosed({
    tenantId: parsedInput.tenantId,
    ticketId: ticket.id,
    actorMembershipId: ctx.membershipId
  });

  const recipientMembershipIds = await resolveTicketRecipients(
    ticket.id,
    parsedInput.tenantId
  );
  await sendHelpdeskWorkflowEmail({
    tenantId: parsedInput.tenantId,
    variant: EmailTemplateVariant.ticket_closed,
    recipientMembershipIds,
    subjectFallback: `Helpdesk ticket ${closedTicket.ticketNumber} closed`,
    bodyFallback: `Ticket ${closedTicket.ticketNumber} was closed by ${ctx.displayName}.`,
    templateData: buildHelpdeskTemplateData({
      ticket: closedTicket,
      actorName: ctx.displayName
    })
  });

  return formatTicketDetail(closedTicket);
};

export const helpdeskUtils = {
  MAX_ATTACHMENT_SIZE_BYTES,
  ALLOWED_ATTACHMENT_TYPES,
  isAllowedAttachmentType: (mimeType: string | null | undefined) =>
    Boolean(mimeType && ALLOWED_ATTACHMENT_TYPES.has(mimeType))
};
