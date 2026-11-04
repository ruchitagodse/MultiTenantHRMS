import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createEmployeeManualLeaveAdjustment,
  getPolicyLeaveYear,
  refreshEmployeeLeaveBalanceSnapshot,
  getStoredEmployeeLeaveLedgerView,
  setEmployeeOpeningBalance
} from '@/modules/leave-balance/leave-balance.service';
import { getEffectiveLeavePolicy } from '@/modules/leave-settings/leave-settings.service';
import { prisma } from '@/shared/db/prisma';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';

type RouteParams = {
  params: Promise<{
    employeeId: string;
  }>;
};

type UpdateOpeningBalanceBody = {
  bucketId?: string | null;
  openingBalance?: number;
  adjustmentAmount?: number;
  reason?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required to view employee leave balance');
    }

    const { employeeId } = await params;
    const policy = await getEffectiveLeavePolicy(tenant.tenantId);
    const leaveBalance = await prisma.$transaction(
      (tx) =>
        getStoredEmployeeLeaveLedgerView(tx, tenant.tenantId, employeeId, new Date(), policy),
      {
        timeout: 20000
      }
    );

    return NextResponse.json({ leaveBalance });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required to update opening balance');
    }

    const { employeeId } = await params;
    const body = (await request.json()) as UpdateOpeningBalanceBody;

    const policy = await getEffectiveLeavePolicy(tenant.tenantId);

    await prisma.$transaction(async (tx) => {
      const leaveYear = getPolicyLeaveYear(new Date(), policy);

      if (body.adjustmentAmount !== undefined) {
        if (!Number.isFinite(body.adjustmentAmount) || Math.abs(body.adjustmentAmount) < 0.0001) {
          throw new ValidationError('Manual adjustment must be a non-zero number');
        }

        await createEmployeeManualLeaveAdjustment(tx, {
          tenantId: tenant.tenantId,
          employeeId,
          bucketId: body.bucketId ?? null,
          amount: body.adjustmentAmount,
          reason: body.reason ?? null,
          asOfDate: new Date(),
          leaveYear
        });
      } else {
        if (body.openingBalance === undefined) {
          throw new ValidationError('Opening balance is required');
        }

        if (!Number.isFinite(body.openingBalance) || body.openingBalance < 0) {
          throw new ValidationError('Opening balance must be zero or greater');
        }

        await setEmployeeOpeningBalance(tx, {
          tenantId: tenant.tenantId,
          employeeId,
          bucketId: body.bucketId ?? null,
          openingBalance: body.openingBalance,
          reason: body.reason ?? null,
          asOfDate: new Date(),
          leaveYear
        });
      }

      await refreshEmployeeLeaveBalanceSnapshot(
        tx,
        tenant.tenantId,
        employeeId,
        new Date(),
        policy
      );
    }, {
      timeout: 20000
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
