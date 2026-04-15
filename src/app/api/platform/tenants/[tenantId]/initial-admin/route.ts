import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { assignInitialTenantAdmin } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

type AssignInitialAdminBody = {
  email?: string;
};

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
    const body = (await request.json()) as AssignInitialAdminBody;
    const result = await assignInitialTenantAdmin(
      {
        tenantId: params.tenantId,
        email: body.email ?? ''
      },
      session
    );

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
