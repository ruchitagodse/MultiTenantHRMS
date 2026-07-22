import { NextRequest, NextResponse } from 'next/server';
import { deallocateEmployeeAsset } from '@/modules/asset-management';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { uploadEmployeeAssetEvidenceImages } from '../evidence-upload';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type DeallocateBody = {
  allocationId?: string;
  idempotencyKey?: string | null;
  returnDate?: string | null;
  notes?: string | null;
  nextAssetStatus?: 'available' | 'under_maintenance';
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await params;
    const contentType = request.headers.get('content-type') ?? '';
    let body: DeallocateBody;
    let evidence: Awaited<ReturnType<typeof uploadEmployeeAssetEvidenceImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      body = {
        allocationId:
          typeof formData.get('allocationId') === 'string'
            ? (formData.get('allocationId') as string)
            : undefined,
        idempotencyKey:
          request.headers.get('Idempotency-Key') ??
          (typeof formData.get('idempotencyKey') === 'string'
            ? (formData.get('idempotencyKey') as string)
            : null),
        returnDate:
          typeof formData.get('returnDate') === 'string'
            ? (formData.get('returnDate') as string)
            : null,
        notes: typeof formData.get('notes') === 'string' ? (formData.get('notes') as string) : null
      };
      if (!body.allocationId) {
        throw new ValidationError('Allocation is required');
      }
      evidence = await uploadEmployeeAssetEvidenceImages({
        formData,
        tenantId: tenant.tenantId,
        employeeId,
        storageReferenceId: body.allocationId,
        scope: 'return'
      });
    } else {
      body = (await request.json()) as DeallocateBody;
    }

    const allocation = await deallocateEmployeeAsset(
      {
        tenantId: tenant.tenantId,
        employeeId,
        allocationId: body.allocationId ?? '',
        idempotencyKey: body.idempotencyKey ?? request.headers.get('Idempotency-Key'),
        returnDate: body.returnDate ?? null,
        notes: body.notes ?? null,
        nextAssetStatus: body.nextAssetStatus ?? 'available',
        evidence
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
