import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { deletePerformanceReviewTemplateAssignment } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type DeletePerformanceReviewTemplateAssignmentBody = {
  ownerPath?: 'hr' | 'manager';
};

export async function DELETE(
  request: NextRequest,
  {
    params
  }: { params: Promise<{ performanceReviewTemplateId: string; employeeId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body =
      (await request.json().catch(() => ({}))) as DeletePerformanceReviewTemplateAssignmentBody;
    const { performanceReviewTemplateId, employeeId } = await params;
    const payload = await deletePerformanceReviewTemplateAssignment(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId,
        employeeId
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
