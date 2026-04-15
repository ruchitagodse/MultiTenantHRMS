import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateTenantStatus } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateTenantStatusBody = {
  status?: 'draft' | 'active' | 'suspended';
};

export async function PATCH(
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
    const body = (await request.json()) as UpdateTenantStatusBody;
    const tenant = await updateTenantStatus(
      {
        tenantId: params.tenantId,
        status: body.status ?? 'draft'
      },
      session
    );

    return NextResponse.json({
      tenant
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
