import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getManagerTeamAttendanceExportData } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const searchParams = request.nextUrl.searchParams;

    const data = await getManagerTeamAttendanceExportData(session, {
      fromDate: searchParams.get('fromDate') ?? undefined,
      toDate: searchParams.get('toDate') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      attendanceState: searchParams.get('attendanceState') ?? undefined
    });

    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
