import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { buildVendorImportSampleCsv } from '@/modules/vendor-import';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required for vendor import');
    }

    const csv = buildVendorImportSampleCsv();
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv;charset=utf-8;',
        'Content-Disposition': 'attachment; filename="vendor-import-sample.csv"'
      }
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
