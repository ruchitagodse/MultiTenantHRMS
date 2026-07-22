import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEmployeeAssetHistory } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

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

    const { employeeId } = await params;
    const statusParam = request.nextUrl.searchParams.get('status');
    const status = ['active', 'returned', 'replaced', 'cancelled'].includes(statusParam ?? '')
      ? (statusParam as 'active' | 'returned' | 'replaced' | 'cancelled')
      : undefined;
    const allocations = await listEmployeeAssetHistory(employeeId, tenant.tenantId, session, {
      status,
      dateFrom: request.nextUrl.searchParams.get('dateFrom') ?? undefined,
      dateTo: request.nextUrl.searchParams.get('dateTo') ?? undefined
    });
    return NextResponse.json({ allocations });
  } catch (error) {
    return toErrorResponse(error);
  }
}
