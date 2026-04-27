import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  deleteEmployeeDocumentCategory,
  updateEmployeeDocumentCategory
} from '@/modules/employees';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    categoryId: string;
  }>;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { categoryId } = await params;
    const body = (await request.json()) as {
      name?: string;
      code?: string;
      description?: string | null;
      visibleToEmployeeByDefault?: boolean;
      sortOrder?: number;
      status?: 'active' | 'archived';
    };

    const category = await updateEmployeeDocumentCategory(
      {
        categoryId,
        tenantId: tenant.tenantId,
        name: body.name,
        code: body.code,
        description: body.description,
        visibleToEmployeeByDefault: body.visibleToEmployeeByDefault,
        sortOrder: body.sortOrder,
        status: body.status
      },
      session
    );

    return NextResponse.json({ category });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { categoryId } = await params;
    await deleteEmployeeDocumentCategory(categoryId, tenant.tenantId, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
