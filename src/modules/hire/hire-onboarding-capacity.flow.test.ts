import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireOffer: {
      findFirst: vi.fn()
    },
    hireRequisition: {
      findFirst: vi.fn()
    },
    hireCandidateRequisition: {
      count: vi.fn()
    }
  },
  resolveHireCapabilities: vi.fn(),
  assertHireCapability: vi.fn(),
  ensureHireTenantScope: vi.fn(),
  recordHireActivity: vi.fn(),
  writeHireAudit: vi.fn(),
  countActiveAcceptedHirePaths: vi.fn()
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
  recordHireActivity: mocks.recordHireActivity,
  writeHireAudit: mocks.writeHireAudit,
  countActiveAcceptedHirePaths: mocks.countActiveAcceptedHirePaths
}));

const { createOnboardingCaseFromAcceptedOffer } = await import('@/modules/hire/hire-onboarding.service');

const tenantContext: TenantScopedSession = {
  scope: 'tenant',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'employee',
  userId: 'user_1',
  email: 'hr@example.com',
  displayName: 'HR Karuyaki',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

describe('hireOnboardingService seat capacity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.hireOffer.findFirst.mockResolvedValue({
      id: 'offer_2',
      tenantId: 'tenant_1',
      status: 'accepted',
      joiningDate: new Date('2026-07-20T00:00:00.000Z'),
      onboardingCase: null,
      candidateRequisitionId: 'candidate_req_2',
      candidateRequisition: {
        id: 'candidate_req_2',
        requisition: {
          id: 'req_1',
          derivedEmployeeCategory: 'contractor',
          payrollRelationship: 'agency_payroll_at_client',
          client: {
            id: 'client_1',
            isInternalOrg: false
          }
        }
      }
    });
    mocks.prisma.hireRequisition.findFirst.mockResolvedValue({
      id: 'req_1',
      numberOfPositions: 1
    });
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(0);
  });

  it('blocks onboarding case creation when another accepted hire path already consumes the only opening', async () => {
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(1);

    await expect(
      createOnboardingCaseFromAcceptedOffer('tenant_1', 'offer_2', tenantContext)
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
