import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { listLopReportRunRecipients, listLopReportRuns } from '@/modules/lop-report';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const runId = request.nextUrl.searchParams.get('runId');
    const month = request.nextUrl.searchParams.get('month')?.trim() || undefined;
    return NextResponse.json(runId ? await listLopReportRunRecipients(runId, session) : await listLopReportRuns(session, {
      month,
      page: Number(request.nextUrl.searchParams.get('page') ?? 1),
      pageSize: Number(request.nextUrl.searchParams.get('pageSize') ?? 10),
      query: request.nextUrl.searchParams.get('query') ?? undefined,
      status: request.nextUrl.searchParams.get('status') ?? undefined
    }));
  } catch (error) { return toErrorResponse(error); }
}
