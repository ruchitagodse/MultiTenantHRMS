import {
  AnnouncementActivityEventType,
  AnnouncementAudienceType,
  AnnouncementStatus,
  AnnouncementType,
  MembershipStatus,
  Prisma
} from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { notifyEvent } from '@/modules/notifications';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

type AnnouncementContext = TenantScopedSession;

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;
const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_BANNER_SIZE_BYTES = 8 * 1024 * 1024;
const ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);
const ALLOWED_BANNER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BANNER_URL_LENGTH = 5000;

const audienceInputSchema = z.object({
  audienceType: z.nativeEnum(AnnouncementAudienceType),
  departmentId: z.string().min(1).optional().nullable(),
  jobTitleId: z.string().min(1).optional().nullable(),
  managerEmployeeId: z.string().min(1).optional().nullable(),
  officeId: z.string().min(1).optional().nullable(),
  employeeId: z.string().min(1).optional().nullable()
});

const attachmentInputSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  fileUrl: z.string().trim().min(1),
  storagePath: z.string().trim().min(1).max(500),
  mimeType: z.string().trim().min(1).max(120).nullable(),
  fileSizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_SIZE_BYTES)
});

const createAnnouncementSchema = z.object({
  tenantId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  subject: z.string().trim().min(3).max(220),
  contentHtml: z.string().trim().min(1).max(100_000),
  announcementType: z.nativeEnum(AnnouncementType),
  customTypeLabel: z.string().trim().min(2).max(80).optional().nullable(),
  publishAt: z.string().datetime().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional().default(true),
  status: z
    .nativeEnum(AnnouncementStatus)
    .optional()
    .default(AnnouncementStatus.draft),
  audiences: z.array(audienceInputSchema).min(1),
  attachments: z.array(attachmentInputSchema).max(10).default([]),
  bannerImageUrl: z.string().trim().min(1).max(MAX_BANNER_URL_LENGTH).optional().nullable(),
  bannerStoragePath: z.string().trim().min(1).max(500).optional().nullable()
});

const updateAnnouncementSchema = z.object({
  announcementId: z.string().min(1),
  tenantId: z.string().min(1),
  title: z.string().trim().min(3).max(160).optional(),
  subject: z.string().trim().min(3).max(220).optional(),
  contentHtml: z.string().trim().min(1).max(100_000).optional(),
  announcementType: z.nativeEnum(AnnouncementType).optional(),
  customTypeLabel: z.string().trim().min(2).max(80).optional().nullable(),
  publishAt: z.string().datetime().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional(),
  audiences: z.array(audienceInputSchema).min(1).optional(),
  attachments: z.array(attachmentInputSchema).max(10).optional(),
  bannerImageUrl: z.string().trim().min(1).max(MAX_BANNER_URL_LENGTH).optional().nullable(),
  bannerStoragePath: z.string().trim().min(1).max(500).optional().nullable()
});

const listAnnouncementsSchema = z.object({
  tenantId: z.string().min(1),
  search: z.string().trim().optional(),
  status: z.nativeEnum(AnnouncementStatus).optional(),
  announcementType: z.nativeEnum(AnnouncementType).optional(),
  isActive: z.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE)
});

const announcementIdInputSchema = z.object({
  announcementId: z.string().min(1),
  tenantId: z.string().min(1)
});

const scheduleAnnouncementSchema = z.object({
  announcementId: z.string().min(1),
  tenantId: z.string().min(1),
  publishAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional().nullable()
});

const setAnnouncementStatusSchema = z.object({
  announcementId: z.string().min(1),
  tenantId: z.string().min(1),
  status: z.enum(['archived', 'draft']),
  isActive: z.boolean().optional()
});

const essListSchema = z.object({
  tenantId: z.string().min(1),
  search: z.string().trim().optional(),
  announcementType: z.nativeEnum(AnnouncementType).optional(),
  status: z.enum(['active', 'expired']).default('active'),
  unreadOnly: z.boolean().optional().default(false),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE)
});

const ensureTenantScope = (tenantId: string, ctx: AnnouncementContext) => {
  if (ctx.tenantId !== tenantId) {
    throw new NotFoundError('Announcement');
  }
};

const ensureTenantAdmin = (ctx: AnnouncementContext) => {
  if (ctx.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const normalizeContentText = (value: string) =>
  value
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const ANNOUNCEMENT_RICH_TEXT_ALLOWED_TAGS = new Set([
  'p',
  'div',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'span'
]);

const ANNOUNCEMENT_RICH_TEXT_ALLOWED_FONT_SIZES = new Set([
  '0.875rem',
  '1rem',
  '1.125rem',
  '1.25rem'
]);

const sanitizeAnnouncementRichTextHtml = (value: string | null | undefined): string | null => {
  if (value == null) {
    return null;
  }

  const withoutDangerousBlocks = value
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, '');

  return withoutDangerousBlocks.replace(/<\/?\s*([a-zA-Z0-9]+)\b([^>]*)>/g, (match, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ANNOUNCEMENT_RICH_TEXT_ALLOWED_TAGS.has(tag)) {
      return '';
    }

    if (/^<\s*\//.test(match)) {
      return `</${tag}>`;
    }

    if (tag === 'br') {
      return '<br>';
    }

    if (tag === 'span') {
      const styleMatch = String(rawAttrs).match(/style\s*=\s*(["'])(.*?)\1/i);
      if (!styleMatch) {
        return '<span>';
      }

      const fontSizeMatch = styleMatch[2].match(/font-size\s*:\s*([^;]+)\s*;?/i);
      if (!fontSizeMatch) {
        return '<span>';
      }

      const fontSize = fontSizeMatch[1].trim().toLowerCase();
      if (!ANNOUNCEMENT_RICH_TEXT_ALLOWED_FONT_SIZES.has(fontSize)) {
        return '<span>';
      }

      return `<span style="font-size: ${fontSize}">`;
    }

    return `<${tag}>`;
  });
};

const truncate = (value: string, max = 140) =>
  value.length <= max ? value : `${value.slice(0, max - 1)}...`;

const getActorEmployeeId = async (ctx: AnnouncementContext) =>
  (
    await prisma.employee.findFirst({
      where: {
        tenantId: ctx.tenantId,
        membershipId: ctx.membershipId
      },
      select: {
        id: true
      }
    })
  )?.id ?? null;

const validateAudienceRecord = (audience: z.infer<typeof audienceInputSchema>) => {
  switch (audience.audienceType) {
    case AnnouncementAudienceType.all_employees:
      return;
    case AnnouncementAudienceType.department:
      if (!audience.departmentId) {
        throw new ValidationError('departmentId is required for department audience');
      }
      return;
    case AnnouncementAudienceType.designation:
      if (!audience.jobTitleId) {
        throw new ValidationError('jobTitleId is required for designation audience');
      }
      return;
    case AnnouncementAudienceType.team:
      if (!audience.managerEmployeeId) {
        throw new ValidationError('managerEmployeeId is required for team audience');
      }
      return;
    case AnnouncementAudienceType.location:
      if (!audience.officeId) {
        throw new ValidationError('officeId is required for location audience');
      }
      return;
    case AnnouncementAudienceType.selected_employee:
      if (!audience.employeeId) {
        throw new ValidationError('employeeId is required for selected employee audience');
      }
      return;
    default:
      throw new ValidationError('Invalid audience type');
  }
};

const validateAudienceReferences = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  audiences: z.infer<typeof audienceInputSchema>[]
) => {
  const departmentIds = Array.from(
    new Set(audiences.map((item) => item.departmentId).filter(Boolean) as string[])
  );
  const jobTitleIds = Array.from(
    new Set(audiences.map((item) => item.jobTitleId).filter(Boolean) as string[])
  );
  const managerEmployeeIds = Array.from(
    new Set(audiences.map((item) => item.managerEmployeeId).filter(Boolean) as string[])
  );
  const officeIds = Array.from(
    new Set(audiences.map((item) => item.officeId).filter(Boolean) as string[])
  );
  const employeeIds = Array.from(
    new Set(audiences.map((item) => item.employeeId).filter(Boolean) as string[])
  );

  const [departments, jobTitles, managers, offices, employees] = await Promise.all([
    departmentIds.length
      ? tx.department.findMany({
          where: { tenantId, id: { in: departmentIds } },
          select: { id: true }
        })
      : Promise.resolve([]),
    jobTitleIds.length
      ? tx.jobTitle.findMany({
          where: { tenantId, id: { in: jobTitleIds } },
          select: { id: true }
        })
      : Promise.resolve([]),
    managerEmployeeIds.length
      ? tx.employee.findMany({
          where: { tenantId, id: { in: managerEmployeeIds } },
          select: { id: true }
        })
      : Promise.resolve([]),
    officeIds.length
      ? tx.office.findMany({
          where: { tenantId, id: { in: officeIds } },
          select: { id: true }
        })
      : Promise.resolve([]),
    employeeIds.length
      ? tx.employee.findMany({
          where: { tenantId, id: { in: employeeIds } },
          select: { id: true }
        })
      : Promise.resolve([])
  ]);

  if (departments.length !== departmentIds.length) {
    throw new ValidationError('One or more departments are invalid for this tenant');
  }

  if (jobTitles.length !== jobTitleIds.length) {
    throw new ValidationError('One or more job titles are invalid for this tenant');
  }

  if (managers.length !== managerEmployeeIds.length) {
    throw new ValidationError('One or more team managers are invalid for this tenant');
  }

  if (offices.length !== officeIds.length) {
    throw new ValidationError('One or more offices are invalid for this tenant');
  }

  if (employees.length !== employeeIds.length) {
    throw new ValidationError('One or more selected employees are invalid for this tenant');
  }
};

const createActivity = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    announcementId: string;
    actorMembershipId: string;
    actorEmployeeId: string | null;
    eventType: AnnouncementActivityEventType;
    eventLabel: string;
    oldValueJson?: Prisma.InputJsonValue | null;
    newValueJson?: Prisma.InputJsonValue | null;
  }
) => {
  const data: Prisma.AnnouncementActivityUncheckedCreateInput = {
    tenantId: input.tenantId,
    announcementId: input.announcementId,
    actorMembershipId: input.actorMembershipId,
    actorEmployeeId: input.actorEmployeeId ?? null,
    eventType: input.eventType,
    eventLabel: input.eventLabel
  };

  if (input.oldValueJson !== undefined) {
    data.oldValueJson =
      input.oldValueJson === null ? Prisma.JsonNull : input.oldValueJson;
  }

  if (input.newValueJson !== undefined) {
    data.newValueJson =
      input.newValueJson === null ? Prisma.JsonNull : input.newValueJson;
  }

  return tx.announcementActivity.create({ data });
};

const serializeAudience = (item: {
  id: string;
  audienceType: AnnouncementAudienceType;
  departmentId: string | null;
  jobTitleId: string | null;
  managerEmployeeId: string | null;
  officeId: string | null;
  employeeId: string | null;
}) => ({
  id: item.id,
  audienceType: item.audienceType,
  departmentId: item.departmentId,
  jobTitleId: item.jobTitleId,
  managerEmployeeId: item.managerEmployeeId,
  officeId: item.officeId,
  employeeId: item.employeeId
});

const serializeAnnouncement = (announcement: {
  id: string;
  tenantId: string;
  title: string;
  subject: string;
  contentHtml: string;
  contentText: string;
  announcementType: AnnouncementType;
  customTypeLabel: string | null;
  status: AnnouncementStatus;
  isActive: boolean;
  publishAt: Date | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
  bannerImageUrl: string | null;
  bannerStoragePath: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdByMembershipId: string;
  updatedByMembershipId: string | null;
  attachments?: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    storagePath: string;
    mimeType: string | null;
    fileSizeBytes: number;
    createdAt: Date;
  }>;
  audiences?: Array<{
    id: string;
    audienceType: AnnouncementAudienceType;
    departmentId: string | null;
    jobTitleId: string | null;
    managerEmployeeId: string | null;
    officeId: string | null;
    employeeId: string | null;
  }>;
}) => ({
  id: announcement.id,
  tenantId: announcement.tenantId,
  title: announcement.title,
  subject: announcement.subject,
  contentHtml: announcement.contentHtml,
  contentText: announcement.contentText,
  announcementType: announcement.announcementType,
  customTypeLabel: announcement.customTypeLabel,
  status: announcement.status,
  isActive: announcement.isActive,
  publishAt: announcement.publishAt?.toISOString() ?? null,
  publishedAt: announcement.publishedAt?.toISOString() ?? null,
  expiresAt: announcement.expiresAt?.toISOString() ?? null,
  bannerImageUrl: announcement.bannerImageUrl,
  bannerStoragePath: announcement.bannerStoragePath,
  createdByMembershipId: announcement.createdByMembershipId,
  updatedByMembershipId: announcement.updatedByMembershipId,
  createdAt: announcement.createdAt.toISOString(),
  updatedAt: announcement.updatedAt.toISOString(),
  attachments:
    announcement.attachments?.map((item) => ({
      id: item.id,
      fileName: item.fileName,
      fileUrl: item.fileUrl,
      storagePath: item.storagePath,
      mimeType: item.mimeType,
      fileSizeBytes: item.fileSizeBytes,
      createdAt: item.createdAt.toISOString()
    })) ?? [],
  audiences: announcement.audiences?.map(serializeAudience) ?? []
});

const buildAnnouncementNotificationPayload = (announcement: {
  id: string;
  title: string;
  subject: string;
  contentText: string;
}) => ({
  entityType: 'announcement',
  entityId: announcement.id,
  title: announcement.title,
  message: truncate(announcement.subject || announcement.contentText, 180),
  actionUrl: `/ess/announcements/${announcement.id}`
});

const resolveAudienceMembershipIds = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    audiences: Array<{
      audienceType: AnnouncementAudienceType;
      departmentId: string | null;
      jobTitleId: string | null;
      managerEmployeeId: string | null;
      officeId: string | null;
      employeeId: string | null;
    }>;
  }
) => {
  const dedupedMembershipIds = new Set<string>();
  const hasAllEmployees = input.audiences.some(
    (item) => item.audienceType === AnnouncementAudienceType.all_employees
  );

  if (hasAllEmployees) {
    const memberships = await tx.membership.findMany({
      where: {
        tenantId: input.tenantId,
        status: MembershipStatus.active
      },
      select: {
        id: true
      }
    });
    memberships.forEach((membership) => dedupedMembershipIds.add(membership.id));
  }

  const departmentIds = Array.from(
    new Set(
      input.audiences
        .filter((item) => item.audienceType === AnnouncementAudienceType.department)
        .map((item) => item.departmentId)
        .filter(Boolean) as string[]
    )
  );

  const managerEmployeeIds = Array.from(
    new Set(
      input.audiences
        .filter((item) => item.audienceType === AnnouncementAudienceType.team)
        .map((item) => item.managerEmployeeId)
        .filter(Boolean) as string[]
    )
  );

  const selectedEmployeeIds = Array.from(
    new Set(
      input.audiences
        .filter((item) => item.audienceType === AnnouncementAudienceType.selected_employee)
        .map((item) => item.employeeId)
        .filter(Boolean) as string[]
    )
  );

  const jobTitleIds = Array.from(
    new Set(
      input.audiences
        .filter((item) => item.audienceType === AnnouncementAudienceType.designation)
        .map((item) => item.jobTitleId)
        .filter(Boolean) as string[]
    )
  );

  const officeIds = Array.from(
    new Set(
      input.audiences
        .filter((item) => item.audienceType === AnnouncementAudienceType.location)
        .map((item) => item.officeId)
        .filter(Boolean) as string[]
    )
  );

  const addEmployeesToRecipientSet = (
    employees: Array<{
      membershipId: string | null;
    }>
  ) => {
    employees.forEach((employee) => {
      if (employee.membershipId) {
        dedupedMembershipIds.add(employee.membershipId);
      }
    });
  };

  if (departmentIds.length > 0) {
    const employees = await tx.employee.findMany({
      where: {
        tenantId: input.tenantId,
        departmentId: { in: departmentIds },
        membershipId: { not: null },
        employmentStatus: {
          not: 'terminated'
        }
      },
      select: {
        membershipId: true
      }
    });
    addEmployeesToRecipientSet(employees);
  }

  if (managerEmployeeIds.length > 0) {
    const employees = await tx.employee.findMany({
      where: {
        tenantId: input.tenantId,
        managerEmployeeId: { in: managerEmployeeIds },
        membershipId: { not: null },
        employmentStatus: {
          not: 'terminated'
        }
      },
      select: {
        membershipId: true
      }
    });
    addEmployeesToRecipientSet(employees);
  }

  if (selectedEmployeeIds.length > 0) {
    const employees = await tx.employee.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: selectedEmployeeIds },
        membershipId: { not: null },
        employmentStatus: {
          not: 'terminated'
        }
      },
      select: {
        membershipId: true
      }
    });
    addEmployeesToRecipientSet(employees);
  }

  if (jobTitleIds.length > 0) {
    const jobTitles = await tx.jobTitle.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: jobTitleIds }
      },
      select: { id: true }
    });
    if (jobTitles.length > 0) {
      const employees = await tx.employee.findMany({
        where: {
          tenantId: input.tenantId,
          membershipId: { not: null },
          employmentStatus: {
            not: 'terminated'
          },
          jobTitleId: {
            in: jobTitles.map((item) => item.id)
          }
        },
        select: {
          membershipId: true
        }
      });
      addEmployeesToRecipientSet(employees);
    }
  }

  if (officeIds.length > 0) {
    const offices = await tx.office.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: officeIds }
      },
      select: { id: true }
    });
    if (offices.length > 0) {
      const employees = await tx.employee.findMany({
        where: {
          tenantId: input.tenantId,
          membershipId: { not: null },
          employmentStatus: {
            not: 'terminated'
          },
          officeId: {
            in: offices.map((item) => item.id)
          }
        },
        select: {
          membershipId: true
        }
      });
      addEmployeesToRecipientSet(employees);
    }
  }

  return Array.from(dedupedMembershipIds);
};

const syncReadStatusesForRecipients = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    announcementId: string;
    recipientMembershipIds: string[];
  }
) => {
  const memberships = input.recipientMembershipIds.length
    ? await tx.membership.findMany({
        where: {
          tenantId: input.tenantId,
          id: {
            in: input.recipientMembershipIds
          },
          status: MembershipStatus.active
        },
        include: {
          employee: {
            select: { id: true }
          }
        }
      })
    : [];

  const membershipIds = memberships.map((membership) => membership.id);
  const existing = await tx.announcementReadStatus.findMany({
    where: {
      tenantId: input.tenantId,
      announcementId: input.announcementId
    },
    select: {
      id: true,
      membershipId: true
    }
  });

  const existingIds = new Set(existing.map((item) => item.membershipId));
  const nextIds = new Set(membershipIds);
  const toCreate = memberships.filter((membership) => !existingIds.has(membership.id));
  const toDeleteStatusIds = existing
    .filter((item) => !nextIds.has(item.membershipId))
    .map((item) => item.id);

  if (toCreate.length > 0) {
    await tx.announcementReadStatus.createMany({
      data: toCreate.map((membership) => ({
        tenantId: input.tenantId,
        announcementId: input.announcementId,
        membershipId: membership.id,
        employeeId: membership.employee?.id ?? null,
        readAt: null
      })),
      skipDuplicates: true
    });
  }

  if (toDeleteStatusIds.length > 0) {
    await tx.announcementReadStatus.deleteMany({
      where: {
        id: {
          in: toDeleteStatusIds
        }
      }
    });
  }

  return membershipIds;
};

const replaceAudiences = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    announcementId: string;
    audiences: z.infer<typeof audienceInputSchema>[];
  }
) => {
  await tx.announcementAudience.deleteMany({
    where: {
      tenantId: input.tenantId,
      announcementId: input.announcementId
    }
  });

  await tx.announcementAudience.createMany({
    data: input.audiences.map((item) => ({
      tenantId: input.tenantId,
      announcementId: input.announcementId,
      audienceType: item.audienceType,
      departmentId: item.departmentId ?? null,
      jobTitleId: item.jobTitleId ?? null,
      managerEmployeeId: item.managerEmployeeId ?? null,
      officeId: item.officeId ?? null,
      employeeId: item.employeeId ?? null
    }))
  });
};

const replaceAttachments = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    announcementId: string;
    attachments: z.infer<typeof attachmentInputSchema>[];
    uploadedByMembershipId: string;
  }
) => {
  await tx.announcementAttachment.deleteMany({
    where: {
      tenantId: input.tenantId,
      announcementId: input.announcementId
    }
  });

  if (input.attachments.length === 0) {
    return;
  }

  await tx.announcementAttachment.createMany({
    data: input.attachments.map((item) => ({
      tenantId: input.tenantId,
      announcementId: input.announcementId,
      uploadedByMembershipId: input.uploadedByMembershipId,
      fileName: item.fileName,
      fileUrl: item.fileUrl,
      storagePath: item.storagePath,
      mimeType: item.mimeType ?? null,
      fileSizeBytes: item.fileSizeBytes
    }))
  });
};

const getAnnouncementOrThrow = async (
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    announcementId: string;
  }
) => {
  const announcement = await tx.announcement.findFirst({
    where: {
      tenantId: input.tenantId,
      id: input.announcementId,
      deletedAt: null
    },
    include: {
      audiences: true,
      attachments: true
    }
  });

  if (!announcement) {
    throw new NotFoundError('Announcement', input.announcementId);
  }

  return announcement;
};

const emitAnnouncementNotification = async (input: {
  tenantId: string;
  actorMembershipId: string;
  announcement: {
    id: string;
    title: string;
    subject: string;
    contentText: string;
  };
  recipientMembershipIds: string[];
  eventType: 'published' | 'updated' | 'scheduled' | 'expired';
}) => {
  if (input.recipientMembershipIds.length === 0) {
    return;
  }

  const payload = buildAnnouncementNotificationPayload(input.announcement);
  const shouldIncludeActionUrl =
    input.eventType === 'published' || input.eventType === 'updated';
  const titlePrefix =
    input.eventType === 'published'
      ? 'New announcement'
      : input.eventType === 'updated'
        ? 'Announcement updated'
        : input.eventType === 'scheduled'
          ? 'Announcement scheduled'
          : 'Announcement expired';

  await notifyEvent({
    tenantId: input.tenantId,
    eventType: `announcement.${input.eventType}`,
    actorMembershipId: input.actorMembershipId,
    recipientMembershipIds: input.recipientMembershipIds,
    entityType: payload.entityType,
    entityId: payload.entityId,
    title: `${titlePrefix}: ${payload.title}`,
    message: payload.message,
    actionUrl: shouldIncludeActionUrl ? payload.actionUrl : null,
    metadata: {
      announcementId: input.announcement.id,
      announcementEvent: input.eventType
    }
  });
};

const applyLifecycleSyncForTenant = async (tenantId: string) => {
  const now = new Date();
  const publishes = await prisma.announcement.findMany({
    where: {
      tenantId,
      deletedAt: null,
      isActive: true,
      status: AnnouncementStatus.scheduled,
      publishAt: {
        lte: now
      }
    },
    include: {
      audiences: true
    },
    take: 25
  });

  for (const announcement of publishes) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.announcement.findUnique({
        where: {
          id: announcement.id
        },
        include: {
          audiences: true
        }
      });
      if (!current) {
        return;
      }
      if (
        current.status !== AnnouncementStatus.scheduled ||
        current.deletedAt ||
        !current.isActive ||
        !current.publishAt ||
        current.publishAt > now
      ) {
        return;
      }

      const recipients = await resolveAudienceMembershipIds(tx, {
        tenantId,
        audiences: current.audiences
      });
      await tx.announcement.update({
        where: { id: current.id },
        data: {
          status: AnnouncementStatus.published,
          publishedAt: now
        }
      });
      await syncReadStatusesForRecipients(tx, {
        tenantId,
        announcementId: current.id,
        recipientMembershipIds: recipients
      });
      await createActivity(tx, {
        tenantId,
        announcementId: current.id,
        actorMembershipId: current.updatedByMembershipId ?? current.createdByMembershipId,
        actorEmployeeId: null,
        eventType: AnnouncementActivityEventType.published,
        eventLabel: 'Announcement auto-published without scheduler',
        newValueJson: { publishedAt: now.toISOString() }
      });

      await emitAnnouncementNotification({
        tenantId,
        actorMembershipId: current.updatedByMembershipId ?? current.createdByMembershipId,
        announcement: {
          id: current.id,
          title: current.title,
          subject: current.subject,
          contentText: current.contentText
        },
        recipientMembershipIds: recipients,
        eventType: 'published'
      });
    });
  }

  const expirations = await prisma.announcement.findMany({
    where: {
      tenantId,
      deletedAt: null,
      status: AnnouncementStatus.published,
      expiresAt: {
        lte: now
      }
    },
    include: {
      readStatuses: {
        select: {
          membershipId: true
        }
      }
    },
    take: 25
  });

  for (const announcement of expirations) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.announcement.findUnique({
        where: {
          id: announcement.id
        },
        include: {
          readStatuses: {
            select: {
              membershipId: true
            }
          }
        }
      });
      if (
        !current ||
        current.status !== AnnouncementStatus.published ||
        current.deletedAt ||
        !current.expiresAt ||
        current.expiresAt > now
      ) {
        return;
      }

      await tx.announcement.update({
        where: { id: current.id },
        data: {
          status: AnnouncementStatus.expired
        }
      });

      await createActivity(tx, {
        tenantId,
        announcementId: current.id,
        actorMembershipId: current.updatedByMembershipId ?? current.createdByMembershipId,
        actorEmployeeId: null,
        eventType: AnnouncementActivityEventType.expired,
        eventLabel: 'Announcement auto-expired without scheduler',
        newValueJson: { expiredAt: now.toISOString() }
      });

      await emitAnnouncementNotification({
        tenantId,
        actorMembershipId: current.updatedByMembershipId ?? current.createdByMembershipId,
        announcement: {
          id: current.id,
          title: current.title,
          subject: current.subject,
          contentText: current.contentText
        },
        recipientMembershipIds: current.readStatuses.map((item) => item.membershipId),
        eventType: 'expired'
      });
    });
  }
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'announcements',
    auditEvent: true,
    message,
    ...payload
  });
};

const ensureTimelineIsValid = (publishAt: Date | null, expiresAt: Date | null) => {
  if (publishAt && expiresAt && expiresAt <= publishAt) {
    throw new ValidationError('Expiry date must be after publish date');
  }
};

const validateAttachmentPayload = (attachments: z.infer<typeof attachmentInputSchema>[]) => {
  for (const attachment of attachments) {
    if (attachment.fileSizeBytes <= 0) {
      throw new ValidationError('Attachment file size must be greater than zero');
    }
    if (attachment.fileSizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
      throw new ValidationError('Attachment size exceeds 10 MB limit');
    }
    if (attachment.mimeType && !ALLOWED_ATTACHMENT_TYPES.has(attachment.mimeType)) {
      throw new ValidationError('Unsupported attachment type');
    }
  }
};

export const listAnnouncements = async (
  input: z.input<typeof listAnnouncementsSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = listAnnouncementsSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  await applyLifecycleSyncForTenant(parsed.tenantId);

  const where: Prisma.AnnouncementWhereInput = {
    tenantId: parsed.tenantId,
    deletedAt: null,
    ...(parsed.status ? { status: parsed.status } : {}),
    ...(parsed.announcementType ? { announcementType: parsed.announcementType } : {}),
    ...(parsed.isActive === undefined ? {} : { isActive: parsed.isActive }),
    ...(parsed.search
      ? {
          OR: [
            { title: { contains: parsed.search, mode: 'insensitive' } },
            { subject: { contains: parsed.search, mode: 'insensitive' } },
            { contentText: { contains: parsed.search, mode: 'insensitive' } }
          ]
        }
      : {})
  };

  const skip = (parsed.page - 1) * parsed.pageSize;
  const [announcements, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      select: {
        id: true,
        title: true,
        subject: true,
        announcementType: true,
        status: true,
        isActive: true,
        publishAt: true,
        publishedAt: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            attachments: true
          }
        }
      },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: parsed.pageSize
    }),
    prisma.announcement.count({ where })
  ]);

  return {
    announcements: announcements.map((item) => ({
      id: item.id,
      title: item.title,
      subject: item.subject,
      announcementType: item.announcementType,
      status: item.status,
      isActive: item.isActive,
      publishAt: item.publishAt?.toISOString() ?? null,
      publishedAt: item.publishedAt?.toISOString() ?? null,
      expiresAt: item.expiresAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      attachmentsCount: item._count.attachments,
      audiences: []
    })),
    pagination: {
      page: parsed.page,
      pageSize: parsed.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / parsed.pageSize))
    }
  };
};

export const getAnnouncementById = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  await applyLifecycleSyncForTenant(parsed.tenantId);

  const announcement = await prisma.announcement.findFirst({
    where: {
      tenantId: parsed.tenantId,
      id: parsed.announcementId,
      deletedAt: null
    },
    include: {
      audiences: true,
      attachments: true,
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
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      }
    }
  });

  if (!announcement) {
    throw new NotFoundError('Announcement', parsed.announcementId);
  }

  return {
    announcement: serializeAnnouncement(announcement),
    activities: announcement.activities.map((item) => ({
      id: item.id,
      eventType: item.eventType,
      eventLabel: item.eventLabel,
      oldValue: item.oldValueJson,
      newValue: item.newValueJson,
      actor: {
        membershipId: item.actorMembershipId,
        displayName: item.actorMembership.user.displayName,
        email: item.actorMembership.user.email
      },
      createdAt: item.createdAt.toISOString()
    }))
  };
};

export const createAnnouncement = async (
  input: z.input<typeof createAnnouncementSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = createAnnouncementSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);

  parsed.audiences.forEach(validateAudienceRecord);
  validateAttachmentPayload(parsed.attachments);

  if (parsed.customTypeLabel && parsed.announcementType !== AnnouncementType.custom) {
    throw new ValidationError('customTypeLabel is allowed only for custom announcement type');
  }
  if (parsed.announcementType === AnnouncementType.custom && !parsed.customTypeLabel) {
    throw new ValidationError('customTypeLabel is required for custom announcement type');
  }

  const publishAt = parsed.publishAt ? new Date(parsed.publishAt) : null;
  const expiresAt = parsed.expiresAt ? new Date(parsed.expiresAt) : null;
  ensureTimelineIsValid(publishAt, expiresAt);
  const sanitizedContentHtml = (() => {
    const sanitized = sanitizeAnnouncementRichTextHtml(parsed.contentHtml);
    if (!sanitized || !normalizeContentText(sanitized)) {
      throw new ValidationError('Announcement content is required');
    }
    return sanitized;
  })();

  const actorEmployeeId = await getActorEmployeeId(ctx);
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    await validateAudienceReferences(tx, parsed.tenantId, parsed.audiences);

    if (parsed.status === AnnouncementStatus.scheduled && (!publishAt || publishAt <= now)) {
      throw new ValidationError('Scheduled announcement requires a future publish date');
    }

    const announcement = await tx.announcement.create({
      data: {
        tenantId: parsed.tenantId,
        title: parsed.title,
        subject: parsed.subject,
        contentHtml: sanitizedContentHtml,
        contentText: normalizeContentText(sanitizedContentHtml),
        announcementType: parsed.announcementType,
        customTypeLabel: parsed.customTypeLabel ?? null,
        status: parsed.status,
        isActive: parsed.isActive,
        publishAt,
        publishedAt: parsed.status === AnnouncementStatus.published ? now : null,
        expiresAt,
        bannerImageUrl: parsed.bannerImageUrl ?? null,
        bannerStoragePath: parsed.bannerStoragePath ?? null,
        createdByMembershipId: ctx.membershipId,
        updatedByMembershipId: ctx.membershipId
      }
    });

    await replaceAudiences(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      audiences: parsed.audiences
    });
    await replaceAttachments(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      attachments: parsed.attachments,
      uploadedByMembershipId: ctx.membershipId
    });

    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: AnnouncementActivityEventType.created,
      eventLabel: 'Announcement created',
      newValueJson: {
        title: announcement.title,
        subject: announcement.subject,
        status: announcement.status
      }
    });

    const audienceRows = await tx.announcementAudience.findMany({
      where: {
        tenantId: parsed.tenantId,
        announcementId: announcement.id
      }
    });

    const recipients = await resolveAudienceMembershipIds(tx, {
      tenantId: parsed.tenantId,
      audiences: audienceRows
    });

    if (parsed.status === AnnouncementStatus.published) {
      await syncReadStatusesForRecipients(tx, {
        tenantId: parsed.tenantId,
        announcementId: announcement.id,
        recipientMembershipIds: recipients
      });
      await createActivity(tx, {
        tenantId: parsed.tenantId,
        announcementId: announcement.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId,
        eventType: AnnouncementActivityEventType.published,
        eventLabel: 'Announcement published',
        newValueJson: { publishedAt: now.toISOString() }
      });
    }

    if (parsed.status === AnnouncementStatus.scheduled) {
      await createActivity(tx, {
        tenantId: parsed.tenantId,
        announcementId: announcement.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId,
        eventType: AnnouncementActivityEventType.scheduled,
        eventLabel: 'Announcement scheduled',
        newValueJson: { publishAt: publishAt?.toISOString() ?? null }
      });
    }

    const createdAnnouncement = await tx.announcement.findUniqueOrThrow({
      where: {
        id: announcement.id
      },
      include: {
        audiences: true,
        attachments: true
      }
    });

    return {
      announcement: createdAnnouncement,
      publishedNotification:
        parsed.status === AnnouncementStatus.published
          ? {
              announcement: {
                id: announcement.id,
                title: announcement.title,
                subject: announcement.subject,
                contentText: announcement.contentText
              },
              recipients
            }
          : null,
      scheduledNotification:
        parsed.status === AnnouncementStatus.scheduled
          ? {
              announcement: {
                id: announcement.id,
                title: announcement.title,
                subject: announcement.subject,
                contentText: announcement.contentText
              },
              recipients
            }
          : null
    };
  });

  if (result.publishedNotification) {
    await emitAnnouncementNotification({
      tenantId: parsed.tenantId,
      actorMembershipId: ctx.membershipId,
      announcement: result.publishedNotification.announcement,
      recipientMembershipIds: result.publishedNotification.recipients,
      eventType: 'published'
    });
  }

  if (result.scheduledNotification) {
    await emitAnnouncementNotification({
      tenantId: parsed.tenantId,
      actorMembershipId: ctx.membershipId,
      announcement: result.scheduledNotification.announcement,
      recipientMembershipIds: result.scheduledNotification.recipients,
      eventType: 'scheduled'
    });
  }

  logAuditEvent('Announcement created', {
    tenantId: parsed.tenantId,
    announcementId: result.announcement.id,
    actorMembershipId: ctx.membershipId,
    status: result.announcement.status
  });

  return serializeAnnouncement(result.announcement);
};

export const updateAnnouncement = async (
  input: z.input<typeof updateAnnouncementSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = updateAnnouncementSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);

  if (parsed.audiences) {
    parsed.audiences.forEach(validateAudienceRecord);
  }
  if (parsed.attachments) {
    validateAttachmentPayload(parsed.attachments);
  }

  const actorEmployeeId = await getActorEmployeeId(ctx);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await getAnnouncementOrThrow(tx, {
      tenantId: parsed.tenantId,
      announcementId: parsed.announcementId
    });

    if (existing.status === AnnouncementStatus.expired) {
      throw new ValidationError('Expired announcements cannot be edited');
    }

    if (parsed.announcementType && parsed.announcementType !== AnnouncementType.custom && parsed.customTypeLabel) {
      throw new ValidationError('customTypeLabel is allowed only for custom announcement type');
    }

    const nextAnnouncementType = parsed.announcementType ?? existing.announcementType;
    const nextCustomTypeLabel =
      parsed.customTypeLabel === undefined ? existing.customTypeLabel : parsed.customTypeLabel;

    if (nextAnnouncementType === AnnouncementType.custom && !nextCustomTypeLabel) {
      throw new ValidationError('customTypeLabel is required for custom announcement type');
    }

    const publishAt =
      parsed.publishAt === undefined
        ? existing.publishAt
        : parsed.publishAt
          ? new Date(parsed.publishAt)
          : null;
    const expiresAt =
      parsed.expiresAt === undefined
        ? existing.expiresAt
        : parsed.expiresAt
          ? new Date(parsed.expiresAt)
          : null;

    ensureTimelineIsValid(publishAt ?? null, expiresAt ?? null);
    const nextContentHtml =
      parsed.contentHtml === undefined
        ? existing.contentHtml
        : (() => {
            const sanitized = sanitizeAnnouncementRichTextHtml(parsed.contentHtml);
            if (!sanitized || !normalizeContentText(sanitized)) {
              throw new ValidationError('Announcement content is required');
            }
            return sanitized;
          })();

    const updatedRecord = await tx.announcement.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        subject: parsed.subject ?? existing.subject,
        contentHtml: nextContentHtml,
        contentText:
          parsed.contentHtml !== undefined
            ? normalizeContentText(nextContentHtml)
            : existing.contentText,
        announcementType: nextAnnouncementType,
        customTypeLabel: nextCustomTypeLabel ?? null,
        publishAt: publishAt ?? null,
        expiresAt: expiresAt ?? null,
        isActive: parsed.isActive ?? existing.isActive,
        bannerImageUrl:
          parsed.bannerImageUrl === undefined
            ? existing.bannerImageUrl
            : parsed.bannerImageUrl,
        bannerStoragePath:
          parsed.bannerStoragePath === undefined
            ? existing.bannerStoragePath
            : parsed.bannerStoragePath,
        updatedByMembershipId: ctx.membershipId
      }
    });

    if (parsed.audiences) {
      await validateAudienceReferences(tx, parsed.tenantId, parsed.audiences);
      await replaceAudiences(tx, {
        tenantId: parsed.tenantId,
        announcementId: existing.id,
        audiences: parsed.audiences
      });
      await createActivity(tx, {
        tenantId: parsed.tenantId,
        announcementId: existing.id,
        actorMembershipId: ctx.membershipId,
        actorEmployeeId,
        eventType: AnnouncementActivityEventType.audience_modified,
        eventLabel: 'Audience modified',
        oldValueJson: existing.audiences.map(serializeAudience),
        newValueJson: parsed.audiences.map((audience) => ({
          audienceType: audience.audienceType,
          departmentId: audience.departmentId ?? null,
          jobTitleId: audience.jobTitleId ?? null,
          managerEmployeeId: audience.managerEmployeeId ?? null,
          officeId: audience.officeId ?? null,
          employeeId: audience.employeeId ?? null
        }))
      });
    }

    if (parsed.attachments) {
      await replaceAttachments(tx, {
        tenantId: parsed.tenantId,
        announcementId: existing.id,
        attachments: parsed.attachments,
        uploadedByMembershipId: ctx.membershipId
      });
    }

    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: existing.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: AnnouncementActivityEventType.updated,
      eventLabel: 'Announcement updated',
      oldValueJson: {
        title: existing.title,
        subject: existing.subject,
        status: existing.status
      },
      newValueJson: {
        title: updatedRecord.title,
        subject: updatedRecord.subject,
        status: updatedRecord.status
      }
    });

    const latest = await tx.announcement.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        audiences: true,
        attachments: true
      }
    });

    if (latest.status === AnnouncementStatus.published) {
      const recipients = await resolveAudienceMembershipIds(tx, {
        tenantId: parsed.tenantId,
        audiences: latest.audiences
      });
      await syncReadStatusesForRecipients(tx, {
        tenantId: parsed.tenantId,
        announcementId: latest.id,
        recipientMembershipIds: recipients
      });
      return {
        announcement: latest,
        updatedNotification: {
          announcement: {
            id: latest.id,
            title: latest.title,
            subject: latest.subject,
            contentText: latest.contentText
          },
          recipients
        }
      };
    }

    return {
      announcement: latest,
      updatedNotification: null
    };
  });

  if (result.updatedNotification) {
    await emitAnnouncementNotification({
      tenantId: parsed.tenantId,
      actorMembershipId: ctx.membershipId,
      announcement: result.updatedNotification.announcement,
      recipientMembershipIds: result.updatedNotification.recipients,
      eventType: 'updated'
    });
  }

  logAuditEvent('Announcement updated', {
    tenantId: parsed.tenantId,
    announcementId: parsed.announcementId,
    actorMembershipId: ctx.membershipId
  });

  return serializeAnnouncement(result.announcement);
};

export const publishAnnouncement = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const actorEmployeeId = await getActorEmployeeId(ctx);
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const announcement = await getAnnouncementOrThrow(tx, parsed);

    if (announcement.status === AnnouncementStatus.archived) {
      throw new ValidationError('Archived announcements cannot be published');
    }
    if (!announcement.isActive) {
      throw new ValidationError('Inactive announcements cannot be published');
    }

    const audiences = announcement.audiences;
    const recipients = await resolveAudienceMembershipIds(tx, {
      tenantId: parsed.tenantId,
      audiences
    });

    const updated = await tx.announcement.update({
      where: { id: announcement.id },
      data: {
        status: AnnouncementStatus.published,
        publishAt: announcement.publishAt ?? now,
        publishedAt: now,
        updatedByMembershipId: ctx.membershipId
      },
      include: {
        audiences: true,
        attachments: true
      }
    });

    await syncReadStatusesForRecipients(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      recipientMembershipIds: recipients
    });

    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: AnnouncementActivityEventType.published,
      eventLabel: 'Announcement published',
      newValueJson: { publishedAt: now.toISOString() }
    });

    return {
      announcement: updated,
      recipients
    };
  });

  await emitAnnouncementNotification({
    tenantId: parsed.tenantId,
    actorMembershipId: ctx.membershipId,
    announcement: {
      id: result.announcement.id,
      title: result.announcement.title,
      subject: result.announcement.subject,
      contentText: result.announcement.contentText
    },
    recipientMembershipIds: result.recipients,
    eventType: 'published'
  });

  logAuditEvent('Announcement published', {
    tenantId: parsed.tenantId,
    announcementId: parsed.announcementId,
    actorMembershipId: ctx.membershipId
  });

  return serializeAnnouncement(result.announcement);
};

export const scheduleAnnouncement = async (
  input: z.input<typeof scheduleAnnouncementSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = scheduleAnnouncementSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const actorEmployeeId = await getActorEmployeeId(ctx);
  const publishAt = new Date(parsed.publishAt);
  const expiresAt = parsed.expiresAt ? new Date(parsed.expiresAt) : null;
  const now = new Date();

  if (publishAt <= now) {
    throw new ValidationError('Scheduled publish time must be in the future');
  }
  ensureTimelineIsValid(publishAt, expiresAt);

  const result = await prisma.$transaction(async (tx) => {
    const announcement = await getAnnouncementOrThrow(tx, parsed);
    if (announcement.status === AnnouncementStatus.archived) {
      throw new ValidationError('Archived announcements cannot be scheduled');
    }

    const recipients = await resolveAudienceMembershipIds(tx, {
      tenantId: parsed.tenantId,
      audiences: announcement.audiences
    });

    const updated = await tx.announcement.update({
      where: { id: announcement.id },
      data: {
        status: AnnouncementStatus.scheduled,
        publishAt,
        expiresAt,
        updatedByMembershipId: ctx.membershipId
      },
      include: {
        audiences: true,
        attachments: true
      }
    });

    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: AnnouncementActivityEventType.scheduled,
      eventLabel: 'Announcement scheduled',
      oldValueJson: { publishAt: announcement.publishAt?.toISOString() ?? null },
      newValueJson: { publishAt: publishAt.toISOString() }
    });

    return {
      announcement: updated,
      recipients
    };
  });

  await emitAnnouncementNotification({
    tenantId: parsed.tenantId,
    actorMembershipId: ctx.membershipId,
    announcement: {
      id: result.announcement.id,
      title: result.announcement.title,
      subject: result.announcement.subject,
      contentText: result.announcement.contentText
    },
    recipientMembershipIds: result.recipients,
    eventType: 'scheduled'
  });

  logAuditEvent('Announcement scheduled', {
    tenantId: parsed.tenantId,
    announcementId: parsed.announcementId,
    actorMembershipId: ctx.membershipId,
    publishAt: publishAt.toISOString()
  });

  return serializeAnnouncement(result.announcement);
};

export const deleteAnnouncement = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const actorEmployeeId = await getActorEmployeeId(ctx);

  const deleted = await prisma.$transaction(async (tx) => {
    const announcement = await getAnnouncementOrThrow(tx, parsed);
    const now = new Date();
    const updated = await tx.announcement.update({
      where: { id: announcement.id },
      data: {
        deletedAt: now,
        status: AnnouncementStatus.archived,
        updatedByMembershipId: ctx.membershipId
      },
      include: {
        audiences: true,
        attachments: true
      }
    });
    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: AnnouncementActivityEventType.deleted,
      eventLabel: 'Announcement deleted',
      oldValueJson: { status: announcement.status },
      newValueJson: { status: AnnouncementStatus.archived, deletedAt: now.toISOString() }
    });
    return updated;
  });

  logAuditEvent('Announcement deleted', {
    tenantId: parsed.tenantId,
    announcementId: parsed.announcementId,
    actorMembershipId: ctx.membershipId
  });

  return serializeAnnouncement(deleted);
};

export const setAnnouncementState = async (
  input: z.input<typeof setAnnouncementStatusSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = setAnnouncementStatusSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);
  const actorEmployeeId = await getActorEmployeeId(ctx);

  const updated = await prisma.$transaction(async (tx) => {
    const announcement = await getAnnouncementOrThrow(tx, parsed);
    const nextStatus =
      parsed.status === 'archived' ? AnnouncementStatus.archived : AnnouncementStatus.draft;
    const nextIsActive = parsed.isActive ?? announcement.isActive;
    const activityType =
      nextIsActive === announcement.isActive
        ? AnnouncementActivityEventType.archived
        : nextIsActive
          ? AnnouncementActivityEventType.activated
          : AnnouncementActivityEventType.deactivated;
    const activityLabel =
      activityType === AnnouncementActivityEventType.archived
        ? 'Announcement archived'
        : activityType === AnnouncementActivityEventType.activated
          ? 'Announcement activated'
          : 'Announcement deactivated';

    const result = await tx.announcement.update({
      where: { id: announcement.id },
      data: {
        status: nextStatus,
        isActive: nextIsActive,
        updatedByMembershipId: ctx.membershipId
      },
      include: {
        audiences: true,
        attachments: true
      }
    });

    await createActivity(tx, {
      tenantId: parsed.tenantId,
      announcementId: announcement.id,
      actorMembershipId: ctx.membershipId,
      actorEmployeeId,
      eventType: activityType,
      eventLabel: activityLabel,
      oldValueJson: { status: announcement.status, isActive: announcement.isActive },
      newValueJson: { status: result.status, isActive: result.isActive }
    });

    return result;
  });

  logAuditEvent('Announcement state changed', {
    tenantId: parsed.tenantId,
    announcementId: parsed.announcementId,
    actorMembershipId: ctx.membershipId,
    status: updated.status,
    isActive: updated.isActive
  });

  return serializeAnnouncement(updated);
};

export const listAnnouncementActivities = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  ensureTenantAdmin(ctx);

  const announcement = await prisma.announcement.findFirst({
    where: {
      tenantId: parsed.tenantId,
      id: parsed.announcementId,
      deletedAt: null
    },
    select: {
      id: true
    }
  });

  if (!announcement) {
    throw new NotFoundError('Announcement', parsed.announcementId);
  }

  const activities = await prisma.announcementActivity.findMany({
    where: {
      tenantId: parsed.tenantId,
      announcementId: parsed.announcementId
    },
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
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });

  return activities.map((item) => ({
    id: item.id,
    eventType: item.eventType,
    eventLabel: item.eventLabel,
    oldValue: item.oldValueJson,
    newValue: item.newValueJson,
    actor: {
      membershipId: item.actorMembershipId,
      displayName: item.actorMembership.user.displayName,
      email: item.actorMembership.user.email
    },
    createdAt: item.createdAt.toISOString()
  }));
};

const getMembershipEmployeeOrThrow = async (ctx: AnnouncementContext) => {
  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: ctx.tenantId,
      membershipId: ctx.membershipId
    },
    select: {
      id: true
    }
  });
  if (!employee) {
    throw new NotFoundError('Employee');
  }
  return employee;
};

export const listEssAnnouncements = async (
  input: z.input<typeof essListSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = essListSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  await applyLifecycleSyncForTenant(parsed.tenantId);
  await getMembershipEmployeeOrThrow(ctx);

  const where: Prisma.AnnouncementReadStatusWhereInput = {
    tenantId: parsed.tenantId,
    membershipId: ctx.membershipId,
    ...(parsed.unreadOnly ? { readAt: null } : {}),
    announcement: {
      tenantId: parsed.tenantId,
      deletedAt: null,
      status: parsed.status === 'expired' ? AnnouncementStatus.expired : AnnouncementStatus.published,
      ...(parsed.status === 'active' ? { isActive: true } : {}),
      ...(parsed.announcementType
        ? {
            announcementType: parsed.announcementType
          }
        : {}),
      ...(parsed.search
        ? {
            OR: [
              { title: { contains: parsed.search, mode: 'insensitive' } },
              { subject: { contains: parsed.search, mode: 'insensitive' } },
              { contentText: { contains: parsed.search, mode: 'insensitive' } }
            ]
          }
        : {})
    }
  };

  const skip = (parsed.page - 1) * parsed.pageSize;

  const [rows, total, unreadCount] = await Promise.all([
    prisma.announcementReadStatus.findMany({
      where,
      include: {
        announcement: {
          include: {
            attachments: true
          }
        }
      },
      orderBy: [{ announcement: { publishedAt: 'desc' } }, { createdAt: 'desc' }],
      skip,
      take: parsed.pageSize
    }),
    prisma.announcementReadStatus.count({ where }),
    prisma.announcementReadStatus.count({
      where: {
        tenantId: parsed.tenantId,
        membershipId: ctx.membershipId,
        readAt: null,
        announcement: {
          tenantId: parsed.tenantId,
          deletedAt: null,
          status: AnnouncementStatus.published,
          isActive: true
        }
      }
    })
  ]);

  return {
    announcements: rows.map((row) => ({
      ...serializeAnnouncement({
        ...row.announcement,
        audiences: []
      }),
      readAt: row.readAt?.toISOString() ?? null
    })),
    unreadCount,
    pagination: {
      page: parsed.page,
      pageSize: parsed.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / parsed.pageSize))
    }
  };
};

export const getEssAnnouncementById = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  await applyLifecycleSyncForTenant(parsed.tenantId);
  const employee = await getMembershipEmployeeOrThrow(ctx);

  const row = await prisma.announcementReadStatus.findFirst({
    where: {
      tenantId: parsed.tenantId,
      membershipId: ctx.membershipId,
      announcementId: parsed.announcementId,
      announcement: {
        deletedAt: null,
        OR: [
          { status: AnnouncementStatus.expired },
          { status: AnnouncementStatus.published, isActive: true }
        ]
      }
    },
    include: {
      announcement: {
        include: {
          attachments: true,
          audiences: true
        }
      }
    }
  });

  if (!row) {
    throw new NotFoundError('Announcement', parsed.announcementId);
  }

  return {
    announcement: {
      ...serializeAnnouncement(row.announcement),
      readAt: row.readAt?.toISOString() ?? null
    },
    employeeId: employee.id
  };
};

export const markAnnouncementRead = async (
  input: z.input<typeof announcementIdInputSchema>,
  ctx: AnnouncementContext
) => {
  const parsed = announcementIdInputSchema.parse(input);
  ensureTenantScope(parsed.tenantId, ctx);
  await getMembershipEmployeeOrThrow(ctx);

  const readStatus = await prisma.announcementReadStatus.findFirst({
    where: {
      tenantId: parsed.tenantId,
      membershipId: ctx.membershipId,
      announcementId: parsed.announcementId,
      announcement: {
        deletedAt: null,
        status: AnnouncementStatus.published,
        isActive: true
      }
    }
  });

  if (!readStatus) {
    throw new NotFoundError('Announcement', parsed.announcementId);
  }

  const updated = await prisma.announcementReadStatus.update({
    where: {
      id: readStatus.id
    },
    data: {
      readAt: readStatus.readAt ?? new Date()
    },
    include: {
      announcement: true
    }
  });

  return {
    announcement: {
      ...serializeAnnouncement({
        ...updated.announcement,
        audiences: [],
        attachments: []
      }),
      readAt: updated.readAt?.toISOString() ?? null
    }
  };
};

export const getUnreadAnnouncementCount = async (
  tenantId: string,
  ctx: AnnouncementContext
) => {
  ensureTenantScope(tenantId, ctx);
  await getMembershipEmployeeOrThrow(ctx);
  await applyLifecycleSyncForTenant(tenantId);

  return prisma.announcementReadStatus.count({
    where: {
      tenantId,
      membershipId: ctx.membershipId,
      readAt: null,
      announcement: {
        tenantId,
        deletedAt: null,
        status: AnnouncementStatus.published,
        isActive: true
      }
    }
  });
};

export const announcementUtils = {
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_BANNER_SIZE_BYTES,
  ALLOWED_ATTACHMENT_TYPES,
  ALLOWED_BANNER_TYPES,
  audienceInputSchema,
  attachmentInputSchema,
  createAnnouncementSchema,
  updateAnnouncementSchema,
  listAnnouncementsSchema,
  announcementIdInputSchema,
  scheduleAnnouncementSchema,
  setAnnouncementStatusSchema,
  essListSchema,
  applyLifecycleSyncForTenant
};
