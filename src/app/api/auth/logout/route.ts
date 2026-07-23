import { NextResponse } from 'next/server';
import { getClearedSessionCookie } from '@/modules/auth-session/request';
import { logger } from '@/shared/logging/logger';

const buildLogoutResponse = () => {
  const response = NextResponse.json({
    success: true
  });

  response.cookies.set(getClearedSessionCookie());
  logger.info({
    service: 'auth-session',
    message: 'Logout succeeded'
  });

  return response;
};

export function POST() {
  return buildLogoutResponse();
}

export function GET(request: Request) {
  const url = new URL(request.url);
  const host =
    request.headers.get('x-forwarded-host') ??
    request.headers.get('host') ??
    url.host;
  const protocol =
    request.headers.get('x-forwarded-proto') ??
    url.protocol.replace(':', '');
  const origin = `${protocol}://${host}`;
  const returnTo = url.searchParams.get('returnTo') || '/';
  const response = NextResponse.redirect(new URL(returnTo, origin));

  response.cookies.set(getClearedSessionCookie());
  logger.info({
    service: 'auth-session',
    message: 'Logout redirect succeeded',
    returnTo
  });

  return response;
}
