import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  archiveEmployeeBand,
  getEmployeeBandById,
  updateEmployeeBand
} from '@/modules/employee-bands';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteContext = {
  params: Promise<{
    employeeBandId: string;
  }>;
};

type UpdateEmployeeBandBody = {
  code?: string;
  name?: string;
  description?: string | null;
  status?: 'active' | 'archived';
  minSalary?: number | string | null;
  maxSalary?: number | string | null;
  minExperienceYears?: number | string | null;
  maxExperienceYears?: number | string | null;
  gradeCode?: string | null;
  gradeName?: string | null;
  policyNotes?: string | null;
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

    const { employeeBandId } = await context.params;
    const employeeBand = await getEmployeeBandById(employeeBandId, tenant.tenantId, session);

    return NextResponse.json({
      employeeBand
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

    const { employeeBandId } = await context.params;
    const body = (await request.json()) as UpdateEmployeeBandBody;
    const employeeBand = await updateEmployeeBand(
      {
        employeeBandId,
        tenantId: tenant.tenantId,
        code: body.code,
        name: body.name,
        description: body.description,
        status: body.status,
        minSalary: body.minSalary,
        maxSalary: body.maxSalary,
        minExperienceYears: body.minExperienceYears,
        maxExperienceYears: body.maxExperienceYears,
        gradeCode: body.gradeCode,
        gradeName: body.gradeName,
        policyNotes: body.policyNotes
      },
      session
    );

    return NextResponse.json({
      employeeBand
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

    const { employeeBandId } = await context.params;
    const employeeBand = await archiveEmployeeBand(employeeBandId, tenant.tenantId, session);

    return NextResponse.json({
      employeeBand
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
