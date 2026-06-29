import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { saveEmployeePerformanceReview } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SaveEmployeePerformanceReviewBody = {
  ownerPath?: 'hr' | 'manager';
  performanceReviewTemplateId?: string;
  versionToken?: string;
  cells?: Array<{
    rowOrder: number;
    performanceReviewColumnId: string;
    value?: string | null;
  }>;
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ employeePerformanceReviewId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as SaveEmployeePerformanceReviewBody;
    const { employeePerformanceReviewId } = await params;
    const review = await saveEmployeePerformanceReview(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId: body.performanceReviewTemplateId ?? '',
        employeePerformanceReviewId,
        versionToken: body.versionToken ?? '',
        cells: body.cells ?? []
      },
      session
    );

    return NextResponse.json({ review });
  } catch (error) {
    return toErrorResponse(error);
  }
}
