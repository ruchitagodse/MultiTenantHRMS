import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError, ForbiddenError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    employee: { findFirst: vi.fn() },
    workspaceClient: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    workspaceProject: { findFirst: vi.fn(), groupBy: vi.fn() },
    workCategory: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    workTask: { count: vi.fn() }
  }
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

import { archiveWorkspaceProjectCategory, canManageWorkspaceProject, canManageWorkspaceProjectCategories, createWorkspaceClient, createWorkspaceProjectCategory, getWorkspaceClient, listWorkspaceClientPage } from './workspaces.service';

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
  it('loads one selected client directly instead of enumerating the client list', async () => {
    mocks.prisma.workspaceClient.findFirst.mockResolvedValue({ id: 'client-test' });

    await expect(getWorkspaceClient('client-test', tenantAdminSession)).resolves.toEqual({ id: 'client-test' });

    expect(mocks.prisma.workspaceClient.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'client-test', tenantId: 'tenant-test' }),
      include: expect.objectContaining({ contacts: expect.any(Object), projects: expect.any(Object) })
    }));
    expect(mocks.prisma.workspaceClient.findMany).not.toHaveBeenCalled();
  });

  it('returns a lightweight, paginated client list with page-level project counts', async () => {
    mocks.prisma.workspaceClient.findMany.mockResolvedValue([
      {
        id: 'client-test',
        clientCode: 'TEST',
        displayName: 'Test Client',
        legalName: null,
        industry: 'Technology',
        website: null,
        status: 'active',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        contacts: [{ id: 'contact-test', name: 'Alex', email: 'alex@example.com', phone: null }]
      }
    ]);
    mocks.prisma.workspaceClient.count.mockResolvedValue(31);
    mocks.prisma.workspaceProject.groupBy
      .mockResolvedValueOnce([{ clientId: 'client-test', _count: { _all: 4 } }])
      .mockResolvedValueOnce([{ clientId: 'client-test', _count: { _all: 2 } }]);

    await expect(listWorkspaceClientPage(tenantAdminSession, {
      page: 2,
      pageSize: 20,
      search: 'test',
      status: 'active',
      sort: 'updated_desc'
    })).resolves.toMatchObject({
      data: [{ id: 'client-test', projectCount: 4, activeProjectCount: 2 }],
      meta: { page: 2, pageSize: 20, total: 31, totalPages: 2 }
    });

    expect(mocks.prisma.workspaceClient.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 20,
      take: 20,
      orderBy: { updatedAt: 'desc' },
      select: expect.objectContaining({ contacts: expect.objectContaining({ take: 1 }) })
    }));
  });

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
