import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  createHrDocument,
  hrDocumentUtils,
  listHrDocuments
} from '@/modules/hr-documents';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const documents = await listHrDocuments(tenant.tenantId, session);
    return NextResponse.json({ documents });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const fileEntry = formData.get('file');

    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Upload file is required');
    }

    if (fileEntry.size <= 0) {
      throw new ValidationError('Uploaded file is empty');
    }

    if (fileEntry.size > MAX_UPLOAD_SIZE_BYTES) {
      throw new ValidationError('File size exceeds 25 MB limit');
    }

    const originalName = fileEntry.name || 'document';
    const safeName = sanitizeFileName(originalName) || 'document';
    const storagePath = `tenants/${tenant.tenantId}/documents/${String(Date.now())}-${safeName}`;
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

    const titleValue = formData.get('title');
    const descriptionValue = formData.get('description');
    const visibleToEmployee = readBoolean(formData.get('visibleToEmployee'), true);
    const title =
      typeof titleValue === 'string' && titleValue.trim().length > 0
        ? titleValue
        : originalName;

    const documentKindValue = formData.get('documentKind');
    const parsedDocumentKind = hrDocumentUtils.hrDocumentKindSchema.safeParse(
      typeof documentKindValue === 'string' && documentKindValue.trim().length > 0
        ? documentKindValue
        : 'policy'
    );

    const documentKind = parsedDocumentKind.success ? parsedDocumentKind.data : 'policy';

    const document = await createHrDocument(
      {
        tenantId: tenant.tenantId,
        title,
        description: typeof descriptionValue === 'string' ? descriptionValue : null,
        fileName: originalName,
        fileUrl,
        storagePath,
        mimeType: fileEntry.type || null,
        fileSizeBytes: fileEntry.size,
        visibleToEmployee,
        documentKind
      },
      session
    );

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
