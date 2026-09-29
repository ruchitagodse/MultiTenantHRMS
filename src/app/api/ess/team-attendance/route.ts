import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getManagerTeamAttendanceSummary } from '@/modules/attendance';
import { toErrorResponse } from '@/shared/http/error-response';

const parsePositiveInteger = (value: string | null, fallback: number) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const searchParams = request.nextUrl.searchParams;
    const data = await getManagerTeamAttendanceSummary(session, {
      fromDate: searchParams.get('fromDate') ?? undefined,
      toDate: searchParams.get('toDate') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      attendanceState: searchParams.get('attendanceState') ?? undefined,
      page: parsePositiveInteger(searchParams.get('page'), 1),
      pageSize: parsePositiveInteger(searchParams.get('pageSize'), 25)
    });

    if (!data) {
      return NextResponse.json({ error: { message: 'Team attendance is unavailable' } }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
