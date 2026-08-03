import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '@/shared/errors';
import {
  ensureHireTenantScope,
  hireFoundationUtils
} from '@/modules/hire';
import type { TenantScopedSession } from '@/modules/auth-session/types';

const tenantSession: TenantScopedSession = {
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

describe('hireFoundationUtils', () => {
  it('enforces tenant scope as not found for cross-tenant access', () => {
    expect(() => { ensureHireTenantScope('tenant_1', tenantSession); }).not.toThrow();
    expect(() => { ensureHireTenantScope('tenant_2', tenantSession); }).toThrow(NotFoundError);
  });

  it('builds tenant-scoped and active where clauses', () => {
    expect(hireFoundationUtils.buildHireTenantWhere('tenant_1', { id: 'record_1' })).toEqual({
      id: 'record_1',
      tenantId: 'tenant_1'
    });

    expect(hireFoundationUtils.buildHireActiveWhere('tenant_1', { status: 'active' })).toEqual({
      status: 'active',
      tenantId: 'tenant_1',
      deletedAt: null
    });
  });

  it('builds soft-delete metadata from the actor session', () => {
    const softDeleteData = hireFoundationUtils.buildHireSoftDeleteData(tenantSession);

    expect(softDeleteData.deletedAt).toBeInstanceOf(Date);
    expect(softDeleteData.deletedByMembershipId).toBe('membership_1');
  });

  it('formats INR amounts and rejects invalid money values', () => {
    expect(hireFoundationUtils.formatInrMoney(125000)).toBe('₹1,25,000.00');
    expect(() => hireFoundationUtils.formatInrMoney('not-a-number')).toThrow(ValidationError);
  });

  it('evaluates business dates in the tenant timezone', () => {
    const date = new Date('2026-07-05T20:00:00.000Z');

    expect(hireFoundationUtils.getTenantBusinessDate(date, 'Asia/Calcutta')).toBe('2026-07-06');
    expect(hireFoundationUtils.getTenantBusinessDate(date, 'UTC')).toBe('2026-07-05');
  });
});
