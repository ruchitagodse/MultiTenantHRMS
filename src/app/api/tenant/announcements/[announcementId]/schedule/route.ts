import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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

const scheduleBodySchema = z.object({
  publishAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable().optional()
});

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const body: unknown = await request.json().catch(() => null);
    const parsedBody = scheduleBodySchema.parse(body);
    const { announcementId } = await params;
    const announcement = await scheduleAnnouncement(
      {
        tenantId: tenant.tenantId,
        announcementId,
        publishAt: parsedBody.publishAt,
        expiresAt: parsedBody.expiresAt ?? null
      },
      session
    );
    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
