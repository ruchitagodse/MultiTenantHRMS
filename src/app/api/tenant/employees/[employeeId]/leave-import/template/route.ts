import { NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { buildLeaveImportSampleWorkbook } from '@/modules/leave-import/leave-import.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import type { NextRequest } from 'next/server';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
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
    const workbook = buildLeaveImportSampleWorkbook();
    return new NextResponse(workbook, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="leave-import-sample.xlsx"'
      }
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
