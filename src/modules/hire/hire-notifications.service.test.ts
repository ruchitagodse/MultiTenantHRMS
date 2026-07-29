import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  prisma: {
    membership: {
      findMany: vi.fn()
    },
    moduleRoleAssignment: {
      findMany: vi.fn()
    },
    notification: {
      findFirst: vi.fn()
    },
    tenant: {
      findMany: vi.fn()
    },
    hireRequirement: {
      findFirst: vi.fn()
    },
    hireRequisition: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    hireCandidateSubmission: {
      findFirst: vi.fn()
    },
    hireSelection: {
      findFirst: vi.fn()
    },
    hireCandidate: {
      findFirst: vi.fn()
    },
    hireCandidateRequisition: {
      findFirst: vi.fn()
    },
    hireInterviewRound: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    hireOffer: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    hireOnboardingCase: {
      findFirst: vi.fn()
    },
    hirePrejoining: {
      findMany: vi.fn()
    },
    hireContract: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    },
    hireConversionEvent: {
      findFirst: vi.fn()
    },
    hireOffboarding: {
      findFirst: vi.fn(),
      findMany: vi.fn()
    }
  },
  notifyEvent: vi.fn(),
  resolveHireNotificationSettingsForTenant: vi.fn(),
  logger: {
    info: vi.fn(),
    warn: vi.fn()
  }
}));

vi.mock('@/shared/db/prisma', () => ({
  prisma: mocks.prisma
}));

vi.mock('@/modules/notifications', () => ({
  notifyEvent: mocks.notifyEvent
}));

vi.mock('@/modules/tenant-settings', () => ({
  resolveHireNotificationSettingsForTenant: mocks.resolveHireNotificationSettingsForTenant
}));

vi.mock('@/shared/logging/logger', () => ({
  logger: mocks.logger
}));

const {
  dispatchHireActivityNotification,
  runHireNotificationJob
} = await import('@/modules/hire/hire-notifications.service');

describe('hire notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.membership.findMany.mockResolvedValue([{ id: 'tenant_admin_1' }]);
    mocks.prisma.moduleRoleAssignment.findMany.mockResolvedValue([{ membershipId: 'role_member_1' }]);
    mocks.prisma.notification.findFirst.mockResolvedValue(null);
    mocks.notifyEvent.mockResolvedValue({ id: 'notification_1' });
    mocks.resolveHireNotificationSettingsForTenant.mockResolvedValue({
      firstSubmissionSlaDays: 4,
      firstSubmissionEscalationDays: 8,
      offerExpiryReminderDays: [7, 3, 1],
      joiningReminderDays: [7, 3, 1],
      contractEndReminderDays: [45, 15],
      conversionWindowReminderDays: [30],
      invoiceOverdueEscalationDays: 30
    });
    mocks.prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant_1' }]);
    mocks.prisma.hireRequirement.findFirst.mockResolvedValue(null);
    mocks.prisma.hireCandidate.findFirst.mockResolvedValue(null);
    mocks.prisma.hireCandidateSubmission.findFirst.mockResolvedValue(null);
    mocks.prisma.hireSelection.findFirst.mockResolvedValue(null);
    mocks.prisma.hireCandidateRequisition.findFirst.mockResolvedValue(null);
    mocks.prisma.hireInterviewRound.findFirst.mockResolvedValue(null);
    mocks.prisma.hireInterviewRound.findMany.mockResolvedValue([]);
    mocks.prisma.hireOffer.findFirst.mockResolvedValue(null);
    mocks.prisma.hireOffer.findMany.mockResolvedValue([]);
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue(null);
    mocks.prisma.hirePrejoining.findMany.mockResolvedValue([]);
    mocks.prisma.hireContract.findFirst.mockResolvedValue(null);
    mocks.prisma.hireContract.findMany.mockResolvedValue([]);
    mocks.prisma.hireConversionEvent.findFirst.mockResolvedValue(null);
    mocks.prisma.hireOffboarding.findFirst.mockResolvedValue(null);
    mocks.prisma.hireOffboarding.findMany.mockResolvedValue([]);
    mocks.prisma.hireRequisition.findFirst.mockResolvedValue({
      createdByMembershipId: 'creator_1',
      accountOwnerMembershipId: 'owner_1'
    });
    mocks.prisma.hireRequisition.findMany.mockResolvedValue([]);
  });

  it('dispatches an in-app notification for a requisition hold activity', async () => {
    await dispatchHireActivityNotification({
      id: 'event_1',
      tenantId: 'tenant_1',
      entityType: 'hire_requisition',
      entityId: 'req_1',
      actorMembershipId: 'actor_1',
      eventType: 'hire_requisition_hold',
      metadata: { reason: 'Client paused budget' },
      createdAt: new Date('2026-07-14T00:00:00.000Z')
    });

    expect(mocks.notifyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant_1',
        eventType: 'hire.requisition_hold',
        entityType: 'hire_requisition',
        entityId: 'req_1',
        actionUrl: '/app/hire/requisitions',
        channelOverrides: {
          email: false
        }
      })
    );
  });

  it('keeps email enabled for milestone hire activity notifications', async () => {
    await dispatchHireActivityNotification({
      id: 'event_2',
      tenantId: 'tenant_1',
      entityType: 'hire_candidate_requisition',
      entityId: 'link_1',
      actorMembershipId: 'actor_1',
      eventType: 'hire_offer_released',
      metadata: null,
      createdAt: new Date('2026-07-14T00:00:00.000Z')
    });

    expect(mocks.notifyEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'hire.offer_released',
        channelOverrides: {
          email: true
        }
      })
    );
  });

  it('runs scheduled hire reminders for first submission SLA and joining reminders', async () => {
    mocks.prisma.hireRequisition.findMany.mockResolvedValueOnce([
      {
        id: 'req_1',
        requisitionCode: 'REQ-001',
        positionTitle: 'Backend Developer',
        createdAt: new Date('2026-07-08T00:00:00.000Z')
      }
    ]);
    mocks.prisma.hireInterviewRound.findMany.mockResolvedValueOnce([]);
    mocks.prisma.hireOffer.findMany.mockResolvedValueOnce([]);
    mocks.prisma.hirePrejoining.findMany.mockResolvedValueOnce([
      {
        onboardingCaseId: 'onb_1',
        confirmedJoiningDate: new Date('2026-07-17T00:00:00.000Z'),
        onboardingCase: {
          candidateRequisition: {
            candidate: {
              fullName: 'Rahul Mehta'
            },
            requisition: {
              requisitionCode: 'REQ-001'
            }
          }
        }
      }
    ]);
    mocks.prisma.hireContract.findMany.mockResolvedValueOnce([]);
    mocks.prisma.hireContract.findMany.mockResolvedValueOnce([]);
    mocks.prisma.hireOffboarding.findMany.mockResolvedValueOnce([]);
    mocks.prisma.hireOnboardingCase.findFirst.mockResolvedValue({
      startedByMembershipId: 'hr_1',
      candidateRequisition: {
        ownerMembershipId: 'recruiter_1',
        candidate: {
          ownerMembershipId: 'candidate_owner_1',
          createdByMembershipId: 'candidate_creator_1'
        },
        requisition: {
          createdByMembershipId: 'req_creator_1',
          accountOwnerMembershipId: 'acc_owner_1'
        }
      }
    });

    const result = await runHireNotificationJob(new Date('2026-07-14T00:00:00.000Z'));

    expect(result.summary.firstSubmissionAlerts).toBe(1);
    expect(result.summary.joiningReminders).toBe(1);
    expect(mocks.notifyEvent).toHaveBeenCalledTimes(2);
  });
});
