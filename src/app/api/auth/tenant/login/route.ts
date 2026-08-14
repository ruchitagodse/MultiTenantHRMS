import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSessionCookie,
  createSessionFromIdentity
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { logger } from '@/shared/logging/logger';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import {
  getRequestContext,
  runWithRequestContext
} from '@/shared/request/request-context';

const tenantLoginSchema = z.object({
  idToken: z.string().min(1)
});

export async function POST(request: NextRequest) {
  return runWithRequestContext(
    getRequestContext(request, {
      requestMethod: request.method,
      requestPath: request.nextUrl.pathname
    }),
    async () => {
      try {
        const body = tenantLoginSchema.parse(await request.json());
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
  );
}
