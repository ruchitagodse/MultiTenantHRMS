import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '@/shared/errors';
import type { TenantScopedSession } from '@/modules/auth-session/types';

const mocks = vi.hoisted(() => ({
  prisma: {
    hireInvoice: {
      findMany: vi.fn()
    },
    hireFeeEvent: {
      findMany: vi.fn()
    },
    hireContract: {
      findMany: vi.fn()
    },
    hireCandidateRequisition: {
      findMany: vi.fn()
    }
  },
  resolveHireCapabilities: vi.fn(),
  ensureHireTenantScope: vi.fn()
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/hire/hire-authorization.service', () => ({
  resolveHireCapabilities: mocks.resolveHireCapabilities
}));

vi.mock('@/modules/hire/hire-foundation.service', () => ({
  ensureHireTenantScope: mocks.ensureHireTenantScope
}));

const { getHireRevenueDashboardSummary } = await import('@/modules/hire/hire-revenue.service');

const tenantContext: TenantScopedSession = {
  scope: 'tenant',
  tenantId: 'tenant_1',
  membershipId: 'membership_1',
  role: 'tenant_admin',
  userId: 'user_1',
  email: 'hr@example.com',
  displayName: 'HR Admin',
  tenantStatus: 'active',
  onboardingCompleted: true,
  onboardingState: 'active',
  onboardingAccessAllowed: true
};

describe('getHireRevenueDashboardSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws ForbiddenError if the user cannot run hire finance or is not a tenant admin', async () => {
    mocks.resolveHireCapabilities.mockResolvedValue({
      canRunHireFinance: false,
      isTenantAdmin: false
    });

    await expect(
      getHireRevenueDashboardSummary('tenant_1', tenantContext)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('returns valid revenue summary statistics when authorized', async () => {
    mocks.resolveHireCapabilities.mockResolvedValue({
      canRunHireFinance: true,
      isTenantAdmin: false
    });

    // Mock Invoices
    mocks.prisma.hireInvoice.findMany.mockResolvedValue([
      {
        id: 'invoice_1',
        totalInr: 10000,
        balanceInr: 2000,
        status: 'dispatched',
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        invoiceDate: new Date(),
        client: {
          id: 'client_1',
          name: 'Acme Corp',
          accountOwner: {
            id: 'mem_1',
            user: { displayName: 'John Doe', email: 'john@example.com' }
          }
        },
        payments: [
          { amountInr: 8000, paymentDate: new Date() }
        ]
      },
      {
        id: 'invoice_2',
        totalInr: 5000,
        balanceInr: 0,
        status: 'paid',
        dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        invoiceDate: new Date(),
        client: {
          id: 'client_1',
          name: 'Acme Corp',
          accountOwner: {
            id: 'mem_1',
            user: { displayName: 'John Doe', email: 'john@example.com' }
          }
        },
        payments: []
      }
    ]);

    // Mock Fee Events
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValue([
      {
        id: 'fee_1',
        computedAmountInr: 5000,
        status: 'pending',
        sourceTrigger: 'joining'
      }
    ]);

    // Mock Contracts
    mocks.prisma.hireContract.findMany.mockResolvedValue([
      {
        id: 'contract_1',
        status: 'active',
        clientBillingRateMonthlyInr: 10000,
        candidateCostMonthlyInr: 6000,
        overheadPercent: 10,
        conversionEligible: true,
        windowDays: 90,
        feeValue: 15000,
        lastWorkingDay: null,
        client: { id: 'client_1', name: 'Acme Corp' },
        employee: { firstName: 'Jane', lastName: 'Doe' }
      }
    ]);

    // Mock Candidate Requisitions (Recruiters)
    mocks.prisma.hireCandidateRequisition.findMany.mockResolvedValue([
      {
        id: 'candidate_req_1',
        status: 'joined',
        createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        owner: {
          id: 'rec_1',
          user: { displayName: 'Recruiter Bob', email: 'bob@example.com' }
        },
        requisition: { requisitionCode: 'REQ01', positionTitle: 'Engineer' },
        placement: { placementDate: new Date() }
      }
    ]);

    const result = await getHireRevenueDashboardSummary('tenant_1', tenantContext);

    expect(result.scoreboard.grossRevenue).toBe(15000);
    expect(result.scoreboard.collected).toBe(13000); // 8000 (invoice 1 paid) + 5000 (invoice 2 paid)
    expect(result.scoreboard.outstanding).toBe(2000);
    expect(result.scoreboard.collectionRate).toBe(87); // Math.round(13000/15000 * 100)
    expect(result.scoreboard.netMargin).toBe(3600); // (10000-6000)*(1-0.10)
    expect(result.revenueBreakdown.commissionPlacement).toBe(5000);
    expect(result.recruiterLeaderboard[0].name).toBe('Recruiter Bob');
    expect(result.recruiterLeaderboard[0].score).toBeGreaterThan(0);
    expect(result.clientPerformance[0].clientName).toBe('Acme Corp');
    expect(result.clientPerformance[0].revenue).toBe(15000);
  });

  it('passes date filters to prisma queries when range is specified', async () => {
    mocks.resolveHireCapabilities.mockResolvedValue({
      canRunHireFinance: true,
      isTenantAdmin: false
    });

    mocks.prisma.hireInvoice.findMany.mockResolvedValue([]);
    mocks.prisma.hireFeeEvent.findMany.mockResolvedValue([]);
    mocks.prisma.hireContract.findMany.mockResolvedValue([]);
    mocks.prisma.hireCandidateRequisition.findMany.mockResolvedValue([]);

    await getHireRevenueDashboardSummary('tenant_1', tenantContext, {
      range: 'this_month'
    });

    expect(mocks.prisma.hireInvoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          invoiceDate: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date)
          })
        })
      })
    );

    expect(mocks.prisma.hireFeeEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: expect.objectContaining({
            gte: expect.any(Date),
            lte: expect.any(Date)
          })
        })
      })
    );
  });
});
