import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEssBirthdaySummary } from '@/modules/birthdays';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );

    const birthdays = await getEssBirthdaySummary(session.tenantId, session);

    return NextResponse.json({
      birthdays
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
