import { NextRequest, NextResponse } from 'next/server';
import { PerformanceReviewTemplateCadence } from '@prisma/client';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createPerformanceReviewTemplate,
  listPerformanceReviewTemplates
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreatePerformanceReviewTemplateBody = {
  ownerPath?: 'hr' | 'manager';
  performanceReviewDefinitionId?: string;
  templateName?: string;
  description?: string | null;
  cycleName?: string;
  cadence?: PerformanceReviewTemplateCadence;
  periodStart?: string;
  periodEnd?: string;
};

const parseCadence = (value: string | null) => {
  if (
    value === PerformanceReviewTemplateCadence.weekly ||
    value === PerformanceReviewTemplateCadence.monthly ||
    value === PerformanceReviewTemplateCadence.quarterly ||
    value === PerformanceReviewTemplateCadence.half_yearly ||
    value === PerformanceReviewTemplateCadence.yearly
  ) {
    return value;
  }

  return undefined;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = new URL(request.url);
    const templates = await listPerformanceReviewTemplates(
      {
        tenantId: tenant.tenantId,
        ownerPath: (searchParams.get('ownerPath') as 'hr' | 'manager' | null) ?? 'hr',
        visibilityScope:
          (searchParams.get('visibilityScope') as 'owner' | 'all' | null) ?? undefined,
        performanceReviewDefinitionId:
          searchParams.get('performanceReviewDefinitionId') ?? undefined,
        templateName: searchParams.get('templateName') ?? undefined,
        cycleName: searchParams.get('cycleName') ?? undefined,
        cadence: parseCadence(searchParams.get('cadence')),
        periodStartFrom: searchParams.get('periodStartFrom') ?? undefined,
        periodEndTo: searchParams.get('periodEndTo') ?? undefined
      },
      session
    );

    return NextResponse.json({ templates });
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

    const body = (await request.json()) as CreatePerformanceReviewTemplateBody;
    const template = await createPerformanceReviewTemplate(
      {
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

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
