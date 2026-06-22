import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { buildAssetImportSampleWorkbook } from '@/modules/asset-import/asset-import-template.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const workbook = buildAssetImportSampleWorkbook();

    return new NextResponse(workbook, {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="asset-import-sample.xlsx"'
      }
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
