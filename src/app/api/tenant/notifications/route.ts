import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listNotificationsForRecipient } from '@/modules/notifications';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const parseStatus = (value: string | null) => {
  if (value === 'read' || value === 'unread' || value === 'all') {
    return value;
  }

  return 'all';
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = request.nextUrl;
    const result = await listNotificationsForRecipient(
      {
        tenantId: tenant.tenantId,
        status: parseStatus(searchParams.get('status')),
        page: Number(searchParams.get('page') ?? '1'),
        pageSize: Number(searchParams.get('pageSize') ?? '10')
      },
      session
    );

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
