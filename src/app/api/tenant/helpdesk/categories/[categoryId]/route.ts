import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateHelpdeskCategory } from '@/modules/helpdesk';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    categoryId: string;
  }>;
};

type UpdateCategoryBody = {
  name?: string;
  code?: string;
  description?: string | null;
  isActive?: boolean;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdateCategoryBody;
    const { categoryId } = await params;
    const category = await updateHelpdeskCategory(
      {
        categoryId,
        tenantId: tenant.tenantId,
        name: body.name,
        code: body.code,
        description: body.description,
        isActive: body.isActive
      },
      session
    );

    return NextResponse.json({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}
