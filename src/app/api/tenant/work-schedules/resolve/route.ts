import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { resolveAttendanceTimezone, resolveWorkScheduleForEmployee } from '@/modules/work-schedules';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const employeeId = request.nextUrl.searchParams.get('employeeId');
    const date = request.nextUrl.searchParams.get('date') ?? new Date().toISOString();

    if (!employeeId) {
      throw new ValidationError('employeeId is required');
    }

    const resolution = await resolveWorkScheduleForEmployee(employeeId, date, session);
    const timezone = await resolveAttendanceTimezone(employeeId, date, session);

    return NextResponse.json({
      resolution,
      timezone
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
