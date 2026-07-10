import { NextRequest, NextResponse } from 'next/server';
import { rejectAttendanceCorrectionRequest } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../../route-helpers';

type RouteParams = {
  params: Promise<{
    requestId: string;
  }>;
};

type RejectBody = {
  hrRemarks?: string;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const { requestId } = await params;
      const body = (await request.json()) as RejectBody;
      const correctionRequest = await rejectAttendanceCorrectionRequest(session, requestId, {
        hrRemarks: body.hrRemarks ?? ''
      });

      return NextResponse.json({
        correctionRequest
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
