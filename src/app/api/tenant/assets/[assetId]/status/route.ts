import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { assetManagementUtils, changeAssetStatus } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

type StatusBody = {
  status?: string;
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
    const body = (await request.json()) as StatusBody;
    const parsedStatus = assetManagementUtils.assetStatusSchema.safeParse(
      body.status ?? 'inventory'
    );
    if (!parsedStatus.success) {
      throw new ValidationError('Invalid asset status');
    }
    const asset = await changeAssetStatus(
      {
        tenantId: tenant.tenantId,
        assetId,
        status: parsedStatus.data,
        notes: body.notes ?? null
      },
      session
    );

    return NextResponse.json({ asset });
  } catch (error) {
    return toErrorResponse(error);
  }
}
