import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createPerformanceReviewColumn,
  listPerformanceReviewColumns
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    performanceReviewId: string;
  }>;
};

type CreatePerformanceReviewColumnBody = {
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

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { performanceReviewId } = await params;
    const reviewColumns = await listPerformanceReviewColumns(
      performanceReviewId,
      tenant.tenantId,
      session
    );

    return NextResponse.json({ reviewColumns });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreatePerformanceReviewColumnBody;
    const { performanceReviewId } = await params;
    const reviewColumn = await createPerformanceReviewColumn(
      {
        tenantId: tenant.tenantId,
        performanceReviewDefinitionId:
          body.performanceReviewDefinitionId ?? performanceReviewId,
        columnName: body.columnName ?? '',
        dataType: body.dataType ?? 'text',
        filledBy: body.filledBy ?? 'owner',
        type: body.type ?? 'fixed',
        displayOrder: body.displayOrder ?? 1,
        ratingMin: body.ratingMin ?? null,
        ratingMax: body.ratingMax ?? null,
        computedOperation: body.computedOperation ?? null,
        computedSourceColumnIds: body.computedSourceColumnIds ?? [],
        computedScope: body.computedScope ?? null
      },
      session
    );

    return NextResponse.json({ reviewColumn }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
