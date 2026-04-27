import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  disableMembership,
  updateMembershipRole
} from '@/modules/memberships-users';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type RouteParams = {
  params: Promise<{
    membershipId: string;
  }>;
};

type UpdateMembershipBody = {
  role?: 'tenant_admin' | 'employee';
};

export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { membershipId } = await params;
    const body = (await request.json()) as UpdateMembershipBody;
    const membership = await updateMembershipRole(
      {
        membershipId,
        tenantId: tenant.tenantId,
        role: body.role ?? 'employee'
      },
      session
    );

    return NextResponse.json({
      membership
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { membershipId } = await params;
    const membership = await disableMembership(
      membershipId,
      tenant.tenantId,
      session
    );

    return NextResponse.json({
      membership
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
