import { NextRequest, NextResponse } from 'next/server';
import {
  assertPlatformSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantById, updateTenant } from '@/modules/platform-admin';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    tenantId: string;
  }>;
};

type UpdateTenantBody = {
  name?: string;
  slug?: string;
  subdomain?: string;
  initialAdminName?: string;
  initialAdminEmail?: string;
};

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertPlatformSession(
      await getCurrentSessionFromRequest(_request)
    );
    const { tenantId } = await params;
    const tenant = await getTenantById(tenantId, session);

    return NextResponse.json({
      tenant
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertPlatformSession(
      await getCurrentSessionFromRequest(request)
    );
    const { tenantId } = await params;
    const body = (await request.json()) as UpdateTenantBody;
    const tenant = await updateTenant(
      {
        tenantId,
        name: body.name ?? '',
        slug: body.slug ?? '',
        subdomain: body.subdomain ?? '',
        initialAdminName: body.initialAdminName ?? '',
        initialAdminEmail: body.initialAdminEmail ?? ''
      },
      session
    );

    return NextResponse.json({
      tenant
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
