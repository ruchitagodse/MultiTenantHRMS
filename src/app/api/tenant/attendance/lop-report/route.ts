import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { previewLopManagerReport, previewLopReports, sendLopReports } from '@/modules/lop-report';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const month = request.nextUrl.searchParams.get('month')?.trim() ?? '';
    const managerEmployeeId = request.nextUrl.searchParams.get('managerEmployeeId')?.trim();
    return NextResponse.json(managerEmployeeId
      ? await previewLopManagerReport(month, managerEmployeeId, session)
      : await previewLopReports(month, session));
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
