import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateTenantAttendanceSession } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { withTenantAttendanceRequestContext } from '../../route-helpers';

type RouteParams = {
  params: Promise<{
    sessionId: string;
  }>;
};

type UpdateSessionBody = {
  loginAt?: string;
  logoutAt?: string | null;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const session = assertTenantSession(
        await getCurrentSessionFromRequest(request)
      );
      const tenant = await getTenantContextFromRequest(request);

      if (!tenant) {
        throw new ValidationError('Tenant context is required');
      }

      const { sessionId } = await params;
      const body = (await request.json()) as UpdateSessionBody;

      const updatedSession = await updateTenantAttendanceSession(session, {
        sessionId,
        loginAt: body.loginAt ?? '',
        logoutAt: body.logoutAt ?? null
      });

      return NextResponse.json({
        session: updatedSession
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
