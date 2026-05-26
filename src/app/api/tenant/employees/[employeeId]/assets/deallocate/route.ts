import { NextRequest, NextResponse } from 'next/server';
import { deallocateEmployeeAsset } from '@/modules/asset-management';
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

type DeallocateBody = {
  allocationId?: string;
  returnDate?: string | null;
  notes?: string | null;
  nextAssetStatus?:
    | 'available'
    | 'inventory'
    | 'in_storage'
    | 'not_in_use'
    | 'under_maintenance'
    | 'faulty';
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as DeallocateBody;
    const allocation = await deallocateEmployeeAsset(
      {
        tenantId: tenant.tenantId,
        employeeId,
        allocationId: body.allocationId ?? '',
        returnDate: body.returnDate ?? null,
        notes: body.notes ?? null,
        nextAssetStatus: body.nextAssetStatus ?? 'available'
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
