import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { hireReportsUtils } from '@/modules/hire/hire-reports.service';

describe('hireReportsUtils', () => {
  it('builds funnel totals from candidate pipeline links', () => {
    const funnel = hireReportsUtils.funnelFromLinks([
      {
        screenings: [{ screeningDate: new Date('2026-07-02T00:00:00.000Z') }],
        submissions: [{ submittedAt: new Date('2026-07-03T00:00:00.000Z') }],
        interviewRounds: [{ id: 'round_1' }],
        selection: { decision: 'approved' },
        offers: [{ status: 'accepted' }],
        onboardingCases: [{ overallStatus: 'joined', joining: { joiningDate: new Date('2026-07-10T00:00:00.000Z'), status: 'joined' } }],
        placement: { id: 'placement_1' }
      },
      {
        screenings: [],
        submissions: [],
        interviewRounds: [],
        selection: null,
        offers: [],
        onboardingCases: [],
        placement: null
      }
    ]);

    expect(funnel).toMatchObject({
      sourced: 2,
      screened: 1,
      submitted: 1,
      interviewing: 1,
      selected: 1,
      offered: 1,
      accepted: 1,
      joined: 1
    });
  });

  it('computes average time metrics and submission SLA compliance', () => {
    const metrics = hireReportsUtils.buildTimeMetrics([
      {
        applicationDate: new Date('2026-07-01T00:00:00.000Z'),
        screenings: [{ screeningDate: new Date('2026-07-02T00:00:00.000Z') }],
        submissions: [{ submittedAt: new Date('2026-07-03T00:00:00.000Z') }],
        offers: [{ status: 'released', createdAt: new Date('2026-07-04T00:00:00.000Z'), approvedAt: null, releasedAt: new Date('2026-07-05T00:00:00.000Z') }],
        onboardingCases: [{ joining: { joiningDate: new Date('2026-07-09T00:00:00.000Z'), status: 'joined' } }]
      },
      {
        applicationDate: new Date('2026-07-01T00:00:00.000Z'),
        screenings: [{ screeningDate: new Date('2026-07-04T00:00:00.000Z') }],
        submissions: [{ submittedAt: new Date('2026-07-08T00:00:00.000Z') }],
        offers: [],
        onboardingCases: []
      }
    ]);

    expect(metrics.avgDaysToScreen).toBe(2);
    expect(metrics.avgDaysToSubmit).toBe(4.5);
    expect(metrics.avgDaysToOffer).toBe(4);
    expect(metrics.avgDaysToJoin).toBe(8);
    expect(metrics.submissionSlaMeasuredCount).toBe(2);
    expect(metrics.submissionSlaMetCount).toBe(1);
    expect(metrics.submissionSlaMetPercent).toBe(50);
  });

  it('allocates invoice-linked values by line share', () => {
    const allocated = hireReportsUtils.allocateInvoicePortion(
      new Prisma.Decimal(30000),
      new Prisma.Decimal(10000),
      new Prisma.Decimal(40000)
    );

    expect(allocated.toFixed(2)).toBe('7500.00');
  });

  it('classifies requisition health using timeline and pipeline depth', () => {
    const overdue = hireReportsUtils.resolveRequisitionHealthStatus({
      requisitionStatus: 'open',
      openPositionsRemaining: 2,
      ageDays: 18,
      daysToTarget: -3,
      sourcedCount: 4,
      submittedCount: 1,
      interviewingCount: 0,
      joinedCount: 0
    });
    const atRisk = hireReportsUtils.resolveRequisitionHealthStatus({
      requisitionStatus: 'open',
      openPositionsRemaining: 3,
      ageDays: 5,
      daysToTarget: 6,
      sourcedCount: 4,
      submittedCount: 1,
      interviewingCount: 0,
      joinedCount: 0
    });

    expect(overdue).toMatchObject({
      healthStatus: 'overdue'
    });
    expect(atRisk).toMatchObject({
      healthStatus: 'at_risk'
    });
  });

  it('builds tenant-wide report access for management roles', () => {
    const profile = hireReportsUtils.buildHireReportAccessProfile(
      {
        scope: 'tenant',
        tenantId: 'tenant_1',
        membershipId: 'membership_1',
        userId: 'user_1',
        role: 'employee',
        email: 'manager@example.com',
        displayName: 'Manager',
        tenantStatus: 'active',
        onboardingCompleted: true,
        onboardingState: 'active',
        onboardingAccessAllowed: true
      },
      {
        moduleKey: 'hire',
        tenantRole: 'employee',
        roles: ['management'],
        isTenantAdmin: false,
        canAccessHireOperations: true,
        canManageHireClients: false,
        canRunHireFinance: false,
        canManageHireMasters: false,
        canViewHireManagement: true,
        canManageHireRecruitment: false,
        canManageHireOnboarding: false,
        canManageHireContracts: false,
        canApproveHireInvoice: false,
        canDispatchHireInvoice: false
      }
    );

    expect(profile).toMatchObject({
      scopeMode: 'tenant_wide',
      canExportSensitive: true
    });
  });

  it('builds recruiter-owned scoped report access for recruiter roles', () => {
    const profile = hireReportsUtils.buildHireReportAccessProfile(
      {
        scope: 'tenant',
        tenantId: 'tenant_1',
        membershipId: 'membership_1',
        userId: 'user_1',
        role: 'employee',
        email: 'recruiter@example.com',
        displayName: 'Recruiter',
        tenantStatus: 'active',
        onboardingCompleted: true,
        onboardingState: 'active',
        onboardingAccessAllowed: true
      },
      {
        moduleKey: 'hire',
        tenantRole: 'employee',
        roles: ['recruiter'],
        isTenantAdmin: false,
        canAccessHireOperations: true,
        canManageHireClients: false,
        canRunHireFinance: false,
        canManageHireMasters: false,
        canViewHireManagement: false,
        canManageHireRecruitment: true,
        canManageHireOnboarding: false,
        canManageHireContracts: false,
        canApproveHireInvoice: false,
        canDispatchHireInvoice: false
      }
    );

    expect(profile).toMatchObject({
      scopeMode: 'recruiter_owned',
      canExportSensitive: false,
      visibleSections: {
        pipeline: true,
        contracts: false,
        finance: false,
        requisitionHealth: true
      }
    });
  });
});
