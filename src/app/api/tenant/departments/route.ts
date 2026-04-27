import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createDepartment, listDepartments } from '@/modules/departments';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type CreateDepartmentBody = {
  name?: string;
  code?: string | null;
  timezone?: string;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const departments = await listDepartments(tenant.tenantId, session);

    return NextResponse.json({
      departments
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateDepartmentBody;
    const department = await createDepartment(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        code: body.code ?? null,
        timezone: body.timezone ?? 'Asia/Calcutta'
      },
      session
    );

    return NextResponse.json(
      {
        department
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
