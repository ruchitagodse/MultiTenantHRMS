import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updatePerformanceReviewColumn } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    reviewColumnId: string;
  }>;
};

type UpdatePerformanceReviewColumnBody = {
  performanceReviewDefinitionId?: string;
  columnName?: string;
  dataType?: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
  filledBy?: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
  type?: 'fixed' | 'variable' | 'computed';
  displayOrder?: number;
  ratingMin?: number | null;
  ratingMax?: number | null;
  computedOperation?: string | null;
  computedSourceColumnIds?: string[] | null;
  computedScope?: 'per_row' | 'down_rows' | 'across_sheets' | null;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdatePerformanceReviewColumnBody;
    const { reviewColumnId } = await params;
    const reviewColumn = await updatePerformanceReviewColumn(
      {
        performanceReviewColumnId: reviewColumnId,
        tenantId: tenant.tenantId,
        performanceReviewDefinitionId: body.performanceReviewDefinitionId,
        columnName: body.columnName,
        dataType: body.dataType,
        filledBy: body.filledBy,
        type: body.type,
        displayOrder: body.displayOrder,
        ratingMin: body.ratingMin,
        ratingMax: body.ratingMax,
        computedOperation: body.computedOperation,
        computedSourceColumnIds: body.computedSourceColumnIds,
        computedScope: body.computedScope
      },
      session
    );

    return NextResponse.json({ reviewColumn });
  } catch (error) {
    return toErrorResponse(error);
  }
}
