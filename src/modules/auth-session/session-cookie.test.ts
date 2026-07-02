import {
  buildClearedSessionCookie,
  buildSessionCookie,
  parseSessionCookie
} from '@/modules/auth-session/session-cookie';

describe('session cookie helpers', () => {
  it('round-trips a tenant scoped session', async () => {
    const cookie = await buildSessionCookie({
      scope: 'tenant',
      userId: 'user_1',
      tenantId: 'tenant_1',
      membershipId: 'membership_1',
      role: 'tenant_admin',
      email: 'admin@example.com',
      displayName: 'Admin User',
      tenantStatus: 'draft',
      onboardingCompleted: false,
      onboardingState: 'awaiting_required_setup',
      onboardingAccessAllowed: true
    });

    await expect(parseSessionCookie(cookie.value)).resolves.toEqual({
      scope: 'tenant',
      userId: 'user_1',
      tenantId: 'tenant_1',
      membershipId: 'membership_1',
      role: 'tenant_admin',
      email: 'admin@example.com',
      displayName: 'Admin User',
      tenantStatus: 'draft',
      onboardingCompleted: false,
      onboardingState: 'awaiting_required_setup',
      onboardingAccessAllowed: true
    });
  });

  it('rejects a tampered cookie', async () => {
    const cookie = await buildSessionCookie({
      scope: 'platform',
      userId: 'user_1',
      role: 'platform_admin',
      email: 'platform@example.com',
      displayName: 'Platform User'
    });

    await expect(parseSessionCookie(`${cookie.value}tampered`)).rejects.toThrow();
  });

  it('returns a clearing cookie with zero max age', () => {
    expect(buildClearedSessionCookie()).toMatchObject({
      name: 'ujustgrow_session',
      maxAge: 0
    });
  });
});
