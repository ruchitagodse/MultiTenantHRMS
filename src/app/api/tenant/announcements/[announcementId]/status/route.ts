import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { setAnnouncementState } from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    announcementId: string;
  }>;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const body = await request.json().catch(() => ({}));
    const { announcementId } = await params;
    const announcement = await setAnnouncementState(
      {
        tenantId: tenant.tenantId,
        announcementId,
        status: body.status === 'archived' ? 'archived' : 'draft',
        isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined
      },
      session
    );
    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
