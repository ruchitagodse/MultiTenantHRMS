import { NextRequest, NextResponse } from 'next/server';
import { markAttendanceLogin } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);

      const attendance = await markAttendanceLogin(session);

      return NextResponse.json({
        attendance
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
