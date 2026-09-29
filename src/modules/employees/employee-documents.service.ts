import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';
import { notifyEvent } from '@/modules/notifications';
import { formatPayslipOfficeAddressLines } from '@/shared/payslip-company-address';
import { parseLegacyAddressText } from '@/shared/structured-address';

const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? 0 : value instanceof Prisma.Decimal ? value.toNumber() : value;

const formatTenantPayslipOfficeAddressLines = (settings: {
  officeAddressStreetName?: string | null;
  officeAddressLandmark?: string | null;
  officeAddressCity?: string | null;
  officeAddressState?: string | null;
  officeAddressPostalCode?: string | null;
  officeAddressCountry?: string | null;
  registeredAddress?: string | null;
} | null | undefined) => {
  const structuredLines = formatPayslipOfficeAddressLines({
    streetName: settings?.officeAddressStreetName,
    landmark: settings?.officeAddressLandmark,
    city: settings?.officeAddressCity,
    state: settings?.officeAddressState,
    postalCode: settings?.officeAddressPostalCode,
    country: settings?.officeAddressCountry
  });

  return structuredLines.length > 0
    ? structuredLines
    : formatPayslipOfficeAddressLines(parseLegacyAddressText(settings?.registeredAddress));
};

const payslipProfileEmployeeSelect = Prisma.validator<Prisma.EmployeeSelect>()({
  displayName: true,
  employeeCode: true,
  joinDate: true,
  designation: true,
  office: true,
  department: {
    select: {
      name: true
    }
  },
  jobTitleRecord: {
    select: {
      title: true
    }
  },
  officeRecord: {
    select: {
      name: true
    }
  },
  statutoryDetails: {
    select: {
      panNumber: true,
      uanNumber: true,
      epsAccountNumber: true
    }
  },
  personalDetails: {
    select: {
      gender: true
    }
  },
  bankDetails: {
    select: {
      bankName: true,
      bankAccountNumber: true
    }
  }
});

const parseAttendanceSummaryDetails = (
  value: unknown
): {
  employeeId?: string;
  employeeName?: string;
  employeeCode?: string | null;
  monthDays?: number;
  workingDays?: number;
  offDays?: number;
  payableDays?: number;
  lopDays?: number;
  paidLeaveDays?: number;
  presentDays?: number;
  absentDays?: number;
  holidayDays?: number;
  notes?: string;
} | null => {
  if (!value) {
    return null;
  }

  if (typeof value === 'object') {
    return value as {
      employeeId?: string;
      employeeName?: string;
      employeeCode?: string | null;
      monthDays?: number;
      calendarDays?: number;
      scheduledWorkingDays?: number;
      workingDays?: number;
      offDays?: number;
      weeklyOffDays?: number;
      payableDays?: number;
      lopDays?: number;
      workingDayPayableDays?: number;
      workingDayLopDays?: number;
      calendarDayPayableDays?: number;
      calendarDayLopDays?: number;
      joiningAdjustmentDays?: number;
      exitAdjustmentDays?: number;
      paidLeaveDays?: number;
      presentDays?: number;
      absentDays?: number;
      holidayDays?: number;
      notes?: string;
    };
  }

  if (typeof value !== 'string') {
    return null;
  }

  try {
    return JSON.parse(value) as {
      employeeId?: string;
      employeeName?: string;
      employeeCode?: string | null;
      monthDays?: number;
      calendarDays?: number;
      scheduledWorkingDays?: number;
      workingDays?: number;
      offDays?: number;
      weeklyOffDays?: number;
      payableDays?: number;
      lopDays?: number;
      workingDayPayableDays?: number;
      workingDayLopDays?: number;
      calendarDayPayableDays?: number;
      calendarDayLopDays?: number;
      joiningAdjustmentDays?: number;
      exitAdjustmentDays?: number;
      paidLeaveDays?: number;
      presentDays?: number;
      absentDays?: number;
      holidayDays?: number;
      notes?: string;
    };
  } catch {
    return null;
  }
};

const createCategorySchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(40),
  description: z.string().trim().max(240).optional().nullable(),
  visibleToEmployeeByDefault: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
});

const updateCategorySchema = z.object({
  categoryId: z.string().min(1),
  tenantId: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  code: z.string().trim().min(2).max(40).optional(),
  description: z.string().trim().max(240).optional().nullable(),
  visibleToEmployeeByDefault: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  status: z.enum(['active', 'archived']).optional()
});

const createDocumentSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  categoryId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  fileName: z.string().trim().max(160).optional().nullable(),
  fileUrl: z.string().url(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  visibleToEmployee: z.boolean().optional(),
  acknowledgementRequired: z.boolean().optional(),
  attachments: z
    .array(
      z.object({
        fileName: z.string().trim().max(160).optional().nullable(),
        fileUrl: z.string().url(),
        storagePath: z.string().trim().max(500).optional().nullable(),
        mimeType: z.string().trim().max(120).optional().nullable(),
        fileSizeBytes: z.coerce.number().int().min(0).optional().nullable()
      })
    )
    .optional()
});

const updateDocumentSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  documentId: z.string().min(1),
  categoryId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  fileName: z.string().trim().max(160).optional().nullable(),
  fileUrl: z.string().url().optional(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  visibleToEmployee: z.boolean().optional(),
  acknowledgementRequired: z.boolean().optional(),
  attachmentsToAdd: z
    .array(
      z.object({
        fileName: z.string().trim().max(160).optional().nullable(),
        fileUrl: z.string().url(),
        storagePath: z.string().trim().max(500).optional().nullable(),
        mimeType: z.string().trim().max(120).optional().nullable(),
        fileSizeBytes: z.coerce.number().int().min(0).optional().nullable()
      })
    )
    .optional(),
  attachmentIdsToRemove: z.array(z.string().min(1)).optional()
});

const createPayslipSchema = z.object({
  tenantId: z.string().min(1),
  employeeId: z.string().min(1),
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  title: z.string().trim().min(2).max(120),
  fileName: z.string().trim().max(160).optional().nullable(),
  fileUrl: z.string().url(),
  visibleToEmployee: z.boolean().default(true)
});

const defaultCategories = [
  {
    name: 'Work History',
    code: 'work_history',
    description: 'Offer letters, experience records, and prior work history.',
    visibleToEmployeeByDefault: true,
    sortOrder: 10
  },
  {
    name: 'Education',
    code: 'education',
    description: 'Academic certificates, marksheets, and education proofs.',
    visibleToEmployeeByDefault: true,
    sortOrder: 20
  },
  {
    name: 'KYC',
    code: 'kyc',
    description: 'Identity and address verification documents.',
    visibleToEmployeeByDefault: false,
    sortOrder: 30
  }
] as const;

const ensureTenantAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureEmployeeSession = (session: TenantScopedSession) => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }
};

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const formatAttachmentValue = (value: {
  id: string;
  fileName: string | null;
  fileUrl: string;
  storagePath: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: value.id,
  fileName: value.fileName,
  fileUrl: value.fileUrl,
  storagePath: value.storagePath,
  mimeType: value.mimeType,
  fileSizeBytes: value.fileSizeBytes,
  sortOrder: value.sortOrder,
  createdAt: value.createdAt.toISOString(),
  updatedAt: value.updatedAt.toISOString()
});

const ensureEmployeeInTenant = async (employeeId: string, tenantId: string) => {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      tenantId
    },
    select: {
      id: true,
      membershipId: true
    }
  });

  if (!employee) {
    throw new NotFoundError('Employee', employeeId);
  }

  return employee;
};

export const resolveEmployeeDocumentCategory = async (
  tenantId: string,
  categoryId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  const category = await prisma.employeeDocumentCategory.findFirst({
    where: {
      id: categoryId,
      tenantId,
      status: 'active'
    }
  });

  if (!category) {
    throw new NotFoundError('Employee document category', categoryId);
  }

  return category;
};

const resolveEmployeeDocumentEvents = (events: Array<{
  id: string;
  eventType: string;
  eventAt: Date;
  createdAt: Date;
  actorMembershipId: string;
  payloadJson: unknown;
  actorMembership: {
    id: string;
    role: string;
    status: string;
    user: {
      email: string;
      displayName: string;
    };
  };
}>) =>
  events.map((event) => ({
    id: event.id,
    eventType: event.eventType,
    eventAt: event.eventAt.toISOString(),
    createdAt: event.createdAt.toISOString(),
    actorMembershipId: event.actorMembershipId,
    actorMembership: {
      id: event.actorMembership.id,
      role: event.actorMembership.role,
      status: event.actorMembership.status,
      user: event.actorMembership.user
    },
    payload: event.payloadJson as Record<string, unknown> | null
  }));

const formatEmployeeDocument = (document: {
  id: string;
  tenantId: string;
  employeeId: string;
  categoryId: string;
  title: string;
  fileName: string | null;
  fileUrl: string;
  mimeType: string | null;
  notes: string | null;
  visibleToEmployee: boolean;
  version: number;
  acknowledgementRequired: boolean;
  acknowledgements?: Array<{
    id: string;
    documentVersion: number;
    acknowledgedByMembershipId: string;
    statementSnapshot: string;
    acknowledgedAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
  category: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    status: string;
    visibleToEmployeeByDefault: boolean;
    sortOrder: number;
  };
  attachments?: Array<{
    id: string;
    fileName: string | null;
    fileUrl: string;
    storagePath: string | null;
    mimeType: string | null;
    fileSizeBytes: number | null;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }>;
  events?: Array<{
    id: string;
    eventType: string;
    eventAt: Date;
    createdAt: Date;
    actorMembershipId: string;
    payloadJson: unknown;
    actorMembership: {
      id: string;
      role: string;
      status: string;
      user: {
        email: string;
        displayName: string;
      };
    };
  }>;
}) => {
  const events = document.events ?? [];
  const attachments = document.attachments?.length
    ? [...document.attachments]
        .sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.getTime() - right.createdAt.getTime())
        .map(formatAttachmentValue)
    : [
        {
          id: `${document.id}:legacy`,
          fileName: document.fileName,
          fileUrl: document.fileUrl,
          storagePath: null,
          mimeType: document.mimeType,
          fileSizeBytes: null,
          sortOrder: 0,
          createdAt: document.createdAt.toISOString(),
          updatedAt: document.updatedAt.toISOString()
        }
      ];
  const archivedEvent = [...events]
    .reverse()
    .find((event) => event.eventType === 'archived');

  return {
    id: document.id,
    tenantId: document.tenantId,
    employeeId: document.employeeId,
    categoryId: document.categoryId,
    title: document.title,
    fileName: document.fileName,
    fileUrl: document.fileUrl,
    mimeType: document.mimeType,
    notes: document.notes,
    visibleToEmployee: document.visibleToEmployee,
    version: document.version,
    acknowledgementRequired: document.acknowledgementRequired,
    acknowledgements: (document.acknowledgements ?? []).map((acknowledgement) => ({
      id: acknowledgement.id,
      documentVersion: acknowledgement.documentVersion,
      acknowledgedByMembershipId: acknowledgement.acknowledgedByMembershipId,
      statementSnapshot: acknowledgement.statementSnapshot,
      acknowledgedAt: acknowledgement.acknowledgedAt.toISOString()
    })),
    acknowledgementStatus: !document.acknowledgementRequired
      ? 'not_required' as const
      : (document.acknowledgements ?? []).some((item) => item.documentVersion === document.version)
        ? 'acknowledged' as const
        : 'pending' as const,
    acknowledgedAt: (document.acknowledgements ?? []).find(
      (item) => item.documentVersion === document.version
    )?.acknowledgedAt.toISOString() ?? null,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    archivedAt: archivedEvent?.eventAt.toISOString() ?? null,
    isArchived: Boolean(archivedEvent),
    category: {
      id: document.category.id,
      name: document.category.name,
      code: document.category.code,
      description: document.category.description,
      status: document.category.status,
      visibleToEmployeeByDefault: document.category.visibleToEmployeeByDefault,
      sortOrder: document.category.sortOrder
    },
    attachments,
    events: resolveEmployeeDocumentEvents(events)
  };
};

const logAuditEvent = (message: string, payload: Record<string, unknown>) => {
  logger.info({
    service: 'employees',
    auditEvent: true,
    message,
    ...payload
  });
};

const loadEmployeeDocumentRows = async (employeeId: string, tenantId: string) => {
  return prisma.employeeDocument.findMany({
    where: {
      tenantId,
      employeeId
    },
    include: {
      category: true,
      attachments: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      events: {
        orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          actorMembership: {
            include: {
              user: true
            }
          }
        }
      },
      acknowledgements: { orderBy: { acknowledgedAt: 'asc' } }
    },
    orderBy: [{ createdAt: 'desc' }]
  });
};

const splitEmployeeDocumentRows = (
  documents: Awaited<ReturnType<typeof loadEmployeeDocumentRows>>
) => {
  const formatted = documents.map(formatEmployeeDocument);

  return {
    activeDocuments: formatted.filter((document) => !document.isArchived),
    archivedDocuments: formatted.filter((document) => document.isArchived)
  };
};

const normalizeAttachmentInput = (attachment: {
  fileName?: string | null;
  fileUrl: string;
  storagePath?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
}) => ({
  fileName: normalizeValue(attachment.fileName),
  fileUrl: attachment.fileUrl,
  storagePath: normalizeValue(attachment.storagePath),
  mimeType: normalizeValue(attachment.mimeType),
  fileSizeBytes:
    attachment.fileSizeBytes === undefined || attachment.fileSizeBytes === null
      ? null
      : attachment.fileSizeBytes
});

const syncDocumentPrimaryAttachment = async (
  tx: Prisma.TransactionClient,
  documentId: string,
  tenantId: string
) => {
  const attachments = await tx.employeeDocumentAttachment.findMany({
    where: {
      tenantId,
      documentId
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
  });

  if (attachments.length === 0) {
    return null;
  }

  const primaryAttachment = attachments[0];
  await tx.employeeDocument.update({
    where: {
      id: documentId
    },
    data: {
      fileName: primaryAttachment.fileName,
      fileUrl: primaryAttachment.fileUrl,
      mimeType: primaryAttachment.mimeType
    }
  });

  return attachments;
};

export const getEmployeeDocumentById = async (
  documentId: string,
  tenantId: string,
  employeeId: string
) => {
  const document = await prisma.employeeDocument.findFirst({
    where: {
      id: documentId,
      tenantId,
      employeeId
    },
    include: {
      category: true,
      attachments: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      events: {
        orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          actorMembership: {
            include: {
              user: true
            }
          }
        }
      },
      acknowledgements: { orderBy: { acknowledgedAt: 'asc' } }
    }
  });

  if (!document) {
    throw new NotFoundError('Employee document', documentId);
  }

  return formatEmployeeDocument(document);
};

const ensureCategoryDefaults = async (tenantId: string) => {
  await prisma.employeeDocumentCategory.createMany({
    data: defaultCategories.map((category) => ({
      tenantId,
      ...category
    })),
    skipDuplicates: true
  });
};

export const listEmployeeDocumentCategories = async (
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureCategoryDefaults(tenantId);

  return prisma.employeeDocumentCategory.findMany({
    where: {
      tenantId,
      status: 'active'
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
  });
};

export const createEmployeeDocumentCategory = async (
  input: z.input<typeof createCategorySchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createCategorySchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  return prisma.employeeDocumentCategory.create({
    data: {
      tenantId: parsed.tenantId,
      name: parsed.name.trim(),
      code: parsed.code.trim().toLowerCase().replace(/\s+/g, '_'),
      description: normalizeValue(parsed.description),
      visibleToEmployeeByDefault: parsed.visibleToEmployeeByDefault,
      sortOrder: parsed.sortOrder
    }
  });
};

export const updateEmployeeDocumentCategory = async (
  input: z.input<typeof updateCategorySchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = updateCategorySchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  const existingCategory = await prisma.employeeDocumentCategory.findFirst({
    where: {
      id: parsed.categoryId,
      tenantId: parsed.tenantId
    }
  });

  if (!existingCategory) {
    throw new NotFoundError('Employee document category');
  }

  if (parsed.status === 'archived' && existingCategory.status !== 'archived') {
    const linkedDocumentCount = await prisma.employeeDocument.count({
      where: {
        tenantId: parsed.tenantId,
        categoryId: existingCategory.id
      }
    });

    if (linkedDocumentCount > 0) {
      throw new ConflictError(
        `Cannot archive "${existingCategory.name}" because it has ${String(linkedDocumentCount)} active document storage record${linkedDocumentCount === 1 ? '' : 's'}. Reassign or remove those documents first.`
      );
    }
  }

  return prisma.employeeDocumentCategory.update({
    where: {
      id: existingCategory.id
    },
    data: {
      name: parsed.name?.trim() ?? existingCategory.name,
      code:
        parsed.code?.trim().toLowerCase().replace(/\s+/g, '_') ?? existingCategory.code,
      description:
        parsed.description === undefined
          ? existingCategory.description
          : normalizeValue(parsed.description),
      visibleToEmployeeByDefault:
        parsed.visibleToEmployeeByDefault ?? existingCategory.visibleToEmployeeByDefault,
      sortOrder: parsed.sortOrder ?? existingCategory.sortOrder,
      status: parsed.status ?? existingCategory.status
    }
  });
};

export const deleteEmployeeDocumentCategory = async (
  categoryId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  const existingCategory = await prisma.employeeDocumentCategory.findFirst({
    where: {
      id: categoryId,
      tenantId
    },
    include: {
      documents: {
        select: {
          id: true
        },
        take: 1
      }
    }
  });

  if (!existingCategory) {
    throw new NotFoundError('Employee document category');
  }

  if (existingCategory.documents.length > 0) {
    throw new ConflictError(
      'This category is already used by employee documents. Remove or move those documents first.'
    );
  }

  await prisma.employeeDocumentCategory.delete({
    where: {
      id: existingCategory.id
    }
  });
};

export const listEmployeeDocuments = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  const rows = await loadEmployeeDocumentRows(employeeId, tenantId);
  return splitEmployeeDocumentRows(rows).activeDocuments;
};

export const createEmployeeDocument = async (
  input: z.input<typeof createDocumentSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createDocumentSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);
  const category = await resolveEmployeeDocumentCategory(
    parsed.tenantId,
    parsed.categoryId,
    session
  );
  const attachmentInputs = (parsed.attachments?.length
    ? parsed.attachments
    : parsed.fileUrl
      ? [
          {
            fileName: parsed.fileName,
            fileUrl: parsed.fileUrl,
            mimeType: parsed.mimeType,
            storagePath: null,
            fileSizeBytes: null
          }
        ]
      : []
  ).map(normalizeAttachmentInput);

  if (attachmentInputs.length === 0) {
    throw new ValidationError('At least one uploaded file is required');
  }
  if (parsed.acknowledgementRequired && !(parsed.visibleToEmployee ?? category.visibleToEmployeeByDefault)) {
    throw new ValidationError('Acknowledgement can only be required for employee-visible documents');
  }

  const document = await prisma.$transaction(async (tx) => {
    const created = await tx.employeeDocument.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        categoryId: parsed.categoryId,
        title: parsed.title.trim(),
        fileName: attachmentInputs[0].fileName,
        fileUrl: attachmentInputs[0].fileUrl,
        mimeType: attachmentInputs[0].mimeType,
        notes: normalizeValue(parsed.notes),
        visibleToEmployee: parsed.visibleToEmployee ?? category.visibleToEmployeeByDefault,
        acknowledgementRequired: Boolean(parsed.acknowledgementRequired)
      },
      include: {
        category: true
      }
    });

    await tx.employeeDocumentAttachment.createMany({
      data: attachmentInputs.map((attachment, index) => ({
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        documentId: created.id,
        fileName: attachment.fileName,
        fileUrl: attachment.fileUrl,
        storagePath: attachment.storagePath,
        mimeType: attachment.mimeType,
        fileSizeBytes: attachment.fileSizeBytes ?? null,
        sortOrder: index
      }))
    });

    await tx.employeeDocumentEvent.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        documentId: created.id,
        eventType: 'created',
        actorMembershipId: session.membershipId,
        payloadJson: {
          categoryId: parsed.categoryId,
          fileCount: attachmentInputs.length,
          visibleToEmployee: parsed.visibleToEmployee ?? category.visibleToEmployeeByDefault,
          acknowledgementRequired: Boolean(parsed.acknowledgementRequired)
        } as Prisma.InputJsonValue
      }
    });

    return created;
  });

  logAuditEvent('Employee document created', {
    actorUserId: session.userId,
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    documentId: document.id
  });

  if (parsed.acknowledgementRequired) {
    await notifyEmployeeDocumentAcknowledgementRequested({
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      documentId: document.id,
      title: parsed.title.trim(),
      version: 1,
      actorMembershipId: session.membershipId
    });
  }

  return getEmployeeDocumentById(document.id, parsed.tenantId, parsed.employeeId);
};

export const updateEmployeeDocument = async (
  input: z.input<typeof updateDocumentSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = updateDocumentSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  const existingDocument = await prisma.employeeDocument.findFirst({
    where: {
      id: parsed.documentId,
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId
    },
    include: {
      category: true,
      attachments: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      events: {
        orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          actorMembership: {
            include: {
              user: true
            }
          }
        }
      },
      acknowledgements: { orderBy: { acknowledgedAt: 'asc' } }
    }
  });

  if (!existingDocument) {
    throw new NotFoundError('Employee document', parsed.documentId);
  }

  const existingState = formatEmployeeDocument(existingDocument);
  if (existingState.isArchived) {
    throw new ConflictError('Archived employee documents cannot be edited');
  }

  const nextCategory =
    parsed.categoryId && parsed.categoryId !== existingDocument.categoryId
      ? await resolveEmployeeDocumentCategory(parsed.tenantId, parsed.categoryId, session)
      : existingDocument.category;

  const nextTitle = parsed.title?.trim() ?? existingDocument.title;
  const nextFileName =
    parsed.fileName === undefined
      ? existingDocument.fileName
      : normalizeValue(parsed.fileName);
  const nextFileUrl = parsed.fileUrl ?? existingDocument.fileUrl;
  const nextMimeType =
    parsed.mimeType === undefined
      ? existingDocument.mimeType
      : normalizeValue(parsed.mimeType);
  const nextNotes =
    parsed.notes === undefined ? existingDocument.notes : normalizeValue(parsed.notes);
  const nextVisibleToEmployee =
    parsed.visibleToEmployee ?? existingDocument.visibleToEmployee;
  const nextAcknowledgementRequired = nextVisibleToEmployee
    ? parsed.acknowledgementRequired ?? existingDocument.acknowledgementRequired
    : false;
  if (nextAcknowledgementRequired && !nextVisibleToEmployee) {
    throw new ValidationError('Acknowledgement can only be required for employee-visible documents');
  }
  const attachmentsToAdd = (parsed.attachmentsToAdd ?? []).map(normalizeAttachmentInput);
  const attachmentIdsToRemove = new Set(parsed.attachmentIdsToRemove ?? []);
  const attachmentChange = attachmentIdsToRemove.size > 0 || attachmentsToAdd.length > 0 ||
    nextFileUrl !== existingDocument.fileUrl || nextFileName !== existingDocument.fileName || nextMimeType !== existingDocument.mimeType;
  const nextVersion = existingDocument.version + (attachmentChange ? 1 : 0);
  const hasPersistedAttachments = existingDocument.attachments.length > 0;
  const remainingAttachmentRows = existingDocument.attachments.filter(
    (attachment) => !attachmentIdsToRemove.has(attachment.id)
  );

  if (
    hasPersistedAttachments &&
    remainingAttachmentRows.length + attachmentsToAdd.length === 0
  ) {
    throw new ConflictError('Employee documents must keep at least one uploaded file');
  }

  const changedFields: Record<string, unknown> = {};

  if (nextCategory.id !== existingDocument.categoryId) {
    changedFields.categoryId = {
      from: existingDocument.categoryId,
      to: nextCategory.id
    };
  }

  if (nextTitle !== existingDocument.title) {
    changedFields.title = { from: existingDocument.title, to: nextTitle };
  }

  if (nextFileName !== existingDocument.fileName) {
    changedFields.fileName = { from: existingDocument.fileName, to: nextFileName };
  }

  if (nextFileUrl !== existingDocument.fileUrl) {
    changedFields.fileUrl = { from: existingDocument.fileUrl, to: nextFileUrl };
  }

  if (nextMimeType !== existingDocument.mimeType) {
    changedFields.mimeType = { from: existingDocument.mimeType, to: nextMimeType };
  }

  if (nextNotes !== existingDocument.notes) {
    changedFields.notes = { from: existingDocument.notes, to: nextNotes };
  }

  if (nextVisibleToEmployee !== existingDocument.visibleToEmployee) {
    changedFields.visibleToEmployee = {
      from: existingDocument.visibleToEmployee,
      to: nextVisibleToEmployee
    };
  }
  if (nextAcknowledgementRequired !== existingDocument.acknowledgementRequired) {
    changedFields.acknowledgementRequired = { from: existingDocument.acknowledgementRequired, to: nextAcknowledgementRequired };
  }

  const updatedDocument = await prisma.$transaction(async (tx) => {
    const updated = await tx.employeeDocument.update({
      where: {
        id: existingDocument.id
      },
      data: {
        categoryId: nextCategory.id,
        title: nextTitle,
        fileName: nextFileName,
        fileUrl: nextFileUrl,
        mimeType: nextMimeType,
        notes: nextNotes,
        visibleToEmployee: nextVisibleToEmployee,
        acknowledgementRequired: nextAcknowledgementRequired,
        version: nextVersion
      },
      include: {
        category: true,
        attachments: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
        }
      }
    });

    if (attachmentIdsToRemove.size > 0) {
      await tx.employeeDocumentAttachment.deleteMany({
        where: {
          tenantId: parsed.tenantId,
          employeeId: parsed.employeeId,
          documentId: existingDocument.id,
          id: {
            in: [...attachmentIdsToRemove]
          }
        }
      });
    }

    if (attachmentsToAdd.length > 0) {
      const nextSortOrderStart = remainingAttachmentRows.reduce(
        (max, attachment) => Math.max(max, attachment.sortOrder),
        -1
      );

      await tx.employeeDocumentAttachment.createMany({
        data: attachmentsToAdd.map((attachment, index) => ({
          tenantId: parsed.tenantId,
          employeeId: parsed.employeeId,
          documentId: existingDocument.id,
          fileName: attachment.fileName,
          fileUrl: attachment.fileUrl,
          storagePath: attachment.storagePath,
          mimeType: attachment.mimeType,
          fileSizeBytes: attachment.fileSizeBytes ?? null,
          sortOrder: nextSortOrderStart + index + 1
        }))
      });
    }

    if (nextAcknowledgementRequired !== existingDocument.acknowledgementRequired) {
      await tx.employeeDocumentEvent.create({ data: {
        tenantId: parsed.tenantId, employeeId: parsed.employeeId, documentId: existingDocument.id,
        eventType: nextAcknowledgementRequired ? 'acknowledgement_required' : 'acknowledgement_requirement_removed',
        actorMembershipId: session.membershipId, payloadJson: { version: nextVersion } as Prisma.InputJsonValue
      } });
    }
    if (attachmentChange && nextAcknowledgementRequired) {
      await tx.employeeDocumentEvent.create({ data: {
        tenantId: parsed.tenantId, employeeId: parsed.employeeId, documentId: existingDocument.id,
        eventType: 'version_shared', actorMembershipId: session.membershipId,
        payloadJson: { version: nextVersion } as Prisma.InputJsonValue
      } });
      if (existingDocument.acknowledgements.some((item) => item.documentVersion === existingDocument.version)) {
        await tx.employeeDocumentEvent.create({ data: {
          tenantId: parsed.tenantId, employeeId: parsed.employeeId, documentId: existingDocument.id,
          eventType: 'acknowledgement_superseded', actorMembershipId: session.membershipId,
          payloadJson: { previousVersion: existingDocument.version, version: nextVersion } as Prisma.InputJsonValue
        } });
      }
    }

    await syncDocumentPrimaryAttachment(tx, existingDocument.id, parsed.tenantId);

    if (Object.keys(changedFields).length > 0) {
      await tx.employeeDocumentEvent.create({
        data: {
          tenantId: parsed.tenantId,
          employeeId: parsed.employeeId,
          documentId: updated.id,
          eventType: 'updated',
          actorMembershipId: session.membershipId,
          payloadJson: {
            changedFields
          } as Prisma.InputJsonValue
        }
      });
    }

    if (attachmentIdsToRemove.size > 0) {
      await tx.employeeDocumentEvent.create({
        data: {
          tenantId: parsed.tenantId,
          employeeId: parsed.employeeId,
          documentId: updated.id,
          eventType: 'attachment_removed',
          actorMembershipId: session.membershipId,
          payloadJson: {
            attachmentIds: [...attachmentIdsToRemove]
          } as Prisma.InputJsonValue
        }
      });
    }

    if (attachmentsToAdd.length > 0) {
      await tx.employeeDocumentEvent.create({
        data: {
          tenantId: parsed.tenantId,
          employeeId: parsed.employeeId,
          documentId: updated.id,
          eventType: 'attachment_added',
          actorMembershipId: session.membershipId,
          payloadJson: {
            fileCount: attachmentsToAdd.length
          } as Prisma.InputJsonValue
        }
      });
    }

    return updated;
  });

  if (Object.keys(changedFields).length > 0) {
    logAuditEvent('Employee document updated', {
      actorUserId: session.userId,
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      documentId: updatedDocument.id,
      changedFields: Object.keys(changedFields)
    });
  }

  if (
    nextAcknowledgementRequired &&
    (!existingDocument.acknowledgementRequired || attachmentChange)
  ) {
    await notifyEmployeeDocumentAcknowledgementRequested({
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      documentId: updatedDocument.id,
      title: nextTitle,
      version: nextVersion,
      actorMembershipId: session.membershipId
    });
  }

  return getEmployeeDocumentById(
    updatedDocument.id,
    parsed.tenantId,
    parsed.employeeId
  );
};

export const replaceEmployeeDocument = async (
  input: z.input<typeof updateDocumentSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = updateDocumentSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  const existingDocument = await prisma.employeeDocument.findFirst({
    where: {
      id: parsed.documentId,
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId
    },
    include: {
      category: true,
      attachments: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      events: {
        orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          actorMembership: {
            include: {
              user: true
            }
          }
        }
      },
      acknowledgements: { orderBy: { acknowledgedAt: 'asc' } }
    }
  });

  if (!existingDocument) {
    throw new NotFoundError('Employee document', parsed.documentId);
  }

  const existingState = formatEmployeeDocument(existingDocument);
  if (existingState.isArchived) {
    throw new ConflictError('Archived employee documents cannot be replaced');
  }

  if (!parsed.fileUrl) {
    throw new ValidationError('Replacement file URL is required');
  }

  const nextCategory =
    parsed.categoryId && parsed.categoryId !== existingDocument.categoryId
      ? await resolveEmployeeDocumentCategory(parsed.tenantId, parsed.categoryId, session)
      : existingDocument.category;

  const nextTitle = parsed.title?.trim() ?? existingDocument.title;
  const nextFileName = normalizeValue(parsed.fileName);
  const nextMimeType = normalizeValue(parsed.mimeType);
  const nextNotes =
    parsed.notes === undefined ? existingDocument.notes : normalizeValue(parsed.notes);
  const nextVisibleToEmployee =
    parsed.visibleToEmployee ?? existingDocument.visibleToEmployee;
  const replacementFileUrl = parsed.fileUrl;

  const { newDocument } = await prisma.$transaction(async (tx) => {
    await tx.employeeDocumentEvent.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        documentId: existingDocument.id,
        eventType: 'archived',
        actorMembershipId: session.membershipId,
        payloadJson: {
          reason: 'replaced',
          replacementTitle: nextTitle,
          replacementFileName: nextFileName
        } as Prisma.InputJsonValue
      }
    });

    const created = await tx.employeeDocument.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        categoryId: nextCategory.id,
        title: nextTitle,
        fileName: nextFileName,
        fileUrl: replacementFileUrl,
        mimeType: nextMimeType,
        notes: nextNotes,
        visibleToEmployee: nextVisibleToEmployee
      },
      include: {
        category: true
      }
    });

    await tx.employeeDocumentEvent.create({
      data: {
        tenantId: parsed.tenantId,
        employeeId: parsed.employeeId,
        documentId: created.id,
        eventType: 'created',
        actorMembershipId: session.membershipId,
        payloadJson: {
          sourceDocumentId: existingDocument.id,
          replacedDocumentId: existingDocument.id,
          categoryId: nextCategory.id,
          fileName: nextFileName,
          visibleToEmployee: nextVisibleToEmployee
        } as Prisma.InputJsonValue
      }
    });

    return {
      newDocument: created
    };
  });

  logAuditEvent('Employee document replaced', {
    actorUserId: session.userId,
    tenantId: parsed.tenantId,
    employeeId: parsed.employeeId,
    archivedDocumentId: parsed.documentId,
    documentId: newDocument.id
  });

  return {
    archivedDocument: await getEmployeeDocumentById(
      parsed.documentId,
      parsed.tenantId,
      parsed.employeeId
    ),
    document: await getEmployeeDocumentById(
      newDocument.id,
      parsed.tenantId,
      parsed.employeeId
    )
  };
};

export const archiveEmployeeDocument = async (
  documentId: string,
  tenantId: string,
  employeeId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);

  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  const existingDocument = await prisma.employeeDocument.findFirst({
    where: {
      id: documentId,
      tenantId,
      employeeId
    },
    include: {
      category: true,
      events: {
        orderBy: [{ eventAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          actorMembership: {
            include: {
              user: true
            }
          }
        }
      }
    }
  });

  if (!existingDocument) {
    throw new NotFoundError('Employee document', documentId);
  }

  const existingState = formatEmployeeDocument(existingDocument);
  if (existingState.isArchived) {
    throw new ConflictError('Archived employee documents cannot be archived again');
  }

  await prisma.$transaction(async (tx) => {
    const lockedDocuments = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT "id"
      FROM "employee_documents"
      WHERE "id" = ${existingDocument.id}
        AND "tenant_id" = ${tenantId}
        AND "employee_id" = ${employeeId}
      FOR UPDATE
    `);
    if (lockedDocuments.length === 0) throw new NotFoundError('Employee document', documentId);

    const archivedEvent = await tx.employeeDocumentEvent.findFirst({
      where: { tenantId, employeeId, documentId: existingDocument.id, eventType: 'archived' },
      select: { id: true }
    });
    if (archivedEvent) throw new ConflictError('Archived employee documents cannot be archived again');

    await tx.employeeDocumentEvent.create({
      data: {
        tenantId,
        employeeId,
        documentId: existingDocument.id,
        eventType: 'archived',
        actorMembershipId: session.membershipId,
        payloadJson: {
          reason: 'manual_archive'
        } as Prisma.InputJsonValue
      }
    });
  });

  logAuditEvent('Employee document archived', {
    actorUserId: session.userId,
    tenantId,
    employeeId,
    documentId: existingDocument.id
  });

  return getEmployeeDocumentById(existingDocument.id, tenantId, employeeId);
};

export const listEmployeeDocumentCollections = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  const rows = await loadEmployeeDocumentRows(employeeId, tenantId);
  return splitEmployeeDocumentRows(rows);
};

export const listEmployeePayslips = async (
  employeeId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  if (session.tenantId !== tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(employeeId, tenantId);

  const [legacyPayslips, payrollPayslips] = await Promise.all([
    prisma.employeePayslip.findMany({
      where: {
        tenantId,
        employeeId
      },
      orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }]
    }),
    prisma.payslip.findMany({
      where: {
        tenantId,
        employeeId,
        publishedAt: {
          not: null
        }
      },
      include: {
        payrollPeriod: {
          select: {
            periodMonth: true,
            periodYear: true
          }
        }
      },
      orderBy: [
        {
          payrollPeriod: {
            periodYear: 'desc'
          }
        },
        {
          payrollPeriod: {
            periodMonth: 'desc'
          }
        }
      ]
    })
  ]);

  return [
    ...payrollPayslips.map((payslip) => ({
      id: payslip.id,
      tenantId,
      employeeId,
      payMonth: payslip.payrollPeriod.periodMonth,
      payYear: payslip.payrollPeriod.periodYear,
      title: payslip.title,
      fileName: payslip.fileName,
      fileUrl: payslip.fileUrl ?? '',
      visibleToEmployee: true,
      createdAt: payslip.createdAt,
      updatedAt: payslip.updatedAt
    })),
    ...legacyPayslips
  ];
};

export const createEmployeePayslip = async (
  input: z.input<typeof createPayslipSchema>,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(session);
  const parsed = createPayslipSchema.parse(input);

  if (session.tenantId !== parsed.tenantId) {
    throw new NotFoundError('Tenant');
  }

  await ensureEmployeeInTenant(parsed.employeeId, parsed.tenantId);

  return prisma.employeePayslip.upsert({
    where: {
      employeeId_payMonth_payYear: {
        employeeId: parsed.employeeId,
        payMonth: parsed.payMonth,
        payYear: parsed.payYear
      }
    },
    update: {
      title: parsed.title.trim(),
      fileName: normalizeValue(parsed.fileName),
      fileUrl: parsed.fileUrl,
      visibleToEmployee: parsed.visibleToEmployee
    },
    create: {
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      payMonth: parsed.payMonth,
      payYear: parsed.payYear,
      title: parsed.title.trim(),
      fileName: normalizeValue(parsed.fileName),
      fileUrl: parsed.fileUrl,
      visibleToEmployee: parsed.visibleToEmployee
    }
  });
};

const getEssEmployee = async (session: TenantScopedSession) => {
  ensureEmployeeSession(session);

  const employee = await prisma.employee.findFirst({
    where: {
      tenantId: session.tenantId,
      membershipId: session.membershipId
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

export const listEssEmployeeDocuments = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const rows = await prisma.employeeDocument.findMany({
    where: {
      tenantId: session.tenantId,
      employeeId: employee.id,
      visibleToEmployee: true,
      events: {
        none: {
          eventType: 'archived'
        }
      }
    },
    include: {
      category: true,
      attachments: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      },
      acknowledgements: { orderBy: { acknowledgedAt: 'asc' } },
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { createdAt: 'desc' }]
  });

  return rows.map((document) => ({
    id: document.id,
    title: document.title,
    fileName: document.fileName,
    fileUrl: document.fileUrl,
    version: document.version,
    acknowledgementRequired: document.acknowledgementRequired,
    acknowledgementStatus: !document.acknowledgementRequired
      ? 'not_required' as const
      : document.acknowledgements.some((item) => item.documentVersion === document.version)
        ? 'acknowledged' as const
        : 'pending' as const,
    acknowledgedAt: document.acknowledgements.find(
      (item) => item.documentVersion === document.version
    )?.acknowledgedAt.toISOString() ?? null,
    createdAt: document.createdAt.toISOString(),
    category: { id: document.category.id, name: document.category.name },
    attachments: document.attachments.length > 0
      ? document.attachments.map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
          fileUrl: attachment.fileUrl
        }))
      : [{ id: `${document.id}:legacy`, fileName: document.fileName, fileUrl: document.fileUrl }]
  }));
};

const notifyEmployeeDocumentAcknowledgementRequested = async (input: {
  tenantId: string;
  employeeId: string;
  documentId: string;
  title: string;
  version: number;
  actorMembershipId: string;
}) => {
  try {
    await notifyEvent({
      tenantId: input.tenantId,
      eventType: 'employee_document.acknowledgement_requested',
      actorMembershipId: input.actorMembershipId,
      recipientEmployeeIds: [input.employeeId],
      entityType: 'employee_document',
      entityId: input.documentId,
      title: 'Document acknowledgement requested',
      message: `Please review and acknowledge ${input.title} (Version ${input.version}).`,
      actionUrl: '/ess/profile?tab=documents',
      metadata: { documentId: input.documentId, version: input.version }
    });
  } catch (error) {
    logger.warn({
      service: 'employees',
      message: 'Employee document acknowledgement notification failed',
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      documentId: input.documentId,
      version: input.version,
      error: error instanceof Error ? error.message : 'Unknown notification error'
    });
  }
};

export const acknowledgeEmployeeDocument = async (
  documentId: string,
  documentVersion: number,
  session: TenantScopedSession
) => {
  ensureEmployeeSession(session);
  const employee = await getEssEmployee(session);
  const statementSnapshot = 'I confirm that I have reviewed this document and acknowledge the current version.';
  try {
    return await prisma.$transaction(async (tx) => {
      const documents = await tx.$queryRaw<Array<{
        id: string;
        version: number;
        visibleToEmployee: boolean;
        acknowledgementRequired: boolean;
      }>>(Prisma.sql`
        SELECT "id", "version",
          "visible_to_employee" AS "visibleToEmployee",
          "acknowledgement_required" AS "acknowledgementRequired"
        FROM "employee_documents"
        WHERE "id" = ${documentId}
          AND "tenant_id" = ${session.tenantId}
          AND "employee_id" = ${employee.id}
        FOR UPDATE
      `);
      const document = documents[0];
      if (!document) throw new NotFoundError('Employee document', documentId);

      const archivedEvent = await tx.employeeDocumentEvent.findFirst({
        where: { tenantId: session.tenantId, employeeId: employee.id, documentId, eventType: 'archived' },
        select: { id: true }
      });
      if (archivedEvent || !document.visibleToEmployee) {
        throw new ConflictError('This document is not available for acknowledgement');
      }
      if (document.version !== documentVersion) {
        throw new ConflictError('This document has changed. Refresh and review the current version.');
      }
      if (!document.acknowledgementRequired) {
        throw new ConflictError('Acknowledgement is not required for this document');
      }

      const existing = await tx.employeeDocumentAcknowledgement.findUnique({
        where: { documentId_documentVersion: { documentId, documentVersion } }
      });
      if (existing) return existing;

      const acknowledgement = await tx.employeeDocumentAcknowledgement.create({
        data: {
          tenantId: session.tenantId,
          employeeId: employee.id,
          documentId,
          documentVersion,
          acknowledgedByMembershipId: session.membershipId,
          statementSnapshot
        }
      });
      await tx.employeeDocumentEvent.create({
        data: {
          tenantId: session.tenantId,
          employeeId: employee.id,
          documentId,
          eventType: 'version_acknowledged',
          actorMembershipId: session.membershipId,
          eventAt: acknowledgement.acknowledgedAt,
          payloadJson: { version: documentVersion, acknowledgementId: acknowledgement.id } as Prisma.InputJsonValue
        }
      });
      return acknowledgement;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const acknowledgement = await prisma.employeeDocumentAcknowledgement.findUnique({
        where: { documentId_documentVersion: { documentId, documentVersion } }
      });
      if (acknowledgement) return acknowledgement;
    }
    throw error;
  }
};

export const listEssEmployeePayslips = async (session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const [legacyPayslips, payrollPayslips] = await Promise.all([
    prisma.employeePayslip.findMany({
      where: {
        tenantId: session.tenantId,
        employeeId: employee.id,
        visibleToEmployee: true
      },
      orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }]
    }),
    prisma.payslip.findMany({
      where: {
        tenantId: session.tenantId,
        employeeId: employee.id,
        publishedAt: {
          not: null
        }
      },
      include: {
        payrollPeriod: {
          select: {
            periodMonth: true,
            periodYear: true
          }
        }
      },
      orderBy: [
        {
          payrollPeriod: {
            periodYear: 'desc'
          }
        },
        {
          payrollPeriod: {
            periodMonth: 'desc'
          }
        }
      ]
    })
  ]);

  return [
    ...payrollPayslips.map((payslip) => ({
      id: payslip.id,
      tenantId: session.tenantId,
      employeeId: employee.id,
      payMonth: payslip.payrollPeriod.periodMonth,
      payYear: payslip.payrollPeriod.periodYear,
      title: payslip.title,
      fileName: payslip.fileName,
      fileUrl: payslip.fileUrl ?? '',
      visibleToEmployee: true,
      createdAt: payslip.createdAt,
      updatedAt: payslip.updatedAt
    })),
    ...legacyPayslips
  ];
};

export const getEssEmployeePayslipDetail = async (payslipId: string, session: TenantScopedSession) => {
  const employee = await getEssEmployee(session);

  const [payrollPayslip, legacyPayslip, tenant] = await Promise.all([
    prisma.payslip.findFirst({
      where: {
        id: payslipId,
        tenantId: session.tenantId,
        employeeId: employee.id,
        publishedAt: {
          not: null
        }
      },
      include: {
        payrollPeriod: {
          select: {
            periodLabel: true,
            periodMonth: true,
            periodYear: true,
            startDate: true,
            endDate: true
          }
        },
        payrollRunEmployee: {
          select: {
            id: true,
            attendanceSummaryJson: true,
            calculationSummaryJson: true,
            earningsTotal: true,
            deductionsTotal: true,
            netPay: true,
            createdAt: true,
            payrollRun: {
              select: {
                id: true,
                status: true,
                runType: true,
                createdAt: true
              }
            }
          }
        },
        employee: {
          select: payslipProfileEmployeeSelect
        }
      }
    }),
    prisma.employeePayslip.findFirst({
      where: {
        id: payslipId,
        tenantId: session.tenantId,
        employeeId: employee.id,
        visibleToEmployee: true
      }
    }),
    prisma.tenant.findUnique({
      where: {
        id: session.tenantId
      },
      select: {
        name: true,
        settings: {
          select: {
            legalCompanyName: true,
            brandingName: true,
            logoUrl: true,
            officeAddressStreetName: true,
            officeAddressLandmark: true,
            officeAddressCity: true,
            officeAddressState: true,
            officeAddressPostalCode: true,
            officeAddressCountry: true,
            registeredAddress: true
          }
        }
      }
    })
  ]);

  if (payrollPayslip) {
    const calculationSummary = payrollPayslip.payrollRunEmployee.calculationSummaryJson as
      | {
          reason?: string;
          company?: {
            name: string;
            logoUrl: string | null;
            officeAddressLines: string[];
          };
          assignment?: {
            id: string;
            salaryStructureId: string;
            salaryStructureName: string;
            monthlyGross: number;
            monthlyCtc: number | null;
          };
          lines?: Array<{
            componentId: string | null;
            componentName: string;
            componentCode: string;
            componentType: 'earning' | 'deduction';
            calculationMode: 'fixed' | 'formula' | 'input_based';
            prorationMethod?: 'calendar_days' | 'working_days' | 'fixed_30_days';
            monthlyAmount?: number;
            lopDays?: number;
            divisor?: number;
            lopDeduction?: number;
            plannedAmount: number;
            creditedAmount: number;
            amount: number;
          }>;
        }
      | null
      | undefined;
    const parsedAttendanceSummary = parseAttendanceSummaryDetails(
      payrollPayslip.payrollRunEmployee.attendanceSummaryJson
    );
    const rawAttendanceSummary = payrollPayslip.payrollRunEmployee.attendanceSummaryJson as {
      employeeId?: string;
      employeeName?: string;
      employeeCode?: string | null;
      monthDays?: number;
      calendarDays?: number;
      scheduledWorkingDays?: number;
      workingDays?: number;
      offDays?: number;
      weeklyOffDays?: number;
      payableDays?: number;
      lopDays?: number;
      workingDayPayableDays?: number;
      workingDayLopDays?: number;
      calendarDayPayableDays?: number;
      calendarDayLopDays?: number;
      joiningAdjustmentDays?: number;
      exitAdjustmentDays?: number;
      paidLeaveDays?: number;
      presentDays?: number;
      absentDays?: number;
      holidayDays?: number;
      notes?: string;
    } | null;

    return {
      id: payrollPayslip.id,
      source: 'payroll' as const,
      title: payrollPayslip.title,
      fileName: payrollPayslip.fileName,
      payMonth: payrollPayslip.payrollPeriod.periodMonth,
      payYear: payrollPayslip.payrollPeriod.periodYear,
      periodLabel: payrollPayslip.payrollPeriod.periodLabel,
      startDate: payrollPayslip.payrollPeriod.startDate.toISOString(),
      endDate: payrollPayslip.payrollPeriod.endDate.toISOString(),
      fileUrl: payrollPayslip.fileUrl,
      publishedAt: payrollPayslip.publishedAt?.toISOString() ?? null,
      createdAt: payrollPayslip.createdAt.toISOString(),
      updatedAt: payrollPayslip.updatedAt.toISOString(),
      grossEarnings: toNumber(payrollPayslip.grossEarnings),
      totalDeductions: toNumber(payrollPayslip.totalDeductions),
      netPay: toNumber(payrollPayslip.netPay),
      attendanceSummary: parsedAttendanceSummary
        ? {
            ...parsedAttendanceSummary,
            monthDays: parsedAttendanceSummary.monthDays ?? 0
          }
        : rawAttendanceSummary,
      payrollRun: {
        id: payrollPayslip.payrollRunEmployee.payrollRun.id,
        status: payrollPayslip.payrollRunEmployee.payrollRun.status,
        runType: payrollPayslip.payrollRunEmployee.payrollRun.runType,
        createdAt: payrollPayslip.payrollRunEmployee.payrollRun.createdAt.toISOString()
      },
      company: calculationSummary?.company ?? {
        name:
          tenant?.settings?.legalCompanyName ??
          tenant?.settings?.brandingName ??
          tenant?.name ??
          'Company',
        logoUrl: tenant?.settings?.logoUrl ?? null,
        officeAddressLines: formatTenantPayslipOfficeAddressLines(tenant?.settings)
      },
      employee: {
        name: payrollPayslip.employee.displayName,
        code: payrollPayslip.employee.employeeCode,
        gender: payrollPayslip.employee.personalDetails?.gender ?? null,
        joinDate: payrollPayslip.employee.joinDate?.toISOString() ?? null,
        designation:
          payrollPayslip.employee.jobTitleRecord?.title ?? payrollPayslip.employee.designation,
        department: payrollPayslip.employee.department?.name ?? null,
        location: payrollPayslip.employee.officeRecord?.name ?? payrollPayslip.employee.office,
        panNumber: payrollPayslip.employee.statutoryDetails?.panNumber ?? null,
        uanNumber: payrollPayslip.employee.statutoryDetails?.uanNumber ?? null,
        pfAccountNumber: payrollPayslip.employee.statutoryDetails?.epsAccountNumber ?? null,
        bankName: payrollPayslip.employee.bankDetails?.bankName ?? null,
        bankAccountNumber: payrollPayslip.employee.bankDetails?.bankAccountNumber ?? null
      },
      assignment: calculationSummary?.assignment ?? null,
      lines: calculationSummary?.lines ?? []
    };
  }

  if (legacyPayslip) {
    return {
      id: legacyPayslip.id,
      source: 'legacy' as const,
      title: legacyPayslip.title,
      fileName: legacyPayslip.fileName,
      payMonth: legacyPayslip.payMonth,
      payYear: legacyPayslip.payYear,
      periodLabel: `${String(legacyPayslip.payMonth).padStart(2, '0')}/${String(legacyPayslip.payYear)}`,
      startDate: null,
      endDate: null,
      fileUrl: legacyPayslip.fileUrl,
      publishedAt: legacyPayslip.createdAt.toISOString(),
      createdAt: legacyPayslip.createdAt.toISOString(),
      updatedAt: legacyPayslip.updatedAt.toISOString(),
      grossEarnings: null,
      totalDeductions: null,
      netPay: null,
      attendanceSummary: null,
      payrollRun: null,
      company: {
        name:
          tenant?.settings?.legalCompanyName ??
          tenant?.settings?.brandingName ??
          tenant?.name ??
          'Company',
        logoUrl: tenant?.settings?.logoUrl ?? null,
        officeAddressLines: formatTenantPayslipOfficeAddressLines(tenant?.settings)
      },
      employee: null,
      assignment: null,
      lines: []
    };
  }

  throw new NotFoundError('Payslip');
};
