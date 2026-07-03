import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createLeaveType,
  listLeaveTypes
} from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const leaveTypes = await listLeaveTypes(tenant.tenantId, session);

    return NextResponse.json(leaveTypes);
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

    const body = (await request.json()) as LeaveTypeBody;
    const leaveType = await createLeaveType(
      {
        tenantId: tenant.tenantId,
        bucketId: body.bucketId ?? null,
        name: body.name ?? '',
        code: body.code ?? '',
        description: body.description ?? null,
        status: body.status ?? 'active',
        isPaid: body.isPaid ?? true,
        countsTowardBalance: body.countsTowardBalance ?? true,
        defaultColor: body.defaultColor ?? null,
        yearlyAllocatedDays: body.yearlyAllocatedDays ?? null,
        minDaysPerRequest: body.minDaysPerRequest ?? null,
        maxDaysPerRequest: body.maxDaysPerRequest ?? null,
        minimumAdvanceNoticeDays: body.minimumAdvanceNoticeDays ?? null
      },
      session
    );

    return NextResponse.json({ leaveType }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
