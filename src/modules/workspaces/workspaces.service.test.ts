import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ForbiddenError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    employee: { findFirst: vi.fn() },
    workspaceProject: { findFirst: vi.fn() },
    workCategory: { findFirst: vi.fn(), create: vi.fn() }
  }
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

import { createWorkspaceClient, createWorkspaceProjectCategory } from './workspaces.service';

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

const tenantAdminSession: TenantScopedSession = {
  ...employeeSession,
  role: 'tenant_admin',
  userId: 'admin-test',
  membershipId: 'membership-admin',
  email: 'admin@example.com',
  displayName: 'Tenant Admin'
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('workspaces service authorization', () => {
  it('rejects Workspace Client creation from an employee session before persistence', async () => {
    await expect(createWorkspaceClient({ clientCode: 'TEST', displayName: 'Test Client' }, employeeSession)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('allows tenant admins to create project categories without a linked employee profile', async () => {
    mocks.prisma.workspaceProject.findFirst.mockResolvedValue({
      id: 'project-test',
      tenantId: 'tenant-test',
      managerEmployeeId: 'manager-test',
      members: [],
      workTasks: []
    });
    mocks.prisma.workCategory.findFirst.mockResolvedValue(null);
    mocks.prisma.workCategory.create.mockResolvedValue({ id: 'category-test' });

    await expect(createWorkspaceProjectCategory('project-test', { name: 'Design', description: 'Planning tasks' }, tenantAdminSession)).resolves.toEqual({ id: 'category-test' });

    expect(mocks.prisma.workCategory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 'tenant-test',
        name: 'Design',
        description: 'Planning tasks',
        workspaceProjectId: 'project-test',
        createdByMembershipId: 'membership-admin',
        createdByEmployeeId: 'manager-test'
      })
    });
  });
});
