import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listNotificationsForRecipient } from '@/modules/notifications';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { measureAsync } from '@/shared/perf/timing';

const parseStatus = (value: string | null) => {
  if (value === 'read' || value === 'unread' || value === 'all') {
    return value;
  }

  return 'all';
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await measureAsync('notifications.route.session', () =>
        getCurrentSessionFromRequest(request)
      )
    );
    const tenant = await measureAsync('notifications.route.tenant', () =>
      getTenantContextFromRequest(request, { allowDraft: true })
    );

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = request.nextUrl;
    const status = parseStatus(searchParams.get('status'));
    const page = Number(searchParams.get('page') ?? '1');
    const pageSize = Number(searchParams.get('pageSize') ?? '10');

    const result = await measureAsync(
      'notifications.route.list',
      () =>
        listNotificationsForRecipient(
          {
            tenantId: tenant.tenantId,
            status,
            page,
            pageSize
          },
          session
        ),
      {
        tenantId: tenant.tenantId,
        membershipId: session.membershipId,
        status,
        page,
        pageSize
      },
    );

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
