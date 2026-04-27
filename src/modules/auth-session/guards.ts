import type { AppSession, PlatformAdminSession, TenantScopedSession } from '@/modules/auth-session/types';
import { ForbiddenError, UnauthorizedError } from '@/shared/errors';

export const assertAuthenticatedSession = (
  session: AppSession | null
): AppSession => {
  if (!session) {
    throw new UnauthorizedError('Authentication is required');
  }

  return session;
};

export const assertPlatformSession = (
  session: AppSession | null
): PlatformAdminSession => {
  const authenticatedSession = assertAuthenticatedSession(session);

  if (authenticatedSession.scope !== 'platform') {
    throw new ForbiddenError('Platform admin session required');
  }

  return authenticatedSession;
};

export const assertTenantSession = (
  session: AppSession | null
): TenantScopedSession => {
  const authenticatedSession = assertAuthenticatedSession(session);

  if (authenticatedSession.scope !== 'tenant') {
    throw new ForbiddenError('Tenant session required');
  }

  return authenticatedSession;
};
