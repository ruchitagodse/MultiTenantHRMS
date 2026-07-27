import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { previewGeneratedAssetIdentifier } from '@/modules/asset-categories';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    categoryId: string;
  }>;
};

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(_request));
    const tenant = await getTenantContextFromRequest(_request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { categoryId } = await params;
    const preview = await previewGeneratedAssetIdentifier(categoryId, tenant.tenantId, session);

    return NextResponse.json({ preview });
  } catch (error) {
    return toErrorResponse(error);
  }
}
