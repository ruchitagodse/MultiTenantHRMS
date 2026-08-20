import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getEmployeeLeaveWorkspaceState,
  listEmployeeLeaveRequests,
  listTenantLeaveRequests,
  submitLeaveRequest
} from '@/modules/leave';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateLeaveRequestBody = {
  employeeId?: string;
  leaveType?: string;
  startDate?: string;
  endDate?: string;
  halfDayPlacement?: 'none' | 'start' | 'end';
  createdAt?: string;
  isBackdated?: boolean;
  approveNow?: boolean;
  reason?: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const searchParams = request.nextUrl.searchParams;

    if (session.role === 'employee') {
      const [leaveRequests, workspace] = await Promise.all([
        listEmployeeLeaveRequests(tenant.tenantId, session),
        getEmployeeLeaveWorkspaceState(tenant.tenantId, session)
      ]);
      return NextResponse.json({ leaveRequests, workspace });
    }

    const leaveWorkspace = await listTenantLeaveRequests(
      {
        tenantId: tenant.tenantId,
        status:
          (searchParams.get('status') as 'pending' | 'approved' | 'declined' | 'cancelled' | null) ??
          undefined,
        employeeId: searchParams.get('employeeId') ?? undefined,
        search: searchParams.get('search') ?? undefined,
        leaveType: searchParams.get('leaveType') ?? undefined,
        page: searchParams.has('page') ? Number(searchParams.get('page')) : undefined,
        pageSize: searchParams.has('pageSize') ? Number(searchParams.get('pageSize')) : undefined,
        sort: (searchParams.get('sort') as 'createdAt' | 'startDate' | 'status' | null) ?? undefined,
        sortDirection: (searchParams.get('sortDirection') as 'asc' | 'desc' | null) ?? undefined
      },
      session
    );

    return NextResponse.json(leaveWorkspace);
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

    const body = (await request.json()) as CreateLeaveRequestBody;
    if (!body.startDate) {
      throw new ValidationError('Start date is required');
    }

    if (!body.endDate) {
      throw new ValidationError('End date is required');
    }

    const startDate = new Date(body.startDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (startDate < today && session.role === 'employee') {
      throw new ValidationError('Start date cannot be in the past');
    }

    const leaveRequest = await submitLeaveRequest(
      {
        tenantId: tenant.tenantId,
        employeeId: body.employeeId ?? undefined,
        leaveType: body.leaveType ?? '',
        startDate: body.startDate ?? '',
        endDate: body.endDate ?? '',
        halfDayPlacement: body.halfDayPlacement ?? 'none',
        createdAt: body.createdAt ?? null,
        isBackdated: body.isBackdated ?? false,
        approveNow: body.approveNow ?? true,
        reason: body.reason ?? null
      },
      session
    );

    return NextResponse.json({ leaveRequest }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
