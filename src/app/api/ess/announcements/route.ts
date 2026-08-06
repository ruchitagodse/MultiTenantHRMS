import { AnnouncementType } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssAnnouncements } from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const parseType = (value: string | null): AnnouncementType | undefined => {
  if (!value) {
    return undefined;
  }
  const candidates = Object.values(AnnouncementType);
  return candidates.includes(value as AnnouncementType)
    ? (value as AnnouncementType)
    : undefined;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = request.nextUrl;
    const result = await listEssAnnouncements(
      {
        tenantId: tenant.tenantId,
        search: searchParams.get('search') ?? undefined,
        announcementType: parseType(searchParams.get('announcementType')),
        status: searchParams.get('status') === 'expired' ? 'expired' : 'active',
        unreadOnly: searchParams.get('unreadOnly') === 'true',
        page: Number(searchParams.get('page') ?? '1'),
        pageSize: Number(searchParams.get('pageSize') ?? '12')
      },
      session
    );

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
