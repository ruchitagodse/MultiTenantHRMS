import { NextRequest, NextResponse } from 'next/server';
import { listEmployeeAttendanceCorrectionRequests } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const correctionRequests = await listEmployeeAttendanceCorrectionRequests(session, {
        businessDateKey: request.nextUrl.searchParams.get('businessDateKey') ?? undefined
      });

      return NextResponse.json({
        correctionRequests
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
