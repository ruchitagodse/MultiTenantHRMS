import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { acknowledgeEmployeeAssetReceipt, getEssMyAssetWorkspace } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { uploadEmployeeAssetEvidenceImages } from '@/app/api/tenant/employees/[employeeId]/assets/evidence-upload';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const allocationId = formData.get('allocationId');
    const notes = formData.get('notes');
    const acknowledgementContext = formData.get('acknowledgementContext');

    if (typeof allocationId !== 'string' || !allocationId.trim()) {
      throw new ValidationError('Allocation is required');
    }

    const workspace = await getEssMyAssetWorkspace(session);
    const allocation = workspace.historyAllocations.find((item) => item.id === allocationId);
    if (!allocation || !allocation.asset) {
      throw new ValidationError('Allocation is not available for acknowledgement');
    }

    const evidence = await uploadEmployeeAssetEvidenceImages({
      formData,
      tenantId: tenant.tenantId,
      employeeId: allocation.employeeId,
      storageReferenceId: allocation.id,
      scope: 'allocation',
      fieldName: 'evidence'
    });

    const response = await acknowledgeEmployeeAssetReceipt(
      {
        tenantId: tenant.tenantId,
        employeeId: allocation.employeeId,
        allocationId: allocation.id,
        notes: typeof notes === 'string' ? notes : null,
        acknowledgementContext:
          acknowledgementContext === 'return' ||
          acknowledgementContext === 'replacement' ||
          acknowledgementContext === 'issue_logged' ||
          acknowledgementContext === 'issue_resolved'
            ? acknowledgementContext
            : 'receipt',
        evidence
      },
      session
    );

    return NextResponse.json({ allocation: response });
  } catch (error) {
    return toErrorResponse(error);
  }
}
