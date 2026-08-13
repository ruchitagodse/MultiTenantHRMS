import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listHrDocumentVersions, updateHrDocument } from '@/modules/hr-documents';
import { uploadDocumentFile } from '@/modules/document-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    documentId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { documentId } = await params;
    const rawPage = Number(request.nextUrl.searchParams.get('page'));
    const rawPageSize = Number(request.nextUrl.searchParams.get('pageSize'));
    const page = Number.isInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 10_000) : 1;
    const pageSize = Number.isInteger(rawPageSize) && rawPageSize > 0 ? Math.min(rawPageSize, 100) : 10;
    const history = await listHrDocumentVersions(documentId, tenant.tenantId, session, { page, pageSize });

    return NextResponse.json(history);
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

    const document = await updateHrDocument(
      {
        tenantId: tenant.tenantId,
        documentId,
        title: readString('title'),
        description: readString('description'),
        visibleToEmployee: readBoolean('visibleToEmployee'),
        documentKind: readString('documentKind') as 'policy' | 'handbook' | 'hr_notice' | undefined,
        fileName: uploadedFile.fileName,
        fileUrl: uploadedFile.fileUrl,
        storagePath: uploadedFile.storagePath,
        mimeType: uploadedFile.mimeType,
        fileSizeBytes: uploadedFile.fileSizeBytes
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
