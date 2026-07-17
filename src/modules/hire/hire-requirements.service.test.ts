import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '@/shared/errors';
import type { TenantScopedSession } from '@/modules/auth-session/types';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireRequirement: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    moduleRoleAssignment: {
      findMany: vi.fn()
    },
    employee: {
      findFirst: vi.fn()
    }
  },
  resolveHireCapabilities: vi.fn(),
  assertHireCapability: vi.fn(),
  ensureHireTenantScope: vi.fn(),
  recordHireActivity: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities,
  assertHireCapability: mocks.assertHireCapability
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope,
  recordHireActivity: mocks.recordHireActivity
}));

const { decideHireRequirement, hireRequirementUtils } = await import('@/modules/hire/hire-requirements.service');

describe('hireRequirementUtils', () => {
  it('parses internal department need intake', () => {
    const payload = hireRequirementUtils.requirementInputSchema.parse({
      kind: 'internal_department_need',
      title: 'Backend engineer for product team',
      clientId: 'internal_client',
      departmentId: 'engineering',
      requestPayload: {
        positionTitle: 'Backend Engineer',
        hiringStream: 'internal',
        payrollRelationship: 'internal',
        commercialModel: 'none'
      }
    });

    expect(payload.kind).toBe('internal_department_need');
    expect(payload.departmentId).toBe('engineering');
    expect(payload.approvalChain).toEqual([]);
  });
});

describe('decideHireRequirement role-based routing checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['recruiter'],
      isTenantAdmin: false
    });
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([]);
    mocks.prisma.employee.findFirst.mockResolvedValue(null);
  });

  const tenantContext: TenantScopedSession = {
    scope: 'tenant',
    tenantId: 'tenant_1',
    membershipId: 'membership_decider',
    role: 'employee',
    userId: 'user_1',
    email: 'decider@example.com',
    displayName: 'Decider',
    tenantStatus: 'active',
    onboardingCompleted: true,
    onboardingState: 'active',
    onboardingAccessAllowed: true
  };

  it('rejects self-decision action', async () => {
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue({
      id: 'req_1',
      tenantId: 'tenant_1',
      createdByMembershipId: 'membership_decider',
      status: 'submitted',
      kind: 'external_client_requirement'
    });

    await expect(
      decideHireRequirement('tenant_1', 'req_1', 'accept', { reason: null }, tenantContext)
    ).rejects.toThrow(ValidationError);
  });

  it('restricts recruiter-created requests to HR or reporting manager', async () => {
    // 1. Creator has recruiter role
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue({
      id: 'req_1',
      tenantId: 'tenant_1',
      createdByMembershipId: 'membership_creator',
      status: 'submitted',
      kind: 'external_client_requirement'
    });
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([
      { roleKey: 'recruiter' }
    ]);

    // A peer recruiter who is not HR and not manager tries to approve
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['recruiter'],
      isTenantAdmin: false
    });
    mocks.prisma.employee.findFirst.mockResolvedValue(null); // No manager relation found

    await expect(
      decideHireRequirement('tenant_1', 'req_1', 'accept', { reason: null }, tenantContext)
    ).rejects.toThrow('Only HR managers, Tenant Administrators, or the reporting manager of the creator can decide on this request');
  });

  it('allows recruiter-created requests to be approved by HR manager', async () => {
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue({
      id: 'req_1',
      tenantId: 'tenant_1',
      createdByMembershipId: 'membership_creator',
      status: 'submitted',
      kind: 'external_client_requirement'
    });
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([
      { roleKey: 'recruiter' }
    ]);

    // Decider is HR manager
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['hr_manager'],
      isTenantAdmin: false
    });

    await expect(
      decideHireRequirement('tenant_1', 'req_1', 'accept', { reason: null }, tenantContext)
    ).rejects.not.toThrow('decide on this request');
  });

  it('allows recruiter-created requests to be approved by their reporting manager', async () => {
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue({
      id: 'req_1',
      tenantId: 'tenant_1',
      createdByMembershipId: 'membership_creator',
      status: 'submitted',
      kind: 'external_client_requirement'
    });
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([
      { roleKey: 'recruiter' }
    ]);

    // Decider is creator's line manager
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['recruiter'],
      isTenantAdmin: false
    });

    // Mock employee manager search
    mocks.prisma.employee.findFirst
      .mockResolvedValueOnce({ managerEmployeeId: 'manager_emp_1' }) // first call: creator's manager id
      .mockResolvedValueOnce({ membershipId: 'membership_decider' }); // second call: manager's membership id

    await expect(
      decideHireRequirement('tenant_1', 'req_1', 'accept', { reason: null }, tenantContext)
    ).rejects.not.toThrow('decide on this request');
  });

  it('restricts manager-created requests to HR or Tenant Admin only', async () => {
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue({
      id: 'req_1',
      tenantId: 'tenant_1',
      createdByMembershipId: 'membership_creator',
      status: 'submitted',
      kind: 'external_client_requirement'
    });
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([
      { roleKey: 'hiring_manager' }
    ]);

    // Decider is a normal recruiter (not HR, not Admin)
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['recruiter'],
      isTenantAdmin: false
    });

    await expect(
      decideHireRequirement('tenant_1', 'req_1', 'accept', { reason: null }, tenantContext)
    ).rejects.toThrow('Only HR managers or Tenant Administrators can decide on this request');
  });
});
