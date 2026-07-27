import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createHrDocument,
  hrDocumentUtils,
  listHrDocuments
} from '@/modules/hr-documents';
import { uploadDocumentFile } from '@/modules/document-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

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

    const originalName = fileEntry.name || 'document';
    const uploadedFile = await uploadDocumentFile({
      tenantId: tenant.tenantId,
      scope: 'documents',
      file: fileEntry,
      fallbackName: 'document'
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
        fileUrl: uploadedFile.fileUrl,
        storagePath: uploadedFile.storagePath,
        mimeType: fileEntry.type || null,
        fileSizeBytes: uploadedFile.fileSizeBytes,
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
