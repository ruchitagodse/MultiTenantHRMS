import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { resendTenantOnboardingInvite } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(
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
    const result = await resendTenantOnboardingInvite(params.tenantId, session);

    return NextResponse.json({
      invite: result.invite,
      onboardingStatus: result.onboardingStatus
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
