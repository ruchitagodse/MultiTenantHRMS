import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createEmployeeBand, listEmployeeBands } from '@/modules/employee-bands';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateEmployeeBandBody = {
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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const employeeBands = await listEmployeeBands(tenant.tenantId, session);

    return NextResponse.json({
      employeeBands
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

    const body = (await request.json()) as CreateEmployeeBandBody;
    const employeeBand = await createEmployeeBand(
      {
        tenantId: tenant.tenantId,
        code: body.code ?? '',
        name: body.name ?? '',
        description: body.description ?? null,
        status: body.status,
        minSalary: body.minSalary ?? null,
        maxSalary: body.maxSalary ?? null,
        minExperienceYears: body.minExperienceYears ?? null,
        maxExperienceYears: body.maxExperienceYears ?? null,
        gradeCode: body.gradeCode ?? null,
        gradeName: body.gradeName ?? null,
        policyNotes: body.policyNotes ?? null
      },
      session
    );

    return NextResponse.json({ employeeBand }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
