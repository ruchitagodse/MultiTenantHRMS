import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantAttendanceReportPageData } from '@/modules/attendance/attendance-report-store.service';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const query = request.nextUrl.searchParams;
    return NextResponse.json(await getTenantAttendanceReportPageData(session, { month: query.get('month') ?? undefined, live: query.get('live') === '1', page: query.get('page') ?? undefined, pageSize: query.get('pageSize') ?? undefined, q: query.get('q') ?? undefined, department: query.get('department') ?? undefined }));
  } catch (error) { return toErrorResponse(error); }
}
