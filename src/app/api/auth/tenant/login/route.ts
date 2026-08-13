import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSessionCookie,
  createSessionFromIdentity
} from '@/modules/auth-session';
import { classifyDevice } from '@/modules/auth-session/device-classification';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { logger } from '@/shared/logging/logger';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';
import {
  getRequestContext,
  runWithRequestContext
} from '@/shared/request/request-context';

const clientDeviceSignalsSchema = z.object({
  screenWidth: z.number().positive().max(20000).nullable().optional(),
  screenHeight: z.number().positive().max(20000).nullable().optional(),
  devicePixelRatio: z.number().positive().max(20).nullable().optional(),
  maxTouchPoints: z.number().int().min(0).max(100).nullable().optional(),
  orientation: z.string().trim().max(80).nullable().optional(),
  platform: z.string().trim().max(160).nullable().optional()
}).optional();

const tenantLoginSchema = z.object({
  idToken: z.string().min(1),
  deviceSignals: clientDeviceSignalsSchema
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

        const deviceClassification = classifyDevice(
          request.headers,
          body.deviceSignals
        );
        const session = await createSessionFromIdentity({
          routeScope: 'tenant',
          idToken: body.idToken,
          tenantId: tenant.tenantId,
          deviceClassification
        });
        const response = NextResponse.json({
          session,
          tenant
        });

        response.cookies.set(await createSessionCookie(session));
        logger.info({
          service: 'auth-session',
          message: 'Tenant login succeeded',
          tenantId: tenant.tenantId,
          deviceClass: deviceClassification.deviceClass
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
