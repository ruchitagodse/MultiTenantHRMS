import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEssProfileData } from '@/modules/ess-portal';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const data = await getEssProfileData(session);
    return NextResponse.json(data);
  } catch (error) {
    return toErrorResponse(error);
  }
}
