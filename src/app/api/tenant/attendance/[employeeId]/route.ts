import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  cancelTenantAttendanceDay,
  createTenantAttendanceSession,
  getTenantAttendanceEmployeeDetail
} from '@/modules/attendance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { withTenantAttendanceRequestContext } from '../route-helpers';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type CreateSessionBody = {
  businessDateKey?: string;
  loginAt?: string;
  logoutAt?: string | null;
};

type CancelAttendanceBody = {
  businessDateKey?: string;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  return withTenantAttendanceRequestContext(request, async () => {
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
  });
}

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

      const { employeeId } = await params;
      const body = (await request.json()) as CreateSessionBody;
      const createdSession = await createTenantAttendanceSession(session, {
        employeeId,
        businessDateKey: body.businessDateKey ?? '',
        loginAt: body.loginAt ?? '',
        logoutAt: body.logoutAt ?? null
      });

      return NextResponse.json({
        session: createdSession
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const session = assertTenantSession(
        await getCurrentSessionFromRequest(request)
      );
      const tenant = await getTenantContextFromRequest(request);

      if (!tenant) {
        throw new ValidationError('Tenant context is required');
      }

      const { employeeId } = await params;
      const body = (await request.json()) as CancelAttendanceBody;
      const attendance = await cancelTenantAttendanceDay(session, {
        employeeId,
        businessDateKey: body.businessDateKey ?? ''
      });

      return NextResponse.json({ attendance });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
