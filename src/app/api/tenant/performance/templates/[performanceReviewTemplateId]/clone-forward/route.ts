import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { clonePerformanceReviewTemplateForward } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type ClonePerformanceReviewTemplateForwardBody = {
  ownerPath?: 'hr' | 'manager';
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ performanceReviewTemplateId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body =
      (await request.json().catch(() => ({}))) as ClonePerformanceReviewTemplateForwardBody;
    const { performanceReviewTemplateId } = await params;
    const result = await clonePerformanceReviewTemplateForward(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId
      },
      session
    );

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
