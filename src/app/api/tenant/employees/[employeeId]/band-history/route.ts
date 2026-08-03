import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  assignEmployeeBand,
  getCurrentEmployeeBand,
  listEmployeeBandHistory
} from '@/modules/employee-bands';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteContext = {
  params: Promise<{
    employeeId: string;
  }>;
};

type AssignEmployeeBandBody = {
  employeeBandId?: string | null;
  effectiveFrom?: string | null;
  reason?: string | null;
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

    const { employeeId } = await context.params;
    const [history, current] = await Promise.all([
      listEmployeeBandHistory(employeeId, tenant.tenantId, session),
      getCurrentEmployeeBand(employeeId, tenant.tenantId, session)
    ]);

    return NextResponse.json({
      current,
      history
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { employeeId } = await context.params;
    const body = (await request.json()) as AssignEmployeeBandBody;
    const assignment = await assignEmployeeBand(
      {
        tenantId: tenant.tenantId,
        employeeId,
        employeeBandId: body.employeeBandId ?? null,
        effectiveFrom: body.effectiveFrom ?? null,
        reason: body.reason ?? null
      },
      session
    );

    return NextResponse.json({
      assignment
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
