import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createPerformanceReviewTemplateAssignments,
  listPerformanceReviewTemplateAssignments
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreatePerformanceReviewTemplateAssignmentsBody = {
  ownerPath?: 'hr' | 'manager';
  assignMode?: 'selected' | 'all';
  employeeIds?: string[];
  search?: string;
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

    const { performanceReviewTemplateId } = await params;
    const { searchParams } = new URL(request.url);
    const payload = await listPerformanceReviewTemplateAssignments(
      {
        tenantId: tenant.tenantId,
        ownerPath: (searchParams.get('ownerPath') as 'hr' | 'manager' | null) ?? 'hr',
        performanceReviewTemplateId,
        search: searchParams.get('search') ?? undefined
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}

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

    const body = (await request.json()) as CreatePerformanceReviewTemplateAssignmentsBody;
    const { performanceReviewTemplateId } = await params;
    const payload = await createPerformanceReviewTemplateAssignments(
      {
        tenantId: tenant.tenantId,
        ownerPath: body.ownerPath ?? 'hr',
        performanceReviewTemplateId,
        assignMode: body.assignMode ?? 'selected',
        employeeIds: body.employeeIds ?? [],
        search: body.search ?? undefined
      },
      session
    );

    return NextResponse.json(payload, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
