import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import {
  clearSessionCookie,
  resolveSessionFromCookieValue
} from '@/modules/auth-session/auth-session.service';
import { getSessionCookieName } from '@/modules/auth-session/session-cookie';
import type { AppSession } from '@/modules/auth-session/types';

export const getCurrentSessionFromRequest = async (
  request: Pick<NextRequest, 'cookies'>
): Promise<AppSession | null> => {
  const rawCookie = request.cookies.get(getSessionCookieName())?.value;

  if (!rawCookie) {
    return null;
  }

  return resolveSessionFromCookieValue(rawCookie);
};

export const getCurrentServerSession = async (): Promise<AppSession | null> => {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(getSessionCookieName())?.value;

  if (!rawCookie) {
    return null;
  }

  const session = await resolveSessionFromCookieValue(rawCookie);

  if (!session) {
    const requestHeaders = await headers();
    const returnTo = requestHeaders.get('x-current-path') ?? '/';
    redirect(`/api/auth/logout?returnTo=${encodeURIComponent(returnTo)}`);
  }

  return session;
};

export const getClearedSessionCookie = () => clearSessionCookie();
