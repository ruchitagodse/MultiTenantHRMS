import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createAssetDisposal, listAssetDisposals } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    assetId: string;
  }>;
};

type DisposalBody = {
  disposalDate?: string | null;
  disposalMethod?: string;
  disposalReason?: string;
  remarks?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const disposals = await listAssetDisposals(assetId, tenant.tenantId, session);
    return NextResponse.json({ disposals });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { assetId } = await params;
    const body = (await request.json()) as DisposalBody;
    const disposal = await createAssetDisposal(
      {
        tenantId: tenant.tenantId,
        assetId,
        disposalDate: body.disposalDate ?? null,
        disposalMethod: body.disposalMethod ?? '',
        disposalReason: body.disposalReason ?? '',
        remarks: body.remarks ?? null
      },
      session
    );

    return NextResponse.json(disposal, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
