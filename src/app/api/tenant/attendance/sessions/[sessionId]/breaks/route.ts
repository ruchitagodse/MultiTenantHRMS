import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createTenantAttendanceBreak } from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { withTenantAttendanceRequestContext } from '../../../route-helpers';

type RouteParams = {
  params: Promise<{
    sessionId: string;
  }>;
};

type CreateBreakBody = {
  breakStartAt?: string;
  breakEndAt?: string | null;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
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
      const body = (await request.json()) as CreateBreakBody;

      const createdBreak = await createTenantAttendanceBreak(session, {
        sessionId,
        breakStartAt: body.breakStartAt ?? '',
        breakEndAt: body.breakEndAt ?? null
      });

      return NextResponse.json({
        break: createdBreak
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
