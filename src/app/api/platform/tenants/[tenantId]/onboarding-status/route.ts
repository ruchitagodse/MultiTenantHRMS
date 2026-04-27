import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantOnboardingStatus } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{
      tenantId: string;
    }>;
  }
) {
  try {
    const session = assertPlatformSession(
      await getCurrentSessionFromRequest(request)
    );
    const params = await context.params;
    const onboardingStatus = await getTenantOnboardingStatus(
      params.tenantId,
      session
    );

    return NextResponse.json({
      onboardingStatus
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
