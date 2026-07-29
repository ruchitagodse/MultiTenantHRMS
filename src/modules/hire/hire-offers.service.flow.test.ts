import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantScopedSession } from '@/modules/auth-session/types';
import { ConflictError } from '@/shared/errors';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireOffer: {
      findFirst: vi.fn(),
      update: vi.fn()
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
  createOnboardingCaseFromAcceptedOffer: vi.fn(),
  countActiveAcceptedHirePaths: vi.fn(),
  syncHireRequisitionPositionsFilled: vi.fn()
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
  countActiveAcceptedHirePaths: mocks.countActiveAcceptedHirePaths,
  syncHireRequisitionPositionsFilled: mocks.syncHireRequisitionPositionsFilled
}));

vi.mock('@/modules/hire/hire-onboarding.service', () => ({
  createOnboardingCaseFromAcceptedOffer: mocks.createOnboardingCaseFromAcceptedOffer
}));

const { recordHireOfferResponse } = await import('@/modules/hire/hire-offers.service');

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

const releasedOffer = {
  id: 'offer_2',
  tenantId: 'tenant_1',
  candidateRequisitionId: 'candidate_req_2',
  status: 'released',
  expiryAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  candidateRequisition: {
    id: 'candidate_req_2',
    requisition: {
      id: 'req_1',
      status: 'open',
      commercialModel: 'contract_margin',
      payrollRelationship: 'agency_payroll_at_client'
    }
  }
};

describe('hireOffersService flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveHireCapabilities.mockResolvedValue({
      canManageHireRecruitment: true,
      roles: ['recruiter'],
      isTenantAdmin: false
    });
    mocks.prisma.hireOffer.findFirst.mockResolvedValue(releasedOffer);
    mocks.prisma.hireRequisition.findFirst.mockResolvedValue({
      id: 'req_1',
      numberOfPositions: 1
    });
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(0);
    mocks.syncHireRequisitionPositionsFilled.mockResolvedValue(undefined);
    mocks.prisma.hireOffer.update.mockResolvedValue({
      ...releasedOffer,
      status: 'accepted'
    });
    mocks.createOnboardingCaseFromAcceptedOffer.mockResolvedValue({
      onboardingCase: { id: 'case_1' }
    });
  });

  it('blocks offer acceptance when all requisition openings are already consumed by another accepted hire path', async () => {
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(1);

    await expect(
      recordHireOfferResponse(
        'tenant_1',
        'offer_2',
        { response: 'accepted' },
        tenantContext
      )
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('allows acceptance when the requisition still has available openings', async () => {
    mocks.countActiveAcceptedHirePaths.mockResolvedValue(0);

    await recordHireOfferResponse(
      'tenant_1',
      'offer_2',
      { response: 'accepted' },
      tenantContext
    );

    expect(mocks.prisma.hireOffer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'offer_2' },
        data: expect.objectContaining({
          status: 'accepted'
        })
      })
    );
    expect(mocks.createOnboardingCaseFromAcceptedOffer).toHaveBeenCalledWith(
      'tenant_1',
      'offer_2',
      tenantContext
    );
  });
});
