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
import { uploadEmployeeAssetEvidenceImages } from '../evidence-upload';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type AllocateBody = {
  assetId?: string;
  idempotencyKey?: string | null;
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
    const contentType = request.headers.get('content-type') ?? '';
    let body: AllocateBody;
    let evidence: Awaited<ReturnType<typeof uploadEmployeeAssetEvidenceImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      body = {
        assetId: typeof formData.get('assetId') === 'string' ? (formData.get('assetId') as string) : undefined,
        idempotencyKey:
          request.headers.get('Idempotency-Key') ??
          (typeof formData.get('idempotencyKey') === 'string'
            ? (formData.get('idempotencyKey') as string)
            : null),
        allocationDate:
          typeof formData.get('allocationDate') === 'string'
            ? (formData.get('allocationDate') as string)
            : null,
        expectedReturnDate:
          typeof formData.get('expectedReturnDate') === 'string'
            ? (formData.get('expectedReturnDate') as string)
            : null,
        notes: typeof formData.get('notes') === 'string' ? (formData.get('notes') as string) : null
      };
      if (!body.assetId) {
        throw new ValidationError('Asset is required');
      }
      evidence = await uploadEmployeeAssetEvidenceImages({
        formData,
        tenantId: tenant.tenantId,
        employeeId,
        storageReferenceId: body.assetId,
        scope: 'allocation'
      });
    } else {
      body = (await request.json()) as AllocateBody;
    }

    const allocation = await allocateAssetToEmployee(
      {
        tenantId: tenant.tenantId,
        employeeId,
        assetId: body.assetId ?? '',
        idempotencyKey: body.idempotencyKey ?? request.headers.get('Idempotency-Key'),
        allocationDate: body.allocationDate ?? null,
        expectedReturnDate: body.expectedReturnDate ?? null,
        notes: body.notes ?? null,
        evidence
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
