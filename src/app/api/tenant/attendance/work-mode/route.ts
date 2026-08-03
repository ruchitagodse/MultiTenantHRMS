import { NextRequest, NextResponse } from 'next/server';
import { updateAttendanceWorkMode } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

type WorkModeBody = {
  workMode?: string | null;
};

export async function PATCH(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);
      const body = (await request.json().catch(() => ({}))) as WorkModeBody;
      const attendance = await updateAttendanceWorkMode(session, body.workMode);

      return NextResponse.json({ attendance });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
