import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { submitEmployeePerformanceReview } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SubmitEmployeePerformanceReviewBody = {
  ownerPath?: 'hr' | 'manager';
  performanceReviewTemplateId?: string;
  versionToken?: string;
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ employeePerformanceReviewId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as SubmitEmployeePerformanceReviewBody;
    const { employeePerformanceReviewId } = await params;
    const review = await submitEmployeePerformanceReview(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId: body.performanceReviewTemplateId ?? '',
        employeePerformanceReviewId,
        versionToken: body.versionToken ?? ''
      },
      session
    );

    return NextResponse.json({ review });
  } catch (error) {
    return toErrorResponse(error);
  }
}
