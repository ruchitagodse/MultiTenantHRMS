import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { listTenants } from '@/modules/platform-admin';
import { createTenant } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateTenantBody = {
  name?: string;
  slug?: string;
  subdomain?: string;
  initialAdminName?: string;
  initialAdminEmail?: string;
};

const parseTenantStatusFilter = (value: string | null) => {
  if (value === 'draft' || value === 'active' || value === 'suspended') {
    return value;
  }

  return undefined;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertPlatformSession(
      await getCurrentSessionFromRequest(request)
    );
    const { searchParams } = request.nextUrl;
    const tenants = await listTenants(session, {
      status: parseTenantStatusFilter(searchParams.get('status')),
      search: searchParams.get('search') ?? undefined
    });

    return NextResponse.json({
      tenants
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertPlatformSession(
      await getCurrentSessionFromRequest(request)
    );
    const body = (await request.json()) as CreateTenantBody;
    const tenant = await createTenant(
      {
        name: body.name ?? '',
        slug: body.slug ?? '',
        subdomain: body.subdomain ?? '',
        initialAdminName: body.initialAdminName ?? '',
        initialAdminEmail: body.initialAdminEmail ?? ''
      },
      session
    );

    return NextResponse.json(
      {
        tenant
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
