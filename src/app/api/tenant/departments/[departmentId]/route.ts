import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveDepartment,
  getDepartmentById,
  restoreDepartment,
  updateDepartment
} from '@/modules/departments';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    departmentId: string;
  }>;
};

type UpdateDepartmentBody = {
  name?: string;
  code?: string | null;
  timezone?: string;
  action?: 'restore';
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { departmentId } = await params;
    const department = await getDepartmentById(
      departmentId,
      tenant.tenantId,
      session
    );

    return NextResponse.json({
      department
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { departmentId } = await params;
    const body = (await request.json()) as UpdateDepartmentBody;
    const department =
      body.action === 'restore'
        ? await restoreDepartment(departmentId, tenant.tenantId, session)
        : await updateDepartment(
            {
              departmentId,
              tenantId: tenant.tenantId,
              name: body.name,
              code: body.code ?? null,
              timezone: body.timezone
            },
            session
          );

    return NextResponse.json({
      department
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { departmentId } = await params;
    const department = await archiveDepartment(
      departmentId,
      tenant.tenantId,
      session
    );

    return NextResponse.json({
      department
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
