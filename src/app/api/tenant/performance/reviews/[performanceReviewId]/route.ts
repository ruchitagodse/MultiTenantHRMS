import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { PerformanceReviewFinalScoreAggregation } from '@prisma/client';
import { updatePerformanceReviewDefinition } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    performanceReviewId: string;
  }>;
};

type UpdatePerformanceReviewBody = {
  name?: string;
  ownedBy?: 'hr' | 'manager';
  finalScoreEnabled?: boolean;
  finalScoreMethod?: PerformanceReviewFinalScoreAggregation | null;
  finalScoreValueColumnId?: string | null;
  finalScoreWeightColumnId?: string | null;
  finalScoreColumnId?: string | null;
  finalScoreAggregation?: PerformanceReviewFinalScoreAggregation | null;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdatePerformanceReviewBody;
    const { performanceReviewId } = await params;
    const performanceReview = await updatePerformanceReviewDefinition(
      {
        performanceReviewDefinitionId: performanceReviewId,
        tenantId: tenant.tenantId,
        name: body.name,
        ownedBy: body.ownedBy,
        finalScoreEnabled: body.finalScoreEnabled,
        finalScoreValueColumnId:
          body.finalScoreValueColumnId ?? body.finalScoreColumnId,
        finalScoreWeightColumnId: body.finalScoreWeightColumnId,
        finalScoreMethod: body.finalScoreMethod ?? body.finalScoreAggregation
      },
      session
    );

    return NextResponse.json({ performanceReview });
  } catch (error) {
    return toErrorResponse(error);
  }
}
