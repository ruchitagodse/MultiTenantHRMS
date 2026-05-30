import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { allocateAssetToSpace } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

type AllocateToSpaceBody = {
  assetSpaceId?: string;
  allocationDate?: string | null;
  notes?: string | null;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const body = (await request.json()) as AllocateToSpaceBody;
    const allocation = await allocateAssetToSpace(
      {
        tenantId: tenant.tenantId,
        assetId,
        assetSpaceId: body.assetSpaceId ?? '',
        allocationDate: body.allocationDate ?? null,
        notes: body.notes ?? null
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
