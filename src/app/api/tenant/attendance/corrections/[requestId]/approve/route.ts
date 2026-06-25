import { NextRequest, NextResponse } from 'next/server';
import { approveAttendanceCorrectionRequest } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { requireTenantAttendanceSession } from '../../../route-helpers';

type RouteParams = {
  params: Promise<{
    requestId: string;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session } = await requireTenantAttendanceSession(request);
    const { requestId } = await params;
    const correctionRequest = await approveAttendanceCorrectionRequest(session, requestId);

    return NextResponse.json({
      correctionRequest
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
