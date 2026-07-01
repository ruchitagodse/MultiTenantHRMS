import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  disablePushDevice,
  getPushDeviceStatus,
  registerPushDevice
} from '@/modules/notifications/push-device.service';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RegisterPushDeviceBody = {
  token?: string;
  platform?: string | null;
  origin?: string | null;
};

const getTenantContext = async (request: NextRequest) => {
  const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  return tenant;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContext(request);
    const token = request.nextUrl.searchParams.get('token') ?? '';

    const status = await getPushDeviceStatus(
      {
        tenantId: tenant.tenantId,
        token,
        platform: 'web',
        origin: request.nextUrl.origin,
        userAgent: request.headers.get('user-agent')
      },
      session
    );

    return NextResponse.json(status);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContext(request);

    const body = (await request.json()) as RegisterPushDeviceBody;
    const device = await registerPushDevice(
      {
        tenantId: tenant.tenantId,
        token: body.token ?? '',
        platform: body.platform ?? 'web',
        origin: body.origin ?? request.nextUrl.origin,
        userAgent: request.headers.get('user-agent')
      },
      session
    );

    return NextResponse.json({ device });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContext(request);
    const body = (await request.json()) as RegisterPushDeviceBody;

    const status = await disablePushDevice(
      {
        tenantId: tenant.tenantId,
        token: body.token ?? '',
        platform: body.platform ?? 'web',
        origin: body.origin ?? request.nextUrl.origin,
        userAgent: request.headers.get('user-agent')
      },
      session
    );

    return NextResponse.json(status);
  } catch (error) {
    return toErrorResponse(error);
  }
}
