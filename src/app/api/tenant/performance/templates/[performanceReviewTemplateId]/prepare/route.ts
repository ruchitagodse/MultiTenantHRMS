import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getPerformanceReviewTemplatePreparation,
  savePerformanceReviewTemplatePreparation
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type SavePerformanceReviewTemplatePreparationBody = {
  ownerPath?: 'hr' | 'manager';
  rows?: Array<{
    rowOrder?: number;
    cells?: Array<{
      performanceReviewColumnId?: string;
      value?: string | null;
    }>;
  }>;
};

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

    const { searchParams } = new URL(request.url);
    const { performanceReviewTemplateId } = await params;
    const preparation = await getPerformanceReviewTemplatePreparation(
      {
        tenantId: tenant.tenantId,
        ownerPath: (searchParams.get('ownerPath') as 'hr' | 'manager' | null) ?? 'hr',
        performanceReviewTemplateId
      },
      session
    );

    return NextResponse.json({ preparation });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ performanceReviewTemplateId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as SavePerformanceReviewTemplatePreparationBody;
    const { performanceReviewTemplateId } = await params;
    const preparation = await savePerformanceReviewTemplatePreparation(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId,
        rows:
          body.rows?.map((row) => ({
            rowOrder: row.rowOrder ?? 0,
            cells:
              row.cells?.map((cell) => ({
                performanceReviewColumnId: cell.performanceReviewColumnId ?? '',
                value: cell.value ?? ''
              })) ?? []
          })) ?? []
      },
      session
    );

    return NextResponse.json({ preparation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
