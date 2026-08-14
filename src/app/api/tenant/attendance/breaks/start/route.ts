import { NextRequest, NextResponse } from 'next/server';
import { startBreak } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  enforceAttendanceDevicePolicy,
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const body = (await request.json().catch(() => ({}))) as {
        deviceSignals?: unknown;
      };

      await enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'break_start',
        deviceSignals: body.deviceSignals
      });

      const attendance = await startBreak(session);

      return NextResponse.json({
        attendance
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
