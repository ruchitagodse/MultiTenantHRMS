import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { scheduleAnnouncement } from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    announcementId: string;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const body = await request.json().catch(() => ({}));
    const { announcementId } = await params;
    const announcement = await scheduleAnnouncement(
      {
        tenantId: tenant.tenantId,
        announcementId,
        publishAt: typeof body.publishAt === 'string' ? body.publishAt : '',
        expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : null
      },
      session
    );
    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
