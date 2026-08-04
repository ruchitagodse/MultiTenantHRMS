import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError, ForbiddenError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    employee: { findFirst: vi.fn() },
    workspaceProject: { findFirst: vi.fn() },
    workCategory: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    workTask: { count: vi.fn() }
  }
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

import { archiveWorkspaceProjectCategory, canManageWorkspaceProject, canManageWorkspaceProjectCategories, createWorkspaceClient, createWorkspaceProjectCategory } from './workspaces.service';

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

  it('keeps an appointed project manager as owner without direct reports', async () => {
    mocks.prisma.employee.findFirst.mockResolvedValue({
      id: 'manager-test',
      directReports: []
    });
    mocks.prisma.workspaceProject.findFirst.mockResolvedValue({ id: 'project-test' });

    await expect(canManageWorkspaceProject('project-test', employeeSession)).resolves.toBe(true);
  });

  it('allows a project member with category permission to manage categories', async () => {
    mocks.prisma.employee.findFirst.mockResolvedValue({
      id: 'member-test',
      directReports: []
    });
    mocks.prisma.workspaceProject.findFirst.mockResolvedValue({
      managerEmployeeId: 'manager-test',
      members: [{ canManageCategories: true }]
    });

    await expect(canManageWorkspaceProjectCategories('project-test', employeeSession)).resolves.toBe(true);
  });

  it('rejects archiving a category that still contains tasks', async () => {
    mocks.prisma.workspaceProject.findFirst.mockResolvedValue({
      managerEmployeeId: 'manager-test',
      members: [{ canManageCategories: true }]
    });
    mocks.prisma.employee.findFirst.mockResolvedValue({ id: 'member-test', directReports: [] });
    mocks.prisma.workCategory.findFirst.mockResolvedValue({ id: 'category-test' });
    mocks.prisma.workTask.count.mockResolvedValue(1);

    await expect(archiveWorkspaceProjectCategory('project-test', 'category-test', employeeSession)).rejects.toBeInstanceOf(ConflictError);
    expect(mocks.prisma.workCategory.update).not.toHaveBeenCalled();
  });
});
