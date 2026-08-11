import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { setDefaultLeaveBucket } from '@/modules/leave-buckets/leave-buckets.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    bucketId: string;
  }>;
};

export async function POST(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(_request));
    const tenant = await getTenantContextFromRequest(_request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { bucketId } = await params;
    const leaveBucket = await setDefaultLeaveBucket(tenant.tenantId, bucketId, session);

    return NextResponse.json({ leaveBucket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
