import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionCookie,
  createSessionFromIdentity
} from '@/modules/auth-session';
import { logger } from '@/shared/logging/logger';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

type PlatformLoginBody = {
  idToken?: string;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as PlatformLoginBody;

    if (!body.idToken) {
      throw new ValidationError('idToken is required');
    }

    const session = await createSessionFromIdentity({
      routeScope: 'platform',
      idToken: body.idToken
    });
    const response = NextResponse.json({
      session
    });

    response.cookies.set(await createSessionCookie(session));
    logger.info({
      service: 'auth-session',
      message: 'Platform admin login succeeded'
    });

    return response;
  } catch (error) {
    logger.warn({
      service: 'auth-session',
      message: 'Platform admin login failed'
    });

    return toErrorResponse(error);
  }
}
