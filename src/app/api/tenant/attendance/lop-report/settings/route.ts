import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getLopReportSettings, updateLopReportSettings } from '@/modules/lop-report';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await getLopReportSettings(assertTenantSession(await getCurrentSessionFromRequest(request))));
  } catch (error) { return toErrorResponse(error); }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json() as { automaticDeliveryEnabled?: unknown; sendDayOfMonth?: unknown; sendOnMonthEnd?: unknown };
    return NextResponse.json(await updateLopReportSettings({ automaticDeliveryEnabled: body.automaticDeliveryEnabled, sendDayOfMonth: body.sendDayOfMonth, sendOnMonthEnd: body.sendOnMonthEnd }, assertTenantSession(await getCurrentSessionFromRequest(request))));
  } catch (error) { return toErrorResponse(error); }
}
