import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  refreshEmployeeLeaveBalanceSnapshot
} from '@/modules/leave-balance/leave-balance.service';
import { getEffectiveLeavePolicy } from '@/modules/leave-settings/leave-settings.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RefreshBalanceBody = {
  employeeId?: string;
  asOfDate?: string | null;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required to refresh leave balances');
    }

    const body = (await request.json()) as RefreshBalanceBody;

    if (!body.employeeId) {
      throw new ValidationError('Employee id is required');
    }

    const employeeId = body.employeeId;
    const asOfDate = body.asOfDate ? new Date(body.asOfDate) : new Date();
    if (Number.isNaN(asOfDate.getTime())) {
      throw new ValidationError('asOfDate must be valid');
    }

    const policy = await getEffectiveLeavePolicy(tenant.tenantId);
    const refreshedBalance = await prisma.$transaction((tx) =>
      refreshEmployeeLeaveBalanceSnapshot(
        tx,
        tenant.tenantId,
        employeeId,
        asOfDate,
        policy
      )
    );

    return NextResponse.json({
      balance: refreshedBalance
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
