import {
  assertAuthenticatedSession,
  assertPlatformSession,
  assertTenantSession
} from '@/modules/auth-session/guards';

describe('auth session guards', () => {
  it('accepts a platform session for platform routes', () => {
    expect(
      assertPlatformSession({
        scope: 'platform',
        userId: 'user_1',
        role: 'platform_admin',
        email: 'platform@example.com',
        displayName: 'Platform User'
      })
    ).toMatchObject({
      scope: 'platform',
      role: 'platform_admin'
    });
  });

  it('rejects a tenant session for platform routes', () => {
    expect(() =>
      assertPlatformSession({
        scope: 'tenant',
        userId: 'user_1',
        tenantId: 'tenant_1',
        membershipId: 'membership_1',
        role: 'tenant_admin',
        email: 'tenant@example.com',
        displayName: 'Tenant User',
        tenantStatus: 'draft',
        onboardingCompleted: false,
        onboardingState: 'awaiting_required_setup',
        onboardingAccessAllowed: true
      })
    ).toThrow();
  });

  it('accepts a tenant session for tenant routes', () => {
    expect(
      assertTenantSession({
        scope: 'tenant',
        userId: 'user_1',
        tenantId: 'tenant_1',
        membershipId: 'membership_1',
        role: 'employee',
        email: 'employee@example.com',
        displayName: 'Employee User',
        tenantStatus: 'active',
        onboardingCompleted: true,
        onboardingState: 'active',
        onboardingAccessAllowed: false
      })
    ).toMatchObject({
      scope: 'tenant',
      role: 'employee'
    });
  });

  it('rejects a missing session', () => {
    expect(() => assertAuthenticatedSession(null)).toThrow();
  });
});
