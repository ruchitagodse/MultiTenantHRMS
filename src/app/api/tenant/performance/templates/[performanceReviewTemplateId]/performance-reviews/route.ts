import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEmployeePerformanceReviews } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ performanceReviewTemplateId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { performanceReviewTemplateId } = await params;
    const { searchParams } = new URL(request.url);
    const payload = await listEmployeePerformanceReviews(
      {
        tenantId: tenant.tenantId,
        ownerPath: (searchParams.get('ownerPath') as 'hr' | 'manager' | null) ?? 'hr',
        performanceReviewTemplateId,
        employeeName: searchParams.get('employeeName') ?? undefined,
        createdFrom: searchParams.get('createdFrom') ?? undefined,
        createdTo: searchParams.get('createdTo') ?? undefined
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
