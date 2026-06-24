import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  replaceEmployeeDocument,
  updateEmployeeDocument,
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
    documentId: string;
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

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId, documentId } = await params;
    const formData = await request.formData();
    const fileEntry = formData.get('file');
    const categoryIdValue = formData.get('categoryId');
    const titleValue = formData.get('title');
    const notesValue = formData.get('notes');
    const visibleToEmployee = readBoolean(formData.get('visibleToEmployee'), true);
    const categoryId = typeof categoryIdValue === 'string' ? categoryIdValue : '';
    const title = typeof titleValue === 'string' && titleValue.trim().length > 0 ? titleValue : undefined;
    const notes = typeof notesValue === 'string' ? notesValue : undefined;

    if (fileEntry instanceof File && fileEntry.size > 0) {
      if (fileEntry.size > MAX_UPLOAD_SIZE_BYTES) {
        throw new ValidationError('File size exceeds 25 MB limit');
      }

      if (!ALLOWED_UPLOAD_MIME_TYPES.has(fileEntry.type)) {
        throw new ValidationError('Only JPG, PNG, WEBP, and PDF documents are allowed');
      }

      const originalName = fileEntry.name || 'employee-document';
      const safeName = sanitizeFileName(originalName) || 'employee-document';
      const storagePath = `tenants/${tenant.tenantId}/employees/${employeeId}/documents/${String(Date.now())}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const bucket = getFirebaseAdminStorage().bucket();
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

      const result = await replaceEmployeeDocument(
        {
          tenantId: tenant.tenantId,
          employeeId,
          documentId,
          categoryId: categoryId || undefined,
          title,
          fileName: originalName,
          fileUrl,
          mimeType: fileEntry.type || null,
          notes,
          visibleToEmployee
        },
        session
      );

      return NextResponse.json(result);
    }

    const document = await updateEmployeeDocument(
      {
        tenantId: tenant.tenantId,
        employeeId,
        documentId,
        categoryId: categoryId || undefined,
        title,
        notes,
        visibleToEmployee
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
