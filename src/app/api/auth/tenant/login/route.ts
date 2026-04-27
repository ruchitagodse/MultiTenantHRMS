import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionCookie,
  createSessionFromIdentity
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { logger } from '@/shared/logging/logger';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type TenantLoginBody = {
  idToken?: string;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as TenantLoginBody;

    if (!body.idToken) {
      throw new ValidationError('idToken is required');
    }

    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required for tenant login');
    }

    const session = await createSessionFromIdentity({
      routeScope: 'tenant',
      idToken: body.idToken,
      tenantId: tenant.tenantId
    });
    const response = NextResponse.json({
      session,
      tenant
    });

    response.cookies.set(await createSessionCookie(session));
    logger.info({
      service: 'auth-session',
      message: 'Tenant login succeeded',
      tenantId: tenant.tenantId
    });

    return response;
  } catch (error) {
    logger.warn({
      service: 'auth-session',
      message: 'Tenant login failed'
    });

    return toErrorResponse(error);
  }
}
