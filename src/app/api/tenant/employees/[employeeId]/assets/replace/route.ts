import { NextRequest, NextResponse } from 'next/server';
import { replaceEmployeeAsset } from '@/modules/asset-management';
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

type ReplaceBody = {
  allocationId?: string;
  replacementAssetId?: string;
  idempotencyKey?: string | null;
  allocationDate?: string | null;
  expectedReturnDate?: string | null;
  notes?: string | null;
  previousAssetNextStatus?: 'available' | 'under_maintenance';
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
    let body: ReplaceBody;
    let returnEvidence: Awaited<ReturnType<typeof uploadEmployeeAssetEvidenceImages>> = [];
    let handoverEvidence: Awaited<ReturnType<typeof uploadEmployeeAssetEvidenceImages>> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      body = {
        allocationId:
          typeof formData.get('allocationId') === 'string'
            ? (formData.get('allocationId') as string)
            : undefined,
        replacementAssetId:
          typeof formData.get('replacementAssetId') === 'string'
            ? (formData.get('replacementAssetId') as string)
            : undefined,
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
      if (!body.allocationId) {
        throw new ValidationError('Allocation is required');
      }
      if (!body.replacementAssetId) {
        throw new ValidationError('Replacement asset is required');
      }
      returnEvidence = await uploadEmployeeAssetEvidenceImages({
        formData,
        tenantId: tenant.tenantId,
        employeeId,
        storageReferenceId: body.allocationId,
        scope: 'replacement-return',
        fieldName: 'returnEvidence'
      });
      handoverEvidence = await uploadEmployeeAssetEvidenceImages({
        formData,
        tenantId: tenant.tenantId,
        employeeId,
        storageReferenceId: body.replacementAssetId,
        scope: 'replacement-handover',
        fieldName: 'handoverEvidence'
      });
    } else {
      body = (await request.json()) as ReplaceBody;
    }

    const allocation = await replaceEmployeeAsset(
      {
        tenantId: tenant.tenantId,
        employeeId,
        allocationId: body.allocationId ?? '',
        replacementAssetId: body.replacementAssetId ?? '',
        idempotencyKey: body.idempotencyKey ?? request.headers.get('Idempotency-Key'),
        allocationDate: body.allocationDate ?? null,
        expectedReturnDate: body.expectedReturnDate ?? null,
        notes: body.notes ?? null,
        previousAssetNextStatus: body.previousAssetNextStatus ?? 'available',
        returnEvidence,
        handoverEvidence
      },
      session
    );

    return NextResponse.json({ allocation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
