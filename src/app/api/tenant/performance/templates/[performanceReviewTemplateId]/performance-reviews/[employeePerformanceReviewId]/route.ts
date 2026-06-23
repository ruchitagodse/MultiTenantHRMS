import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getEmployeePerformanceReview } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(
  request: NextRequest,
  {
    params
  }: {
    params: Promise<{
      performanceReviewTemplateId: string;
      employeePerformanceReviewId: string;
    }>;
  }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { performanceReviewTemplateId, employeePerformanceReviewId } = await params;
    const { searchParams } = new URL(request.url);
    const payload = await getEmployeePerformanceReview(
      {
        tenantId: tenant.tenantId,
        ownerPath: (searchParams.get('ownerPath') as 'hr' | 'manager' | null) ?? 'hr',
        performanceReviewTemplateId,
        employeePerformanceReviewId
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
