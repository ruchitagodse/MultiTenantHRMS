import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, NotFoundError, ValidationError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const createTenantDocumentSchema = z.object({
  tenantId: z.string().min(1),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).optional().nullable(),
  fileName: z.string().trim().min(1).max(180),
  fileUrl: z.string().url(),
  storagePath: z.string().trim().min(1).max(320),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(25_000_000),
  visibleToEmployee: z.boolean().default(true)
});

const updateTenantDocumentSchema = z.object({
  tenantId: z.string().min(1),
  documentId: z.string().min(1),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(400).optional().nullable(),
  visibleToEmployee: z.boolean().optional(),
  fileName: z.string().trim().min(1).max(180).optional(),
  fileUrl: z.string().url().optional(),
  storagePath: z.string().trim().min(1).max(320).optional(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(25_000_000).optional()
});

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const assertTenantScope = (tenantId: string, session: TenantScopedSession) => {
  if (session.tenantId !== tenantId) {
    throw new ValidationError('Tenant session does not match request tenant');
  }
};

const assertTenantAdmin = (session: TenantScopedSession) => {
  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const formatTenantDocument = (document: {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  versionNumber?: number;
}) => ({
  id: document.id,
  title: document.title,
  description: document.description,
  fileName: document.fileName,
  fileUrl: document.fileUrl,
  storagePath: document.storagePath,
  mimeType: document.mimeType,
  fileSizeBytes: document.fileSizeBytes,
  visibleToEmployee: document.visibleToEmployee,
  createdAt: document.createdAt.toISOString(),
  updatedAt: document.updatedAt.toISOString(),
  archivedAt: document.archivedAt?.toISOString() ?? null,
  versionNumber: document.versionNumber
});

const loadLatestVersionNumbers = async (
  documentIds: string[],
  tenantId: string
) => {
  if (documentIds.length === 0) {
    return new Map<string, number>();
  }

  const latestVersions = await prisma.tenantDocumentVersion.groupBy({
    by: ['tenantDocumentId'],
    where: {
      tenantId,
      tenantDocumentId: {
        in: documentIds
      }
    },
    _max: {
      versionNumber: true
    }
  });

  return new Map(
    latestVersions.flatMap((entry) =>
      entry._max.versionNumber
        ? [[entry.tenantDocumentId, entry._max.versionNumber]]
        : []
    )
  );
};

type TenantDocumentVersionInput = {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  createdByMembershipId: string;
};

const formatTenantDocumentVersion = (version: {
  id: string;
  versionNumber: number;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  createdAt: Date;
  createdByMembership: {
    id: string;
    user: {
      email: string;
      displayName: string | null;
    };
  };
}) => ({
  id: version.id,
  versionNumber: version.versionNumber,
  title: version.title,
  description: version.description,
  fileName: version.fileName,
  fileUrl: version.fileUrl,
  storagePath: version.storagePath,
  mimeType: version.mimeType,
  fileSizeBytes: version.fileSizeBytes,
  visibleToEmployee: version.visibleToEmployee,
  createdAt: version.createdAt.toISOString(),
  createdByMembership: {
    id: version.createdByMembership.id,
    user: {
      email: version.createdByMembership.user.email,
      displayName: version.createdByMembership.user.displayName
    }
  }
});

const seedTenantDocumentVersion = async (
  document: TenantDocumentVersionInput
) => {
  const existingVersion = await prisma.tenantDocumentVersion.findFirst({
    where: {
      tenantDocumentId: document.id
    },
    orderBy: {
      versionNumber: 'desc'
    },
    select: {
      versionNumber: true
    }
  });

  if (existingVersion) {
    return;
  }

  await prisma.tenantDocumentVersion.create({
    data: {
      tenantId: document.tenantId,
      tenantDocumentId: document.id,
      versionNumber: 1,
      title: document.title,
      description: normalizeValue(document.description),
      fileName: document.fileName,
      fileUrl: document.fileUrl,
      storagePath: document.storagePath,
      mimeType: normalizeValue(document.mimeType),
      fileSizeBytes: document.fileSizeBytes,
      visibleToEmployee: document.visibleToEmployee,
      createdByMembershipId: document.createdByMembershipId
    }
  });
};

const createTenantDocumentVersion = async (
  document: TenantDocumentVersionInput
) => {
  const existingVersion = await prisma.tenantDocumentVersion.findFirst({
    where: {
      tenantDocumentId: document.id
    },
    orderBy: {
      versionNumber: 'desc'
    },
    select: {
      versionNumber: true
    }
  });

  const version = await prisma.tenantDocumentVersion.create({
    data: {
      tenantId: document.tenantId,
      tenantDocumentId: document.id,
      versionNumber: (existingVersion?.versionNumber ?? 0) + 1,
      title: document.title,
      description: normalizeValue(document.description),
      fileName: document.fileName,
      fileUrl: document.fileUrl,
      storagePath: document.storagePath,
      mimeType: normalizeValue(document.mimeType),
      fileSizeBytes: document.fileSizeBytes,
      visibleToEmployee: document.visibleToEmployee,
      createdByMembershipId: document.createdByMembershipId
    },
    include: {
      createdByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  return formatTenantDocumentVersion(version);
};

export const listTenantDocumentVersions = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession,
  options: { page?: number; pageSize?: number } = {}
) => {
  assertTenantScope(tenantId, session);
  assertTenantAdmin(session);

  const document = await prisma.tenantDocument.findFirst({
    where: {
      id: documentId,
      tenantId
    }
  });

  if (!document) {
    throw new NotFoundError('Tenant document', documentId);
  }

  await seedTenantDocumentVersion(
    {
      id: document.id,
      tenantId: document.tenantId,
      title: document.title,
      description: document.description,
      fileName: document.fileName,
      fileUrl: document.fileUrl,
      storagePath: document.storagePath,
      mimeType: document.mimeType,
      fileSizeBytes: document.fileSizeBytes,
      visibleToEmployee: document.visibleToEmployee,
      createdByMembershipId: document.createdByMembershipId
    }
  );

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const versionWhere = { tenantDocumentId: document.id };
  const [totalCount, latestVersion] = await Promise.all([
    prisma.tenantDocumentVersion.count({ where: versionWhere }),
    prisma.tenantDocumentVersion.findFirst({
      where: versionWhere,
      orderBy: [{ versionNumber: 'desc' }],
      select: { versionNumber: true }
    })
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const versions = await prisma.tenantDocumentVersion.findMany({
    where: versionWhere,
    orderBy: [{ versionNumber: 'desc' }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
    include: {
      createdByMembership: {
        include: {
          user: true
        }
      }
    }
  });

  return {
    document: formatTenantDocument(document),
    versions: versions.map(formatTenantDocumentVersion),
    latestVersionNumber: latestVersion?.versionNumber ?? 1,
    pagination: {
      page: currentPage,
      pageSize,
      totalCount,
      totalPages
    }
  };
};

export const listTenantDocuments = async (
  tenantId: string,
  session: TenantScopedSession,
  options: {
    search?: string;
    visibleToEmployee?: boolean;
    page?: number;
    pageSize?: number;
    excludeExitDocuments?: boolean;
  } = {}
) => {
  assertTenantScope(tenantId, session);
  assertTenantAdmin(session);

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 10));
  const search = options.search?.trim();
  const conditions = [
    { tenantId },
    { archivedAt: null },
    ...(options.visibleToEmployee === undefined
      ? []
      : [{ visibleToEmployee: options.visibleToEmployee }]),
    ...(search
      ? [
          {
            OR: [
              { title: { contains: search, mode: 'insensitive' as const } },
              { fileName: { contains: search, mode: 'insensitive' as const } },
              { description: { contains: search, mode: 'insensitive' as const } }
            ]
        }
      ]
      : []),
    ...(options.excludeExitDocuments
      ? [
          { exitDocuments: { none: {} } },
          { clearanceAssets: { none: {} } },
          { clearanceDepartments: { none: {} } },
          { clearanceAccesses: { none: {} } },
          { clearanceEvidence: { none: {} } },
          {
            NOT: [
              { description: { contains: 'exit case', mode: 'insensitive' as const } },
              {
                description: {
                  contains: 'auto-generated exit document',
                  mode: 'insensitive' as const
                }
              },
              {
                description: {
                  contains: 'clearance evidence for exit case',
                  mode: 'insensitive' as const
                }
              }
            ]
          }
        ]
      : []),
  ];
  const where = { AND: conditions };

  const [totalCount, totalActiveCount, visibleActiveCount] = await Promise.all([
    prisma.tenantDocument.count({ where }),
    prisma.tenantDocument.count({ where: { tenantId, archivedAt: null } }),
    prisma.tenantDocument.count({ where: { tenantId, archivedAt: null, visibleToEmployee: true } })
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const documents = await prisma.tenantDocument.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize
  });

  await Promise.all(
    documents.map((document) =>
      seedTenantDocumentVersion(
        {
          id: document.id,
          tenantId: document.tenantId,
          title: document.title,
          description: document.description,
          fileName: document.fileName,
          fileUrl: document.fileUrl,
          storagePath: document.storagePath,
          mimeType: document.mimeType,
          fileSizeBytes: document.fileSizeBytes,
          visibleToEmployee: document.visibleToEmployee,
          createdByMembershipId: document.createdByMembershipId
        }
      )
    )
  );

  const latestVersionNumbers = await loadLatestVersionNumbers(
    documents.map((document) => document.id),
    tenantId
  );

  return {
    documents: documents.map((document) =>
      formatTenantDocument({
        ...document,
        versionNumber: latestVersionNumbers.get(document.id) ?? 1
      })
    ),
    totalCount,
    summary: {
      totalActiveCount,
      visibleActiveCount,
      hiddenActiveCount: totalActiveCount - visibleActiveCount
    },
    page: currentPage,
    pageSize,
    totalPages
  };
};

export const createTenantDocumentRecord = async (
  input: z.input<typeof createTenantDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = createTenantDocumentSchema.parse(input);
  assertTenantScope(parsed.tenantId, session);
  assertTenantAdmin(session);

  const document = await prisma.tenantDocument.create({
    data: {
      tenantId: parsed.tenantId,
      title: parsed.title.trim(),
      description: normalizeValue(parsed.description),
      fileName: parsed.fileName.trim(),
      fileUrl: parsed.fileUrl,
      storagePath: parsed.storagePath,
      mimeType: normalizeValue(parsed.mimeType),
      fileSizeBytes: parsed.fileSizeBytes,
      visibleToEmployee: parsed.visibleToEmployee,
      createdByMembershipId: session.membershipId
    }
  });

  await createTenantDocumentVersion({
    id: document.id,
    tenantId: document.tenantId,
    title: document.title,
    description: document.description,
    fileName: document.fileName,
    fileUrl: document.fileUrl,
    storagePath: document.storagePath,
    mimeType: document.mimeType,
    fileSizeBytes: document.fileSizeBytes,
    visibleToEmployee: document.visibleToEmployee,
    createdByMembershipId: document.createdByMembershipId
  });

  logger.info({
    service: 'document-management',
    auditEvent: true,
    message: 'Tenant document uploaded',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    documentId: document.id
  });

  return formatTenantDocument(document);
};

export const getTenantDocumentById = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  assertTenantScope(tenantId, session);
  assertTenantAdmin(session);

  const document = await prisma.tenantDocument.findFirst({
    where: {
      id: documentId,
      tenantId,
      archivedAt: null
    }
  });

  if (!document) {
    throw new NotFoundError('Tenant document', documentId);
  }

  await seedTenantDocumentVersion(
    {
      id: document.id,
      tenantId: document.tenantId,
      title: document.title,
      description: document.description,
      fileName: document.fileName,
      fileUrl: document.fileUrl,
      storagePath: document.storagePath,
      mimeType: document.mimeType,
      fileSizeBytes: document.fileSizeBytes,
      visibleToEmployee: document.visibleToEmployee,
      createdByMembershipId: document.createdByMembershipId
    }
  );

  return formatTenantDocument(document);
};

export const updateTenantDocumentRecord = async (
  input: z.input<typeof updateTenantDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateTenantDocumentSchema.parse(input);
  assertTenantScope(parsed.tenantId, session);
  assertTenantAdmin(session);

  const existing = await prisma.tenantDocument.findFirst({
    where: {
      id: parsed.documentId,
      tenantId: parsed.tenantId,
      archivedAt: null
    }
  });

  if (!existing) {
    throw new NotFoundError('Tenant document', parsed.documentId);
  }

  await seedTenantDocumentVersion(
    {
      id: existing.id,
      tenantId: existing.tenantId,
      title: existing.title,
      description: existing.description,
      fileName: existing.fileName,
      fileUrl: existing.fileUrl,
      storagePath: existing.storagePath,
      mimeType: existing.mimeType,
      fileSizeBytes: existing.fileSizeBytes,
      visibleToEmployee: existing.visibleToEmployee,
      createdByMembershipId: existing.createdByMembershipId
    }
  );

  const nextTitle = parsed.title?.trim() ?? existing.title;
  const nextDescription =
    parsed.description === undefined
      ? existing.description
      : normalizeValue(parsed.description);

  const document = await prisma.tenantDocument.update({
    where: {
      id: existing.id
    },
    data: {
      title: nextTitle,
      description: nextDescription,
      fileName: parsed.fileName ?? existing.fileName,
      fileUrl: parsed.fileUrl ?? existing.fileUrl,
      storagePath: parsed.storagePath ?? existing.storagePath,
      mimeType: parsed.mimeType === undefined ? existing.mimeType : normalizeValue(parsed.mimeType),
      fileSizeBytes: parsed.fileSizeBytes ?? existing.fileSizeBytes,
      visibleToEmployee: parsed.visibleToEmployee ?? existing.visibleToEmployee
    }
  });

  await createTenantDocumentVersion({
    id: document.id,
    tenantId: document.tenantId,
    title: document.title,
    description: document.description,
    fileName: document.fileName,
    fileUrl: document.fileUrl,
    storagePath: document.storagePath,
    mimeType: document.mimeType,
    fileSizeBytes: document.fileSizeBytes,
    visibleToEmployee: document.visibleToEmployee,
    createdByMembershipId: session.membershipId
  });

  logger.info({
    service: 'document-management',
    auditEvent: true,
    message: 'Tenant document updated',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    documentId: document.id
  });

  return formatTenantDocument(document);
};

export const editTenantDocumentRecord = async (
  input: z.input<typeof updateTenantDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateTenantDocumentSchema.parse(input);
  assertTenantScope(parsed.tenantId, session);
  assertTenantAdmin(session);

  const existing = await prisma.tenantDocument.findFirst({
    where: {
      id: parsed.documentId,
      tenantId: parsed.tenantId,
      archivedAt: null
    }
  });

  if (!existing) {
    throw new NotFoundError('Tenant document', parsed.documentId);
  }

  const document = await prisma.tenantDocument.update({
    where: { id: existing.id },
    data: {
      title: parsed.title?.trim() ?? existing.title,
      description:
        parsed.description === undefined
          ? existing.description
          : normalizeValue(parsed.description),
      fileName: parsed.fileName ?? existing.fileName,
      fileUrl: parsed.fileUrl ?? existing.fileUrl,
      storagePath: parsed.storagePath ?? existing.storagePath,
      mimeType: parsed.mimeType === undefined ? existing.mimeType : normalizeValue(parsed.mimeType),
      fileSizeBytes: parsed.fileSizeBytes ?? existing.fileSizeBytes,
      visibleToEmployee: parsed.visibleToEmployee ?? existing.visibleToEmployee
    }
  });

  const latestVersion = await prisma.tenantDocumentVersion.findFirst({
    where: { tenantDocumentId: document.id },
    orderBy: { versionNumber: 'desc' }
  });

  if (latestVersion) {
    await prisma.tenantDocumentVersion.update({
      where: { id: latestVersion.id },
      data: {
        title: document.title,
        description: document.description,
        fileName: document.fileName,
        fileUrl: document.fileUrl,
        storagePath: document.storagePath,
        mimeType: document.mimeType,
        fileSizeBytes: document.fileSizeBytes,
        visibleToEmployee: document.visibleToEmployee
      }
    });
  }

  logger.info({
    service: 'document-management',
    auditEvent: true,
    message: 'Tenant document edited',
    tenantId: parsed.tenantId,
    actorUserId: session.userId,
    documentId: document.id
  });

  return formatTenantDocument(document);
};

export const archiveTenantDocument = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  assertTenantScope(tenantId, session);
  assertTenantAdmin(session);

  const existing = await prisma.tenantDocument.findFirst({
    where: {
      id: documentId,
      tenantId,
      archivedAt: null
    }
  });

  if (!existing) {
    throw new NotFoundError('Tenant document', documentId);
  }

  const document = await prisma.tenantDocument.update({
    where: {
      id: existing.id
    },
    data: {
      archivedAt: new Date()
    }
  });

  logger.info({
    service: 'document-management',
    auditEvent: true,
    message: 'Tenant document archived',
    tenantId,
    actorUserId: session.userId,
    documentId: document.id
  });

  return formatTenantDocument(document);
};

export const listEssTenantDocuments = async (session: TenantScopedSession) => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }

  const documents = await prisma.tenantDocument.findMany({
    where: {
      tenantId: session.tenantId,
      visibleToEmployee: true,
      archivedAt: null
    },
    orderBy: [{ createdAt: 'desc' }]
  });

  await Promise.all(
    documents.map((document) =>
      seedTenantDocumentVersion(
        {
          id: document.id,
          tenantId: document.tenantId,
          title: document.title,
          description: document.description,
          fileName: document.fileName,
          fileUrl: document.fileUrl,
          storagePath: document.storagePath,
          mimeType: document.mimeType,
          fileSizeBytes: document.fileSizeBytes,
          visibleToEmployee: document.visibleToEmployee,
          createdByMembershipId: document.createdByMembershipId
        }
      )
    )
  );

  const latestVersionNumbers = await loadLatestVersionNumbers(
    documents.map((document) => document.id),
    session.tenantId
  );

  return documents.map((document) =>
    formatTenantDocument({
      ...document,
      versionNumber: latestVersionNumbers.get(document.id)
    })
  );
};
