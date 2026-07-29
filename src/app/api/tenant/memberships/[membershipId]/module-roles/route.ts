import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  listModuleRolesForMembership,
  setMembershipModuleRoles
} from '@/modules/module-access';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    membershipId: string;
  }>;
};

type UpdateModuleRolesBody = {
  moduleKey?: string;
  roleKeys?: string[];
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { membershipId } = await params;

    return NextResponse.json(
      await listModuleRolesForMembership(tenant.tenantId, membershipId, session)
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { membershipId } = await params;
    const body = (await request.json()) as UpdateModuleRolesBody;

    return NextResponse.json(
      await setMembershipModuleRoles(
        {
          tenantId: tenant.tenantId,
          membershipId,
          moduleKey: body.moduleKey ?? '',
          roleKeys: body.roleKeys ?? []
        },
        session
      )
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
