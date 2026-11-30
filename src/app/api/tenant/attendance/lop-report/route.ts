import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { previewLopManagerReport, previewLopReports, sendLopReports } from '@/modules/lop-report';
import { toErrorResponse } from '@/shared/http/error-response';

// Sending is paced at one email per second, so a long manager list needs time. The send stops itself before this limit.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const month = request.nextUrl.searchParams.get('month')?.trim() ?? '';
    const managerEmployeeId = request.nextUrl.searchParams.get('managerEmployeeId')?.trim();
    const page = Number(request.nextUrl.searchParams.get('page') ?? '1');
    const pageSize = Number(request.nextUrl.searchParams.get('pageSize') ?? '25');
    return NextResponse.json(managerEmployeeId
      ? await previewLopManagerReport(month, managerEmployeeId, session)
      : await previewLopReports(month, session, { page, pageSize }));
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const body = await request.json().catch(() => null) as {
      month?: string;
      managerEmployeeIds?: string[];
    } | null;
    return NextResponse.json(await sendLopReports({
      month: body?.month?.trim() ?? '',
      managerEmployeeIds: Array.isArray(body?.managerEmployeeIds)
        ? body.managerEmployeeIds.filter((value): value is string => typeof value === 'string' && value.length > 0)
        : undefined
    }, session));
  } catch (error) {
    return toErrorResponse(error);
  }
}
