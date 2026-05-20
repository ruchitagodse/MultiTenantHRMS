import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { markNotificationRead } from '@/modules/notifications';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    notificationId: string;
  }>;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { notificationId } = await params;
    const notification = await markNotificationRead(
      notificationId,
      tenant.tenantId,
      session
    );

    return NextResponse.json({ notification });
  } catch (error) {
    return toErrorResponse(error);
  }
}
