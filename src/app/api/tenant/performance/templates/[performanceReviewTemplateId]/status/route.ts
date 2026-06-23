import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updatePerformanceReviewTemplateStatus } from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdatePerformanceReviewTemplateStatusBody = {
  ownerPath?: 'hr' | 'manager';
  status?: 'closed';
};

const parseStatus = (value: string | undefined) => {
  if (value === 'closed') {
    return 'closed';
  }

  return undefined;
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ performanceReviewTemplateId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdatePerformanceReviewTemplateStatusBody;
    const { performanceReviewTemplateId } = await params;
    const nextStatus = parseStatus(body.status);

    if (!nextStatus) {
      throw new ValidationError('A valid performance review template status is required');
    }

    const template = await updatePerformanceReviewTemplateStatus(
      {
        performanceReviewTemplateId,
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        status: nextStatus
      },
      session
    );

    return NextResponse.json({ template });
  } catch (error) {
    return toErrorResponse(error);
  }
}
