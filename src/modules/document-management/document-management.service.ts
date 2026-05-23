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
  visibleToEmployee: z.boolean().optional()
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
  archivedAt: document.archivedAt?.toISOString() ?? null
});

export const listTenantDocuments = async (
  tenantId: string,
  session: TenantScopedSession
) => {
  assertTenantScope(tenantId, session);
  assertTenantAdmin(session);

  const documents = await prisma.tenantDocument.findMany({
    where: {
      tenantId,
      archivedAt: null
    },
    orderBy: [{ createdAt: 'desc' }]
  });

  return documents.map(formatTenantDocument);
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
      visibleToEmployee: parsed.visibleToEmployee ?? existing.visibleToEmployee
    }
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

  return documents.map(formatTenantDocument);
};
