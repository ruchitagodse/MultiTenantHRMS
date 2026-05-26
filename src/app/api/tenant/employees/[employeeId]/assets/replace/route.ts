import { NextRequest, NextResponse } from 'next/server';
import { replaceEmployeeAsset } from '@/modules/asset-management';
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

type ReplaceBody = {
  allocationId?: string;
  replacementAssetId?: string;
  allocationDate?: string | null;
  expectedReturnDate?: string | null;
  notes?: string | null;
  previousAssetNextStatus?:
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
    const body = (await request.json()) as ReplaceBody;
    const allocation = await replaceEmployeeAsset(
      {
        tenantId: tenant.tenantId,
        employeeId,
        allocationId: body.allocationId ?? '',
        replacementAssetId: body.replacementAssetId ?? '',
        allocationDate: body.allocationDate ?? null,
        expectedReturnDate: body.expectedReturnDate ?? null,
        notes: body.notes ?? null,
        previousAssetNextStatus: body.previousAssetNextStatus ?? 'available'
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
