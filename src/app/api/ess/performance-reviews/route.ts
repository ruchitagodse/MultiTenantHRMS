import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listEssEmployeePerformanceReviews } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = new URL(request.url);
    const payload = await listEssEmployeePerformanceReviews(
      {
        tenantId: tenant.tenantId,
        seriesId: searchParams.get('seriesId') ?? undefined,
        performanceReviewName: searchParams.get('performanceReviewName') ?? undefined,
        templateName: searchParams.get('templateName') ?? undefined,
        cycleName: searchParams.get('cycleName') ?? undefined,
        periodStartFrom: searchParams.get('periodStartFrom') ?? undefined,
        periodEndTo: searchParams.get('periodEndTo') ?? undefined
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
