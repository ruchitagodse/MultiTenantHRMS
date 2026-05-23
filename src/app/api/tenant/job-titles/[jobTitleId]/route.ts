import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveJobTitle,
  getJobTitleById,
  updateJobTitle
} from '@/modules/job-titles';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteContext = {
  params: Promise<{
    jobTitleId: string;
  }>;
};

type UpdateJobTitleBody = {
  title?: string;
  description?: string | null;
  status?: 'active' | 'archived';
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { jobTitleId } = await context.params;
    const jobTitle = await getJobTitleById(jobTitleId, tenant.tenantId, session);

    return NextResponse.json({
      jobTitle
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { jobTitleId } = await context.params;
    const body = (await request.json()) as UpdateJobTitleBody;
    const jobTitle = await updateJobTitle(
      {
        jobTitleId,
        tenantId: tenant.tenantId,
        title: body.title,
        description: body.description,
        status: body.status
      },
      session
    );

    return NextResponse.json({
      jobTitle
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { jobTitleId } = await context.params;
    const jobTitle = await archiveJobTitle(jobTitleId, tenant.tenantId, session);

    return NextResponse.json({
      jobTitle
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
