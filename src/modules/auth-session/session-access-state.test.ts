import { sessionAccessStateUtils } from '@/modules/auth-session/session-access-state';

describe('session access state validation', () => {
  it('accepts a tenant session when membership and tenant state still match', () => {
    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        {
          scope: 'tenant',
          userId: 'user_1',
          tenantId: 'tenant_1',
          membershipId: 'membership_1',
          role: 'tenant_admin',
          email: 'admin@example.com',
          displayName: 'Admin User',
          tenantStatus: 'active',
          onboardingCompleted: true,
          onboardingState: 'active',
          onboardingAccessAllowed: false
        },
        {
          membershipId: 'membership_1',
          tenantId: 'tenant_1',
          role: 'tenant_admin',
          status: 'active'
        },
        {
          tenantId: 'tenant_1',
          status: 'active'
        }
      )
    ).toBe(true);
  });

  it('rejects a tenant session when membership access is disabled', () => {
    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        {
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
        },
        {
          membershipId: 'membership_1',
          tenantId: 'tenant_1',
          role: 'employee',
          status: 'disabled'
        },
        {
          tenantId: 'tenant_1',
          status: 'active'
        }
      )
    ).toBe(false);
  });

  it('rejects a tenant session when role or tenant status changes after login', () => {
    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        {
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
        },
        {
          membershipId: 'membership_1',
          tenantId: 'tenant_1',
          role: 'tenant_admin',
          status: 'active'
        },
        {
          tenantId: 'tenant_1',
          status: 'suspended'
        }
      )
    ).toBe(false);
  });

  it('enforces computer-only policy against the session device class', () => {
    const membershipState = {
      membershipId: 'membership_1',
      tenantId: 'tenant_1',
      role: 'employee' as const,
      status: 'active' as const,
      deviceAccessPolicy: 'computer_only' as const
    };
    const tenantState = {
      tenantId: 'tenant_1',
      status: 'active' as const
    };
    const session = {
      scope: 'tenant' as const,
      userId: 'user_1',
      tenantId: 'tenant_1',
      membershipId: 'membership_1',
      role: 'employee' as const,
      email: 'employee@example.com',
      displayName: 'Employee User',
      tenantStatus: 'active' as const,
      onboardingCompleted: true,
      onboardingState: 'active' as const,
      onboardingAccessAllowed: false
    };

    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        { ...session, deviceClass: 'computer' },
        membershipState,
        tenantState
      )
    ).toBe(true);

    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        { ...session, deviceClass: 'phone' },
        membershipState,
        tenantState
      )
    ).toBe(false);

    expect(
      sessionAccessStateUtils.isTenantSessionCurrent(
        session,
        membershipState,
        tenantState
      )
    ).toBe(false);
  });

  it('identifies only otherwise-valid sessions denied by device policy', () => {
    const session = {
      scope: 'tenant' as const,
      userId: 'user_1',
      tenantId: 'tenant_1',
      membershipId: 'membership_1',
      role: 'employee' as const,
      email: 'employee@example.com',
      displayName: 'Employee User',
      tenantStatus: 'active' as const,
      onboardingCompleted: true,
      onboardingState: 'active' as const,
      onboardingAccessAllowed: false
    };
    const membershipState = {
      membershipId: 'membership_1',
      tenantId: 'tenant_1',
      role: 'employee' as const,
      status: 'active' as const,
      deviceAccessPolicy: 'computer_only' as const
    };
    const tenantState = {
      tenantId: 'tenant_1',
      status: 'active' as const
    };

    expect(
      sessionAccessStateUtils.isTenantSessionDeniedByDevicePolicy(
        { ...session, deviceClass: 'phone' },
        membershipState,
        tenantState
      )
    ).toBe(true);
    expect(
      sessionAccessStateUtils.isTenantSessionDeniedByDevicePolicy(
        { ...session, deviceClass: 'computer' },
        membershipState,
        tenantState
      )
    ).toBe(false);
    expect(
      sessionAccessStateUtils.isTenantSessionDeniedByDevicePolicy(
        { ...session, deviceClass: 'phone' },
        { ...membershipState, status: 'disabled' },
        tenantState
      )
    ).toBe(false);
  });

  it('accepts a platform session only while the platform admin remains active', () => {
    expect(
      sessionAccessStateUtils.isPlatformSessionCurrent(
        {
          scope: 'platform',
          userId: 'user_1',
          role: 'platform_admin',
          email: 'platform@example.com',
          displayName: 'Platform User'
        },
        {
          userId: 'user_1',
          status: 'active'
        }
      )
    ).toBe(true);

    expect(
      sessionAccessStateUtils.isPlatformSessionCurrent(
        {
          scope: 'platform',
          userId: 'user_1',
          role: 'platform_admin',
          email: 'platform@example.com',
          displayName: 'Platform User'
        },
        {
          userId: 'user_1',
          status: 'disabled'
        }
      )
    ).toBe(false);
  });
});
