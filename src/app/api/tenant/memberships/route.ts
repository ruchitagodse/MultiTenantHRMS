import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  createMembership,
  listEmployeeAccess
} from '@/modules/memberships-users';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import { MembershipStatus } from '@prisma/client';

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

    const url = new URL(request.url);
    const rawStatus = url.searchParams.get('status') ?? 'active';
    const rawRole = url.searchParams.get('role') ?? 'all';
    const role = rawRole === 'all' || rawRole === 'employee' || rawRole === 'tenant_admin'
      ? rawRole
      : 'all';
    const status = rawStatus === 'all' || rawStatus === 'no_access' || Object.values(MembershipStatus).includes(rawStatus as MembershipStatus)
      ? rawStatus as MembershipStatus | 'all' | 'no_access'
      : 'active';
    const result = await listEmployeeAccess(tenant.tenantId, session, {
      search: url.searchParams.get('search') ?? '',
      status,
      role,
      page: Number(url.searchParams.get('page') ?? 1),
      pageSize: Number(url.searchParams.get('pageSize') ?? 10)
    });

    return NextResponse.json(result);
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
