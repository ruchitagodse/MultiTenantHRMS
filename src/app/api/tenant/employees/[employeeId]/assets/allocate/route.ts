import { NextRequest, NextResponse } from 'next/server';
import {
  allocateAssetToEmployee
} from '@/modules/asset-management';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type AllocateBody = {
  assetId?: string;
  allocationDate?: string | null;
  expectedReturnDate?: string | null;
  notes?: string | null;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as AllocateBody;
    const allocation = await allocateAssetToEmployee(
      {
        tenantId: tenant.tenantId,
        employeeId,
        assetId: body.assetId ?? '',
        allocationDate: body.allocationDate ?? null,
        expectedReturnDate: body.expectedReturnDate ?? null,
        notes: body.notes ?? null
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
