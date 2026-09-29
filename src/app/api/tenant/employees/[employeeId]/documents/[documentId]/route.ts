import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  updateEmployeeDocument,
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
    documentId: string;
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

const readJsonArray = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
};

const collectFiles = (formData: FormData) =>
  [...formData.getAll('files'), ...formData.getAll('file')].filter(
    (value): value is File => value instanceof File && value.size > 0
  );

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId, documentId } = await params;
    const formData = await request.formData();
    const categoryIdValue = formData.get('categoryId');
    const titleValue = formData.get('title');
    const notesValue = formData.get('notes');
    const visibleToEmployee = readBoolean(formData.get('visibleToEmployee'), true);
    const acknowledgementRequiredValue = formData.get('acknowledgementRequired');
    const acknowledgementRequired = acknowledgementRequiredValue === null
      ? undefined
      : readBoolean(acknowledgementRequiredValue, false);
    const removeAttachmentIds = readJsonArray(formData.get('removeAttachmentIds'));
    const files = collectFiles(formData);
    const categoryId = typeof categoryIdValue === 'string' ? categoryIdValue : '';
    const title = typeof titleValue === 'string' && titleValue.trim().length > 0 ? titleValue : undefined;
    const notes = typeof notesValue === 'string' ? notesValue : undefined;
    const attachmentsToAdd =
      files.length > 0
        ? await uploadDocumentFiles({
            tenantId: tenant.tenantId,
            scope: `employees/${employeeId}/documents`,
            files,
            fallbackName: 'employee-document'
          })
        : [];

    const document = await updateEmployeeDocument(
      {
        tenantId: tenant.tenantId,
        employeeId,
        documentId,
        categoryId: categoryId || undefined,
        title,
        notes,
        visibleToEmployee,
        acknowledgementRequired,
        attachmentsToAdd,
        attachmentIdsToRemove: removeAttachmentIds
      },
      session
    );

    return NextResponse.json({ document });
  } catch (error) {
    return toErrorResponse(error);
  }
}
