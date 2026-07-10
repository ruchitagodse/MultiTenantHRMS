import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateTenantAttendanceBreak } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { withTenantAttendanceRequestContext } from '../../route-helpers';

type RouteParams = {
  params: Promise<{
    breakId: string;
  }>;
};

type UpdateBreakBody = {
  breakStartAt?: string;
  breakEndAt?: string | null;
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

      const { breakId } = await params;
      const body = (await request.json()) as UpdateBreakBody;

      const updatedBreak = await updateTenantAttendanceBreak(session, {
        breakId,
        breakStartAt: body.breakStartAt ?? '',
        breakEndAt: body.breakEndAt ?? null
      });

      return NextResponse.json({
        break: updatedBreak
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
