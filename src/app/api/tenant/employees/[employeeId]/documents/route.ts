import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  createEmployeeDocument,
  listEmployeeDocumentCollections,
  resolveEmployeeDocumentCategory
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const readBoolean = (value: FormDataEntryValue | null, fallback: boolean) => {
  if (typeof value !== 'string') {
    return fallback;
  }

  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  return fallback;
};

const collectFiles = (formData: FormData) => {
  const files = [
    ...formData.getAll('files'),
    ...formData.getAll('file')
  ].filter((value): value is File => value instanceof File && value.size > 0);

  return files;
};

const uploadFiles = async (tenantId: string, employeeId: string, files: File[]) => {
  const bucket = getFirebaseAdminStorage().bucket();

  return Promise.all(
    files.map(async (fileEntry) => {
      if (fileEntry.size > MAX_UPLOAD_SIZE_BYTES) {
        throw new ValidationError('File size exceeds 25 MB limit');
      }

      if (!ALLOWED_UPLOAD_MIME_TYPES.has(fileEntry.type)) {
        throw new ValidationError('Only JPG, PNG, WEBP, and PDF documents are allowed');
      }

      const originalName = fileEntry.name || 'employee-document';
      const safeName = sanitizeFileName(originalName) || 'employee-document';
      const storagePath = `tenants/${tenantId}/employees/${employeeId}/documents/${String(Date.now())}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const storageFile = bucket.file(storagePath);

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: fileEntry.type || 'application/octet-stream'
        }
      });

      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: '03-01-2500'
      });

      return {
        fileName: originalName,
        fileUrl,
        storagePath,
        mimeType: fileEntry.type || null,
        fileSizeBytes: fileEntry.size
      };
    })
  );
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const { activeDocuments, archivedDocuments } = await listEmployeeDocumentCollections(
      employeeId,
      tenant.tenantId,
      session
    );
    return NextResponse.json({
      documents: activeDocuments,
      archivedDocuments
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const formData = await request.formData();
    const files = collectFiles(formData);

    if (files.length === 0) {
      throw new ValidationError('At least one upload file is required');
    }

    const categoryIdValue = formData.get('categoryId');
    const titleValue = formData.get('title');
    const notesValue = formData.get('notes');
    const visibleToEmployee = readBoolean(formData.get('visibleToEmployee'), true);
    const categoryId = typeof categoryIdValue === 'string' ? categoryIdValue : '';
    const title =
      typeof titleValue === 'string' && titleValue.trim().length > 0
        ? titleValue
        : files[0]?.name || 'employee-document';

    await resolveEmployeeDocumentCategory(tenant.tenantId, categoryId, session);
    const attachments = await uploadFiles(tenant.tenantId, employeeId, files);

    const document = await createEmployeeDocument(
      {
        tenantId: tenant.tenantId,
        employeeId,
        categoryId,
        title,
        fileName: attachments[0]?.fileName ?? null,
        fileUrl: attachments[0]?.fileUrl ?? '',
        mimeType: attachments[0]?.mimeType ?? null,
        notes: typeof notesValue === 'string' ? notesValue : null,
        visibleToEmployee,
        attachments
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
