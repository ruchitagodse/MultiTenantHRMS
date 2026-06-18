import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  createPayrollPeriod,
  listPayrollPeriods
} from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreatePayrollPeriodBody = {
  periodYear?: number;
  periodMonth?: number;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const periods = await listPayrollPeriods(tenant.tenantId, session);
    return NextResponse.json({ periods });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreatePayrollPeriodBody;
    const period = await createPayrollPeriod(
      {
        tenantId: tenant.tenantId,
        periodYear: body.periodYear ?? new Date().getUTCFullYear(),
        periodMonth: body.periodMonth ?? new Date().getUTCMonth() + 1
      },
      session
    );

    return NextResponse.json({ period }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
