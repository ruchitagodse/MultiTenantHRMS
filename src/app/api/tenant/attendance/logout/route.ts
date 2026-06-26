import { NextRequest, NextResponse } from 'next/server';
import { markAttendanceLogout } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { requireTenantAttendanceSession } from '../route-helpers';

type LogoutBody = {
  breaks?: Array<{
    breakStartAt?: string | null;
    breakEndAt?: string | null;
  }>;
};

export async function POST(request: NextRequest) {
  try {
    const { session } = await requireTenantAttendanceSession(request);
    const body = (await request.json().catch(() => ({}))) as LogoutBody;

    const attendance = await markAttendanceLogout(session, {
      breaks: Array.isArray(body.breaks) ? body.breaks : []
    });

    return NextResponse.json({
      attendance
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
