import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getTenantAttendanceEmployeeDetail
} from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const detail = await getTenantAttendanceEmployeeDetail(session, employeeId, {
      fromDate: searchParams.get('fromDate') ?? undefined,
      toDate: searchParams.get('toDate') ?? undefined
    });

    return NextResponse.json(detail);
  } catch (error) {
    return toErrorResponse(error);
  }
}
