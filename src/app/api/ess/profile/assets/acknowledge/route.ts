import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  acknowledgeEmployeeAssetReceipt,
  getEssMyAssetWorkspace,
  validateEmployeeAssetAcknowledgementRequest
} from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  deleteEmployeeAssetEvidenceImages,
  getEmployeeAssetEvidenceFiles,
  uploadEmployeeAssetEvidenceImages
} from '@/app/api/tenant/employees/[employeeId]/assets/evidence-upload';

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

    if (typeof notes !== 'string' || !notes.trim()) {
      throw new ValidationError('Notes are required');
    }

    const evidenceFiles = getEmployeeAssetEvidenceFiles(formData, 'evidence');
    if (evidenceFiles.length === 0) {
      throw new ValidationError('At least one evidence image is required');
    }

    const workspace = await getEssMyAssetWorkspace(session);
    const allocation = workspace.historyAllocations.find((item) => item.id === allocationId);
    if (!allocation || !allocation.asset) {
      throw new ValidationError('Allocation is not available for acknowledgement');
    }

    const parsedAcknowledgementContext =
      acknowledgementContext === 'return' ||
      acknowledgementContext === 'replacement' ||
      acknowledgementContext === 'issue_logged' ||
      acknowledgementContext === 'issue_resolved'
        ? acknowledgementContext
        : 'receipt';

    await validateEmployeeAssetAcknowledgementRequest(
      {
        tenantId: tenant.tenantId,
        employeeId: allocation.employeeId,
        allocationId: allocation.id,
        acknowledgementContext: parsedAcknowledgementContext
      },
      session
    );

    let evidence: Awaited<ReturnType<typeof uploadEmployeeAssetEvidenceImages>> = [];
    if (formData.has('evidence') || formData.has('evidence[]')) {
      evidence = await uploadEmployeeAssetEvidenceImages({
        formData,
        tenantId: tenant.tenantId,
        employeeId: allocation.employeeId,
        storageReferenceId: allocation.id,
        scope: 'allocation',
        fieldName: 'evidence'
      });
    }

    let response;
    try {
      response = await acknowledgeEmployeeAssetReceipt(
        {
          tenantId: tenant.tenantId,
          employeeId: allocation.employeeId,
          allocationId: allocation.id,
          notes: notes.trim(),
          acknowledgementContext: parsedAcknowledgementContext,
          evidence
        },
        session
      );
    } catch (error) {
      await deleteEmployeeAssetEvidenceImages(evidence.map((image) => image.storagePath));
      throw error;
    }

    return NextResponse.json({ allocation: response });
  } catch (error) {
    return toErrorResponse(error);
  }
}
