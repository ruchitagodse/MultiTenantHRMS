import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateMembershipDeviceAccess } from '@/modules/memberships-users';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import {
  getRequestContext,
  runWithRequestContext
} from '@/shared/request/request-context';

type RouteParams = {
  params: Promise<{
    membershipId: string;
  }>;
};

type UpdateDeviceAccessBody = {
  desktopOnlyAttendanceActions?: Array<
    'check_in' | 'check_out' | 'break_start' | 'break_end'
  >;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  return runWithRequestContext(
    getRequestContext(request, {
      requestMethod: request.method,
      requestPath: request.nextUrl.pathname
    }),
    async () => {
      try {
        const session = assertTenantSession(
          await getCurrentSessionFromRequest(request)
        );
        const tenant = await getTenantContextFromRequest(request);

        if (!tenant) {
          throw new ValidationError('Tenant context is required');
        }

        const { membershipId } = await params;
        const body = (await request.json()) as UpdateDeviceAccessBody;

        if (!Array.isArray(body.desktopOnlyAttendanceActions)) {
          throw new ValidationError('desktopOnlyAttendanceActions is required');
        }

        const membership = await updateMembershipDeviceAccess(
          {
            membershipId,
            tenantId: tenant.tenantId,
            desktopOnlyAttendanceActions: body.desktopOnlyAttendanceActions
          },
          session
        );

        return NextResponse.json({ membership });
      } catch (error) {
        return toErrorResponse(error);
      }
    }
  );
}
