import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  cancelLeaveRequest,
  getLeaveRequestById,
  reviewLeaveRequest
} from '@/modules/leave';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    requestId: string;
  }>;
};

type ReviewLeaveRequestBody = {
  action?: 'approve' | 'decline';
  reviewReason?: string | null;
};

type CancelLeaveRequestBody = {
  reason?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { requestId } = await params;
    const leaveRequest = await getLeaveRequestById(
      {
        requestId,
        tenantId: tenant.tenantId
      },
      session
    );

    return NextResponse.json({ leaveRequest });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { requestId } = await params;
    const body = (await request.json()) as ReviewLeaveRequestBody;
    if (body.action !== 'approve' && body.action !== 'decline') {
      throw new ValidationError('Review action must be approve or decline');
    }
    const leaveRequest = await reviewLeaveRequest(
      {
        requestId,
        tenantId: tenant.tenantId,
        status: body.action === 'decline' ? 'declined' : 'approved',
        reviewReason: body.reviewReason ?? null
      },
      session
    );

    return NextResponse.json({ leaveRequest });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { requestId } = await params;
    const body = (await request.json().catch(() => null)) as CancelLeaveRequestBody | null;
    const leaveRequest = await cancelLeaveRequest(
      {
        requestId,
        tenantId: tenant.tenantId,
        reason: body?.reason ?? null
      },
      session
    );

    return NextResponse.json({ leaveRequest });
  } catch (error) {
    return toErrorResponse(error);
  }
}
