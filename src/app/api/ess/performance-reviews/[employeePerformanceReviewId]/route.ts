import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getEssEmployeePerformanceReview,
  saveEssEmployeePerformanceReview
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SaveEmployeePerformanceReviewBody = {
  versionToken?: string;
  cells?: Array<{
    rowOrder: number;
    performanceReviewColumnId: string;
    value?: string | null;
  }>;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ employeePerformanceReviewId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeePerformanceReviewId } = await params;
    const review = await getEssEmployeePerformanceReview(
      {
        tenantId: tenant.tenantId,
        employeePerformanceReviewId
      },
      session
    );

    return NextResponse.json({ review });
  } catch (error) {
    return toErrorResponse(error);
  }
}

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
    const review = await saveEssEmployeePerformanceReview(
      {
        tenantId: tenant.tenantId,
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
