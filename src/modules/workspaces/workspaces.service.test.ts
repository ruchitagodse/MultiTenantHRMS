import { describe, expect, it } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ForbiddenError } from '@/shared/errors';
import { createWorkspaceClient } from './workspaces.service';

const employeeSession: TenantScopedSession = {
  scope: 'tenant',
  userId: 'user-test',
  tenantId: 'tenant-test',
  membershipId: 'membership-test',
  role: 'employee',
  email: 'employee@example.com',
  displayName: 'Employee',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

describe('workspaces service authorization', () => {
  it('rejects Workspace Client creation from an employee session before persistence', async () => {
    await expect(createWorkspaceClient({ clientCode: 'TEST', displayName: 'Test Client' }, employeeSession)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
