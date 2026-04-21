import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { markAttendanceLogout } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (tenant.tenantId !== session.tenantId) {
      throw new ValidationError('Tenant session does not match the current tenant context');
    }

    const attendance = await markAttendanceLogout(session);

    return NextResponse.json({
      attendance
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
