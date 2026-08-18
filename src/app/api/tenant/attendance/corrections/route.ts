import { NextRequest, NextResponse } from 'next/server';
import {
  createEmployeeAttendanceCorrectionRequest,
  listReviewableAttendanceCorrectionRequests
} from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

type CreateCorrectionBody = {
  attendanceDayId?: string;
  requestedSnapshot?: {
    loginAt?: string | null;
    logoutAt?: string | null;
    breaks?: Array<{
      id?: string | null;
      breakStartAt?: string | null;
      breakEndAt?: string | null;
    }>;
  };
  employeeReason?: string;
};

const parseStatus = (value: string | null) => {
  if (!value || value === 'all') {
    return 'all' as const;
  }

  if (value === 'pending' || value === 'approved' || value === 'rejected') {
    return value;
  }

  throw new ValidationError('Correction status filter is invalid');
};

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const status = parseStatus(request.nextUrl.searchParams.get('status'));
      const correctionData = await listReviewableAttendanceCorrectionRequests(session, {
        status,
        search: request.nextUrl.searchParams.get('search') ?? undefined,
        fromDate: request.nextUrl.searchParams.get('fromDate') ?? undefined,
        toDate: request.nextUrl.searchParams.get('toDate') ?? undefined,
        page: Number(request.nextUrl.searchParams.get('page') ?? 1),
        pageSize: Number(request.nextUrl.searchParams.get('pageSize') ?? 25)
      });

      return NextResponse.json({
        correctionRequests: correctionData.requests,
        pagination: correctionData.pagination,
        summary: correctionData.summary
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const body = (await request.json()) as CreateCorrectionBody;

      const correctionRequest = await createEmployeeAttendanceCorrectionRequest(session, {
        attendanceDayId: body.attendanceDayId ?? '',
        requestedSnapshot: body.requestedSnapshot ?? {},
        employeeReason: body.employeeReason ?? ''
      });

      return NextResponse.json(
        {
          correctionRequest
        },
        {
          status: 201
        }
      );
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
