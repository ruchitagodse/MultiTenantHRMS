import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getScheduledSyncStatus } from '@/modules/attendance/attendance-report-sync-job.service';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await getScheduledSyncStatus(assertTenantSession(await getCurrentSessionFromRequest(request))));
  } catch (error) {
    return toErrorResponse(error);
  }
}
