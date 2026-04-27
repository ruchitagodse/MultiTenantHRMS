import { NextResponse } from 'next/server';
import { getClearedSessionCookie } from '@/modules/auth-session/request';
import { logger } from '@/shared/logging/logger';

export async function POST() {
  const response = NextResponse.json({
    success: true
  });

  response.cookies.set(getClearedSessionCookie());
  logger.info({
    service: 'auth-session',
    message: 'Logout succeeded'
  });

  return response;
}
