import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listPerformanceReviewScoreBands,
  replacePerformanceReviewScoreBands
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type ScoreBandBody = {
  bands?: Array<{
    label?: string;
    lowerBound?: number;
    upperBound?: number;
    displayOrder?: number;
    color?: string | null;
  }>;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const scoreBands = await listPerformanceReviewScoreBands(tenant.tenantId, session);

    return NextResponse.json({ scoreBands });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as ScoreBandBody;
    const scoreBands = await replacePerformanceReviewScoreBands(
      {
        tenantId: tenant.tenantId,
        bands:
          body.bands?.map((band, index) => ({
            label: band.label ?? '',
            lowerBound: band.lowerBound ?? 0,
            upperBound: band.upperBound ?? 0,
            displayOrder: band.displayOrder ?? index + 1,
            color: band.color ?? null
          })) ?? []
      },
      session
    );

    return NextResponse.json({ scoreBands });
  } catch (error) {
    return toErrorResponse(error);
  }
}
