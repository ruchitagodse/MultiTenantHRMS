import { NextRequest, NextResponse } from 'next/server';
import { markAttendanceLogin } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  enforceAttendanceDevicePolicy,
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

type LoginBody = {
  workMode?: string | null;
  lateLoginReason?: unknown;
  deviceSignals?: unknown;
};

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const body = (await request.json().catch(() => ({}))) as LoginBody;

      await enforceAttendanceDevicePolicy({
        request,
        session,
        action: 'check_in',
        deviceSignals: body.deviceSignals
      });

      const attendance = await markAttendanceLogin(session, body.workMode, body.lateLoginReason);

      return NextResponse.json({
        attendance
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
