import { NextRequest, NextResponse } from 'next/server';
import { markAttendanceLogout } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import { requireTenantAttendanceSession } from '../route-helpers';

export async function POST(request: NextRequest) {
  try {
    const { session } = await requireTenantAttendanceSession(request);

    const attendance = await markAttendanceLogout(session);

    return NextResponse.json({
      attendance
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
