import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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

const statusBodySchema = z.object({
  status: z.enum(['draft', 'archived']),
  isActive: z.boolean().optional()
});

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const body: unknown = await request.json().catch(() => null);
    const parsedBody = statusBodySchema.parse(body);
    const { announcementId } = await params;
    const announcement = await setAnnouncementState(
      {
        tenantId: tenant.tenantId,
        announcementId,
        status: parsedBody.status,
        isActive: parsedBody.isActive
      },
      session
    );
    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
