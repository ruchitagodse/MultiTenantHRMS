import { NextRequest, NextResponse } from 'next/server';
import { getAttendanceCorrectionRequestForReview } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

type RouteParams = {
  params: Promise<{
    requestId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const { requestId } = await params;
      const correctionRequest = await getAttendanceCorrectionRequestForReview(session, requestId);

      return NextResponse.json({
        correctionRequest
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
