import { z } from 'zod';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import {
  archiveTenantDocument,
  createTenantDocumentRecord,
  editTenantDocumentRecord,
  getTenantDocumentById,
  listEssTenantDocuments,
  listTenantDocumentVersions,
  listTenantDocuments,
  updateTenantDocumentRecord
} from '@/modules/document-management';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { prisma } from '@/shared/db/prisma';

const hrDocumentKindSchema = z.enum(['policy', 'handbook', 'hr_notice', 'exit']);

const createHrDocumentSchema = z.object({
  tenantId: z.string().min(1),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).optional().nullable(),
  fileName: z.string().trim().min(1).max(180),
  fileUrl: z.string().url(),
  storagePath: z.string().trim().min(1).max(320),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.coerce.number().int().min(1).max(25_000_000),
  visibleToEmployee: z.boolean().default(true),
  documentKind: hrDocumentKindSchema.default('policy')
});

const updateHrDocumentSchema = z.object({
  tenantId: z.string().min(1),
  documentId: z.string().min(1),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(400).optional().nullable(),
  visibleToEmployee: z.boolean().optional(),
  documentKind: hrDocumentKindSchema.optional(),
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

const ensureTenantAdmin = (tenantId: string, session: TenantScopedSession) => {
  if (session.tenantId !== tenantId) {
    throw new ValidationError('Tenant session does not match request tenant');
  }

  if (session.role !== 'tenant_admin') {
    throw new ForbiddenError('Tenant admin session required');
  }
};

const ensureEmployee = (session: TenantScopedSession) => {
  if (session.role !== 'employee') {
    throw new ForbiddenError('Employee session required');
  }
};

const decorateWithKind = <
  T extends {
    description: string | null;
  }
>(
  document: T,
  fallbackKind: z.infer<typeof hrDocumentKindSchema> = 'policy'
) => {
  const description = normalizeValue(document.description);
  const matchedKind = description?.match(/\[(policy|handbook|hr_notice|exit)\]\s*$/i)?.[1];

  return {
    ...document,
    documentKind:
      (matchedKind?.toLowerCase() as z.infer<typeof hrDocumentKindSchema> | undefined) ??
      fallbackKind
  };
};

const appendKindTag = (
  description: string | null | undefined,
  documentKind: z.infer<typeof hrDocumentKindSchema>
) => {
  const normalized = normalizeValue(description) ?? '';
  const withoutOldTag = normalized.replace(/\s*\[(policy|handbook|hr_notice|exit)\]\s*$/i, '');

  return normalizeValue(`${withoutOldTag}${withoutOldTag ? ' ' : ''}[${documentKind}]`);
};

export const listHrDocuments = async (
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const documents = await listTenantDocuments(tenantId, session);
  const exitDocumentLinks = await prisma.tenantDocument.findMany({
    where: {
      tenantId,
      OR: [
        { exitDocuments: { some: {} } },
        { clearanceAssets: { some: {} } },
        { clearanceDepartments: { some: {} } },
        { clearanceAccesses: { some: {} } },
        { clearanceEvidence: { some: {} } }
      ]
    },
    select: { id: true }
  });
  const exitDocumentIds = new Set(exitDocumentLinks.map((document) => document.id));
  return documents
    .filter((document) => {
      if (exitDocumentIds.has(document.id)) return false;
      const description = document.description ?? '';
      return !/(?:^|\s)(?:exit case|auto-generated exit document|clearance evidence for exit case)\b/i.test(description);
    })
    .map((document) => decorateWithKind(document));
};

export const listHrDocumentVersions = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const result = await listTenantDocumentVersions(documentId, tenantId, session);

  return {
    document: decorateWithKind(result.document),
    versions: result.versions.map((version: { description: string | null }) =>
      decorateWithKind(version)
    )
  };
};

export const createHrDocument = async (
  input: z.input<typeof createHrDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = createHrDocumentSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const document = await createTenantDocumentRecord(
    {
      tenantId: parsed.tenantId,
      title: parsed.title,
      description: appendKindTag(parsed.description ?? null, parsed.documentKind),
      fileName: parsed.fileName,
      fileUrl: parsed.fileUrl,
      storagePath: parsed.storagePath,
      mimeType: parsed.mimeType ?? null,
      fileSizeBytes: parsed.fileSizeBytes,
      visibleToEmployee: parsed.visibleToEmployee
    },
    session
  );

  return decorateWithKind(document, parsed.documentKind);
};

export const getHrDocumentById = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const document = await getTenantDocumentById(documentId, tenantId, session);
  return decorateWithKind(document);
};

export const updateHrDocument = async (
  input: z.input<typeof updateHrDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateHrDocumentSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const existing = await getTenantDocumentById(
    parsed.documentId,
    parsed.tenantId,
    session
  );
  const currentKind = decorateWithKind(existing).documentKind;
  const nextKind = parsed.documentKind ?? currentKind;

  const document = await updateTenantDocumentRecord(
    {
      tenantId: parsed.tenantId,
      documentId: parsed.documentId,
      title: parsed.title,
      description:
        parsed.description === undefined
          ? undefined
          : appendKindTag(parsed.description, nextKind),
      visibleToEmployee: parsed.visibleToEmployee,
      fileName: parsed.fileName,
      fileUrl: parsed.fileUrl,
      storagePath: parsed.storagePath,
      mimeType: parsed.mimeType,
      fileSizeBytes: parsed.fileSizeBytes
    },
    session
  );

  return decorateWithKind(document, nextKind);
};

export const editHrDocument = async (
  input: z.input<typeof updateHrDocumentSchema>,
  session: TenantScopedSession
) => {
  const parsed = updateHrDocumentSchema.parse(input);
  ensureTenantAdmin(parsed.tenantId, session);

  const existing = await getTenantDocumentById(parsed.documentId, parsed.tenantId, session);
  const currentKind = decorateWithKind(existing).documentKind;
  const nextKind = parsed.documentKind ?? currentKind;

  const document = await editTenantDocumentRecord(
    {
      tenantId: parsed.tenantId,
      documentId: parsed.documentId,
      title: parsed.title,
      description:
        parsed.description === undefined
          ? undefined
          : appendKindTag(parsed.description, nextKind),
      visibleToEmployee: parsed.visibleToEmployee
    },
    session
  );

  return decorateWithKind(document, nextKind);
};

export const archiveHrDocument = async (
  documentId: string,
  tenantId: string,
  session: TenantScopedSession
) => {
  ensureTenantAdmin(tenantId, session);
  const document = await archiveTenantDocument(documentId, tenantId, session);
  return decorateWithKind(document);
};

export const listEssHrDocuments = async (session: TenantScopedSession) => {
  ensureEmployee(session);
  const documents = await listEssTenantDocuments(session);
  return documents.map((document) => decorateWithKind(document));
};

export const hrDocumentUtils = {
  hrDocumentKindSchema,
  appendKindTag
};
