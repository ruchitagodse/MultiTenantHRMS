import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createEmployeeDocument,
  listEmployeeDocumentCollections,
  resolveEmployeeDocumentCategory
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import {
  uploadDocumentFiles
} from '@/modules/document-management';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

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
    const acknowledgementRequired = readBoolean(formData.get('acknowledgementRequired'), false);
    const categoryId = typeof categoryIdValue === 'string' ? categoryIdValue : '';
    const title =
      typeof titleValue === 'string' && titleValue.trim().length > 0
        ? titleValue
        : files[0]?.name || 'employee-document';

    await resolveEmployeeDocumentCategory(tenant.tenantId, categoryId, session);
    const attachments = await uploadDocumentFiles({
      tenantId: tenant.tenantId,
      scope: `employees/${employeeId}/documents`,
      files,
      fallbackName: 'employee-document'
    });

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
        acknowledgementRequired,
        attachments
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
