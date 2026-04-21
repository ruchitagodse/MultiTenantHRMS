import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEssAttendanceCalendarMonthData } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (tenant.tenantId !== session.tenantId) {
      throw new ValidationError('Tenant session does not match the current tenant context');
    }

    const month = request.nextUrl.searchParams.get('month');

    if (!month) {
      throw new ValidationError('Month is required');
    }

    const calendarMonth = await getEssAttendanceCalendarMonthData(session, month);

    return NextResponse.json({
      calendarMonth
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
