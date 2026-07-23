import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '@/shared/errors';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  assertHireCapability,
  buildHireCapabilitySnapshot,
  hireAuthorizationUtils
} from '@/modules/hire';

const employeeSession: TenantScopedSession = {
  scope: 'tenant',
  userId: 'user_1',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee',
  email: 'employee@example.com',
  displayName: 'Employee',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: false
};

const tenantAdminSession: TenantScopedSession = {
  ...employeeSession,
  userId: 'admin_1',
  membershipId: 'membership_admin',
  role: 'tenant_admin',
  email: 'admin@example.com',
  displayName: 'Admin'
};

const platformSession: PlatformAdminSession = {
  scope: 'platform',
  userId: 'platform_1',
  role: 'platform_admin',
  email: 'platform@example.com',
  displayName: 'Platform Admin'
};

describe('hireAuthorizationUtils', () => {
  it('maps employee Hire roles into operational capabilities', () => {
    const capabilities = buildHireCapabilitySnapshot(employeeSession, [
      'recruiter',
      'account_manager',
      'finance',
      'unknown'
    ]);

    expect(capabilities.roles).toEqual(['recruiter', 'account_manager', 'finance']);
    expect(capabilities.canAccessHireOperations).toBe(true);
    expect(capabilities.canManageHireClients).toBe(true);
    expect(capabilities.canRunHireFinance).toBe(true);
    expect(capabilities.canManageHireRecruitment).toBe(true);
    expect(capabilities.canManageHireMasters).toBe(false);
  });

  it('treats tenant admin as governance override without operational role assignment', () => {
    const capabilities = buildHireCapabilitySnapshot(tenantAdminSession, []);

    expect(capabilities.roles).toEqual([]);
    expect(capabilities.canAccessHireOperations).toBe(false);
    expect(capabilities.canManageHireClients).toBe(true);
    expect(capabilities.canRunHireFinance).toBe(true);
    expect(capabilities.canManageHireMasters).toBe(true);
  });

  it('keeps finance approval and dispatch behind future SoD gates', () => {
    const capabilities = buildHireCapabilitySnapshot(tenantAdminSession, ['finance']);

    expect(capabilities.canApproveHireInvoice).toBe(false);
    expect(capabilities.canDispatchHireInvoice).toBe(false);
  });

  it('does not grant tenant capabilities to platform sessions', () => {
    const capabilities = buildHireCapabilitySnapshot(platformSession, ['hire_admin']);

    expect(capabilities.roles).toEqual([]);
    expect(capabilities.canAccessHireOperations).toBe(false);
    expect(capabilities.canManageHireMasters).toBe(false);
  });

  it('asserts missing capabilities', () => {
    const capabilities = buildHireCapabilitySnapshot(employeeSession, ['recruiter']);

    expect(() => { assertHireCapability(capabilities, 'canManageHireClients'); }).toThrow(
      ForbiddenError
    );
    expect(() =>
      { assertHireCapability(capabilities, 'canManageHireRecruitment'); }
    ).not.toThrow();
  });

  it('exposes the registered Hire role list', () => {
    expect(hireAuthorizationUtils.HIRE_ROLES).toEqual([
      'recruiter',
      'ta_lead',
      'hiring_manager',
      'account_manager',
      'hr_manager',
      'finance',
      'hire_admin',
      'management'
    ]);
  });
});
