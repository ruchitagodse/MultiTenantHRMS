import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { updateLeaveType } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    typeId: string;
  }>;
};

type LeaveTypeBody = {
  bucketId?: string | null;
  name?: string;
  code?: string;
  description?: string | null;
  status?: 'active' | 'archived';
  isPaid?: boolean;
  countsTowardBalance?: boolean;
  defaultColor?: string | null;
  yearlyAllocatedDays?: number | null;
  minDaysPerRequest?: number | null;
  maxDaysPerRequest?: number | null;
  minimumAdvanceNoticeDays?: number | null;
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as LeaveTypeBody;
    const { typeId } = await params;

    const leaveType = await updateLeaveType(
      {
        typeId,
        tenantId: tenant.tenantId,
        bucketId: body.bucketId,
        name: body.name,
        code: body.code,
        description: body.description,
        status: body.status,
        isPaid: body.isPaid,
        countsTowardBalance: body.countsTowardBalance,
        defaultColor: body.defaultColor,
        yearlyAllocatedDays: body.yearlyAllocatedDays,
        minDaysPerRequest: body.minDaysPerRequest,
        maxDaysPerRequest: body.maxDaysPerRequest,
        minimumAdvanceNoticeDays: body.minimumAdvanceNoticeDays
      },
      session
    );

    return NextResponse.json({ leaveType });
  } catch (error) {
    return toErrorResponse(error);
  }
}
