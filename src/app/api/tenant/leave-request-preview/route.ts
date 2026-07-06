import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { previewEmployeeLeaveRequest } from '@/modules/leave';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type PreviewLeaveRequestBody = {
  employeeId?: string;
  leaveType?: string;
  startDate?: string;
  endDate?: string;
  halfDayPlacement?: 'none' | 'start' | 'end';
  createdAt?: string;
  isBackdated?: boolean;
  reason?: string | null;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as PreviewLeaveRequestBody;
    const startDate = new Date(body.startDate ?? '');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (startDate < today && session.role === 'employee') {
      throw new ValidationError('Start date cannot be in the past');
    }

    const preview = await previewEmployeeLeaveRequest(
      {
        tenantId: tenant.tenantId,
        employeeId: body.employeeId ?? undefined,
        leaveType: body.leaveType ?? '',
        startDate: body.startDate ?? '',
        endDate: body.endDate ?? '',
        halfDayPlacement: body.halfDayPlacement ?? 'none',
        createdAt: body.createdAt ?? null,
        isBackdated: body.isBackdated ?? false,
        reason: body.reason ?? null
      },
      session
    );

    return NextResponse.json({ preview });
  } catch (error) {
    return toErrorResponse(error);
  }
}
