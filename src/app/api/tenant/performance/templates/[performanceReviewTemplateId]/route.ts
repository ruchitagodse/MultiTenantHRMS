import { NextRequest, NextResponse } from 'next/server';
import { PerformanceReviewTemplateCadence } from '@prisma/client';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  deletePerformanceReviewTemplate,
  updatePerformanceReviewTemplate
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdatePerformanceReviewTemplateBody = {
  ownerPath?: 'hr' | 'manager';
  performanceReviewDefinitionId?: string;
  templateName?: string;
  description?: string | null;
  cycleName?: string;
  cadence?: PerformanceReviewTemplateCadence;
  periodStart?: string;
  periodEnd?: string;
};

type DeletePerformanceReviewTemplateBody = {
  ownerPath?: 'hr' | 'manager';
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

    const body = (await request.json()) as UpdatePerformanceReviewTemplateBody;
    const { performanceReviewTemplateId } = await params;

    const template = await updatePerformanceReviewTemplate(
      {
        performanceReviewTemplateId,
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewDefinitionId: body.performanceReviewDefinitionId ?? '',
        templateName: body.templateName ?? '',
        description: body.description ?? null,
        cycleName: body.cycleName ?? '',
        cadence: body.cadence ?? PerformanceReviewTemplateCadence.quarterly,
        periodStart: body.periodStart ?? '',
        periodEnd: body.periodEnd ?? ''
      },
      session
    );

    return NextResponse.json({ template });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ performanceReviewTemplateId: string }> }
) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { performanceReviewTemplateId } = await params;
    const body = (await request.json().catch(() => ({}))) as DeletePerformanceReviewTemplateBody;

    await deletePerformanceReviewTemplate(
      {
        performanceReviewTemplateId,
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr'
      },
      session
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
