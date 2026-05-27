import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listAnnouncementActivities } from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    announcementId: string;
  }>;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const { announcementId } = await params;
    const activities = await listAnnouncementActivities(
      {
        tenantId: tenant.tenantId,
        announcementId
      },
      session
    );

    return NextResponse.json({ activities });
  } catch (error) {
    return toErrorResponse(error);
  }
}
