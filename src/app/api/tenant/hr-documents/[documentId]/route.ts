import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveHrDocument,
  getHrDocumentById,
  updateHrDocument
} from '@/modules/hr-documents';
import { uploadDocumentFile } from '@/modules/document-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    documentId: string;
  }>;
};

type UpdateHrDocumentBody = {
  title?: string;
  description?: string | null;
  visibleToEmployee?: boolean;
  documentKind?: 'policy' | 'handbook' | 'hr_notice';
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { documentId } = await params;
    const document = await getHrDocumentById(documentId, tenant.tenantId, session);

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { documentId } = await params;
    const formData = await request.formData();
    const fileEntry = formData.get('file');

    if (!(fileEntry instanceof File)) {
      throw new ValidationError('A replacement file is required to add a new version');
    }

    const uploadedFile = await uploadDocumentFile({
      tenantId: tenant.tenantId,
      scope: 'documents',
      file: fileEntry,
      fallbackName: 'document'
    });
    const readString = (key: string) => {
      const value = formData.get(key);
      return typeof value === 'string' ? value : undefined;
    };
    const readBoolean = (key: string) => {
      const value = readString(key);
      return value === undefined ? undefined : value === 'true';
    };
    const body = {
      title: readString('title'),
      description: readString('description'),
      visibleToEmployee: readBoolean('visibleToEmployee'),
      documentKind: readString('documentKind') as UpdateHrDocumentBody['documentKind'],
      fileName: uploadedFile.fileName,
      fileUrl: uploadedFile.fileUrl,
      storagePath: uploadedFile.storagePath,
      mimeType: uploadedFile.mimeType,
      fileSizeBytes: uploadedFile.fileSizeBytes
    };
    const document = await updateHrDocument(
      {
        tenantId: tenant.tenantId,
        documentId,
        title: body.title,
        description: body.description,
        visibleToEmployee: body.visibleToEmployee,
        documentKind: body.documentKind,
        fileName: body.fileName,
        fileUrl: body.fileUrl,
        storagePath: body.storagePath,
        mimeType: body.mimeType,
        fileSizeBytes: body.fileSizeBytes
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { documentId } = await params;
    const document = await archiveHrDocument(documentId, tenant.tenantId, session);

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
