import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getScheduledSyncStatus } from '@/modules/attendance/attendance-report-sync-job.service';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(await getScheduledSyncStatus(assertTenantSession(await getCurrentSessionFromRequest(request)), {
      page: Number(params.get('page') ?? 1), pageSize: Number(params.get('pageSize') ?? 10),
      query: params.get('query') ?? undefined, status: params.get('status') ?? undefined
    }));
  } catch (error) {
    return toErrorResponse(error);
  }
}
