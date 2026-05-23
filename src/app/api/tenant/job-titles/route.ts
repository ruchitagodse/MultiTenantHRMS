import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createJobTitle, listJobTitles } from '@/modules/job-titles';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateJobTitleBody = {
  title?: string;
  description?: string | null;
  status?: 'active' | 'archived';
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const jobTitles = await listJobTitles(tenant.tenantId, session);

    return NextResponse.json({
      jobTitles
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateJobTitleBody;
    const jobTitle = await createJobTitle(
      {
        tenantId: tenant.tenantId,
        title: body.title ?? '',
        description: body.description ?? null,
        status: body.status
      },
      session
    );

    return NextResponse.json({ jobTitle }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
