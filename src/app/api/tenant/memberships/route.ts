import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createMembership,
  listMemberships
} from '@/modules/memberships-users';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type CreateMembershipBody = {
  email?: string;
  role?: 'tenant_admin' | 'employee';
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const memberships = await listMemberships(tenant.tenantId, session);

    return NextResponse.json({
      memberships
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateMembershipBody;
    const membership = await createMembership(
      {
        tenantId: tenant.tenantId,
        email: body.email ?? '',
        role: body.role ?? 'employee'
      },
      session
    );

    return NextResponse.json(
      {
        membership
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
