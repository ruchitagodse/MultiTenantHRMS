import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  PerformanceReviewOwner
} from '@prisma/client';
import {
  createPerformanceReviewDefinition,
  listPerformanceReviewDefinitionsByOwner,
  listPerformanceReviewDefinitions
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreatePerformanceReviewBody = {
  name?: string;
  ownedBy?: 'hr' | 'manager';
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const ownedBy = request.nextUrl.searchParams.get('ownedBy');
    const performanceReviews =
      ownedBy === PerformanceReviewOwner.hr || ownedBy === PerformanceReviewOwner.manager
        ? await listPerformanceReviewDefinitionsByOwner(tenant.tenantId, ownedBy, session)
        : await listPerformanceReviewDefinitions(tenant.tenantId, session);

    return NextResponse.json({ performanceReviews });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreatePerformanceReviewBody;
    const performanceReview = await createPerformanceReviewDefinition(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        ownedBy: body.ownedBy ?? 'manager'
      },
      session
    );

    return NextResponse.json({ performanceReview }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
