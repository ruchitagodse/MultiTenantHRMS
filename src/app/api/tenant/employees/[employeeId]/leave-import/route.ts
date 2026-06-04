import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  importLeaveWorkbook,
  previewLeaveImportWorkbook
} from '@/modules/leave-import/leave-import.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

const getFileBufferFromFormData = async (request: NextRequest) => {
  const formData = await request.formData();
  const file = formData.get('file');
  const lossOfPayLeaveCode =
    typeof formData.get('lopLeaveCode') === 'string'
      ? (formData.get('lopLeaveCode') as string)
      : null;

  if (!(file instanceof File)) {
    throw new ValidationError('Leave import workbook file is required');
  }

  return {
    fileBuffer: Buffer.from(await file.arrayBuffer()),
    mode: (formData.get('mode') as 'preview' | 'commit' | null) ?? 'preview',
    lossOfPayLeaveCode
  };
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required for leave import');
    }

    await params;
    const { fileBuffer, mode, lossOfPayLeaveCode } = await getFileBufferFromFormData(request);

    if (!lossOfPayLeaveCode) {
      throw new ValidationError('Select a Loss of Pay leave code before previewing or importing the workbook');
    }

    if (mode === 'commit') {
      const result = await importLeaveWorkbook({
        tenantId: tenant.tenantId,
        fileBuffer,
        session,
        lossOfPayLeaveCode
      });

      return NextResponse.json({
        preview: {
          summary: result.summary,
          rows: result.rows,
          lossOfPayLeaveTypeCode: result.lossOfPayLeaveTypeCode,
          lossOfPayLeaveTypeName: result.lossOfPayLeaveTypeName
        },
        importedRows: result.importedRows
      });
    }

    const preview = await previewLeaveImportWorkbook({
      tenantId: tenant.tenantId,
      fileBuffer,
      lossOfPayLeaveCode
    });

    return NextResponse.json({ preview });
  } catch (error) {
    return toErrorResponse(error);
  }
}
