import type { NextRequest } from 'next/server';
import {
  clearSessionCookie,
  getCurrentSession,
  validateSession,
  verifySessionCookie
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

  try {
    const session = await verifySessionCookie(rawCookie);
    return validateSession(session);
  } catch {
    return null;
  }
};

export const getCurrentServerSession = () => getCurrentSession();

export const getClearedSessionCookie = () => clearSessionCookie();
