import { NextRequest, NextResponse } from 'next/server';
import { markAttendanceLogout } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  enforceAttendanceDevicePolicy,
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

type LogoutBody = {
  deviceSignals?: unknown;
  breaks?: Array<{
    breakStartAt?: string | null;
    breakEndAt?: string | null;
  }>;
  skippedScheduledBreaks?: Array<{
    scheduledBreakId?: string | null;
    name?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    reason?: string | null;
  }>;
};

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const body = (await request.json().catch(() => ({}))) as LogoutBody;

      await enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'check_out',
        deviceSignals: body.deviceSignals
      });

      const attendance = await markAttendanceLogout(session, {
        breaks: Array.isArray(body.breaks) ? body.breaks : [],
        skippedScheduledBreaks: Array.isArray(body.skippedScheduledBreaks)
          ? body.skippedScheduledBreaks
          : []
      });

      return NextResponse.json({
        attendance
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
