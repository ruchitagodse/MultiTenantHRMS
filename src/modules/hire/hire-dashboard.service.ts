import { prisma } from '@/shared/db/prisma';
import type {
  PlatformAdminSession,
  TenantScopedSession
} from '@/modules/auth-session/types';
import {
  ensureHireTenantScope,
} from '@/modules/hire/hire-foundation.service';
import { resolveHireCapabilities } from '@/modules/hire/hire-authorization.service';
import { ForbiddenError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

export const getHireDashboardSummary = async (
  tenantId: string,
  ctx: HireContext
) => {
  ensureHireTenantScope(tenantId, ctx);

  const capabilities = await resolveHireCapabilities(ctx);
  if (!capabilities.canAccessHireOperations && !capabilities.isTenantAdmin) {
    throw new ForbiddenError('Access to Hire workspace operations is denied.');
  }

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  // 1. Query counts & aggregate stats (5 items in parallel)
  const [
    candidateGroupCounts,
    overdueRoundsCount,
    pendingFeedbackCount,
    followUpsCount,
    overdueRequisitionsCount,
    openRequisitionsCount
  ] = await Promise.all([
    // Group candidate requisitions by status for the pipeline board
    prisma.hireCandidateRequisition.groupBy({
      by: ['status'],
      where: { tenantId },
      _count: true
    }),
    // Overdue rounds: scheduled rounds in the past
    prisma.hireInterviewRound.count({
      where: {
        tenantId,
        status: 'scheduled',
        scheduledAt: { lt: now }
      }
    }),
    // Pending feedback: interviews in the past with no rating recorded
    prisma.hireInterviewRound.count({
      where: {
        tenantId,
        status: { in: ['scheduled', 'in_progress'] },
        scheduledAt: { lt: now },
        rating: null
      }
    }),
    // Follow-ups in the future
    prisma.hireInterviewRound.count({
      where: {
        tenantId,
        followUpDate: { gte: now }
      }
    }),
    // Requisitions open past their target date
    prisma.hireRequisition.count({
      where: {
        tenantId,
        status: 'open',
        targetJoiningDate: { lt: now }
      }
    }),
    prisma.hireRequisition.count({
      where: {
        tenantId,
        status: 'open'
      }
    })
  ]);

  // 2. Query detailed lists & records (6 items in parallel)
  const [
    upcomingInterviews,
    recentEvents,
    pendingRequisitions,
    pendingOffers,
    submittedDocuments,
    recentCandidates,
    upcomingFollowUps,
    financeInvoices,
    financeEvents
  ] = await Promise.all([
    // Upcoming Interviews
    prisma.hireInterviewRound.findMany({
      where: {
        tenantId,
        status: 'scheduled',
        scheduledAt: { gte: now }
      },
      include: {
        candidateRequisition: {
          include: {
            candidate: {
              select: {
                fullName: true
              }
            },
            requisition: {
              select: {
                requisitionCode: true,
                positionTitle: true
              }
            }
          }
        },
        roundType: {
          select: {
            name: true
          }
        },
        mode: {
          select: {
            mode: true
          }
        },
        scheduledBy: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: { scheduledAt: 'asc' },
      take: 8
    }),
    // Recent Activity Logs
    prisma.hireActivityEvent.findMany({
      where: { tenantId },
      include: {
        actorMembership: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    }),
    // Requisitions pending approval
    prisma.hireRequisition.findMany({
      where: { tenantId, status: 'pending_approval' },
      select: {
        id: true,
        requisitionCode: true,
        positionTitle: true,
        createdAt: true
      },
      take: 5
    }),
    // Approved offers ready to release / Pending approval
    prisma.hireOffer.findMany({
      where: {
        tenantId,
        status: { in: ['approved', 'pending_approval'] }
      },
      select: {
        id: true,
        status: true,
        candidateRequisition: {
          select: {
            candidate: { select: { fullName: true } },
            requisition: { select: { requisitionCode: true, positionTitle: true } }
          }
        },
        createdAt: true
      },
      take: 5
    }),
    // Documents waiting verification
    prisma.hireOnboardingDocument.findMany({
      where: {
        tenantId,
        verificationStatus: { in: ['submitted', 'under_verification'] }
      },
      select: {
        id: true,
        onboardingCase: {
          select: {
            id: true,
            candidateRequisition: {
              select: {
                candidate: { select: { fullName: true } }
              }
            }
          }
        },
        documentType: { select: { name: true } },
        createdAt: true
      },
      take: 5
    }),
    // Recent Candidates
    prisma.hireCandidateRequisition.findMany({
      where: { tenantId },
      include: {
        candidate: {
          select: {
            fullName: true,
            email: true,
            phone: true
          }
        },
        requisition: {
          select: {
            requisitionCode: true,
            positionTitle: true
          }
        },
        owner: {
          include: {
            user: {
              select: {
                displayName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    }),
    // Detailed follow-up list
    prisma.hireInterviewRound.findMany({
      where: {
        tenantId,
        followUpDate: { gte: now }
      },
      include: {
        candidateRequisition: {
          include: {
            candidate: { select: { fullName: true } },
            requisition: { select: { requisitionCode: true, positionTitle: true } }
          }
        },
        roundType: { select: { name: true } }
      },
      orderBy: { followUpDate: 'asc' },
      take: 5
    }),
    prisma.hireInvoice.findMany({
      where: { tenantId },
      select: {
        id: true,
        status: true,
        balanceInr: true,
        dueDate: true
      }
    }),
    prisma.hireFeeEvent.findMany({
      where: { tenantId },
      select: {
        id: true,
        status: true
      }
    })
  ]);

  // Map Pipeline Stage Counts
  const pipeline = {
    applied: 0,
    screening: 0,
    technical: 0,
    hr: 0,
    offer: 0,
    hired: 0
  };

  candidateGroupCounts.forEach((group) => {
    const count = group._count;
    if (group.status === 'sourced') pipeline.applied += count;
    else if (group.status === 'screening') pipeline.screening += count;
    else if (group.status === 'in_interview' || group.status === 'submitted_to_client') pipeline.technical += count;
    else if (group.status === 'selected') pipeline.hr += count;
    else if (group.status === 'offer') pipeline.offer += count;
    else if (group.status === 'joined') pipeline.hired += count;
  });

  // Transform Pending Approvals into a single list
  const pendingApprovals: Array<{
    id: string;
    type: 'requisition' | 'offer' | 'document';
    title: string;
    subtitle: string;
    date: string;
    link: string;
  }> = [];

  const linkPrefix = ctx.role === 'tenant_admin' ? '/app' : '/ess';

  pendingRequisitions.forEach((req) => {
    pendingApprovals.push({
      id: req.id,
      type: 'requisition',
      title: `Requisition ${req.requisitionCode}`,
      subtitle: `Approval required for ${req.positionTitle}`,
      date: req.createdAt.toISOString(),
      link: `${linkPrefix}/hire/requisitions`
    });
  });

  pendingOffers.forEach((offer) => {
    pendingApprovals.push({
      id: offer.id,
      type: 'offer',
      title: `Offer for ${offer.candidateRequisition.candidate.fullName}`,
      subtitle: `Offer ${offer.status === 'approved' ? 'approved (ready to release)' : 'pending approval'} for ${offer.candidateRequisition.requisition.positionTitle}`,
      date: offer.createdAt.toISOString(),
      link: `${linkPrefix}/hire/onboarding`
    });
  });

  submittedDocuments.forEach((doc) => {
    pendingApprovals.push({
      id: doc.id,
      type: 'document',
      title: `Document: ${doc.documentType.name}`,
      subtitle: `Audit upload for ${doc.onboardingCase.candidateRequisition.candidate.fullName}`,
      date: doc.createdAt.toISOString(),
      link: `${linkPrefix}/hire/onboarding`
    });
  });

  // Transform Recent Candidates
  const formattedCandidates = recentCandidates.map((c) => {
    const recruiterName = c.owner?.user.displayName || c.owner?.user.email || 'Unassigned';
    return {
      id: c.id,
      candidateName: c.candidate.fullName,
      email: c.candidate.email,
      positionTitle: c.requisition.positionTitle,
      requisitionCode: c.requisition.requisitionCode,
      status: c.status,
      recruiter: recruiterName,
      updatedAt: c.updatedAt.toISOString()
    };
  });

  // Transform Activity Logs
  const formattedActivities = recentEvents.map((evt) => {
    const actor = evt.actorMembership?.user.displayName || evt.actorMembership?.user.email || 'System';
    return {
      id: evt.id,
      entityType: evt.entityType,
      entityId: evt.entityId,
      eventType: evt.eventType,
      actorName: actor,
      createdAt: evt.createdAt.toISOString(),
      metadata: evt.metadata
    };
  });

  // Transform Upcoming Interviews
  const formattedInterviews = upcomingInterviews.map((i) => {
    const interviewerName = i.scheduledBy?.user.displayName || i.scheduledBy?.user.email || 'Unassigned';
    return {
      id: i.id,
      candidateName: i.candidateRequisition.candidate.fullName,
      positionTitle: i.candidateRequisition.requisition.positionTitle,
      roundTypeName: i.roundType.name,
      scheduledAt: i.scheduledAt ? i.scheduledAt.toISOString() : '',
      modeName: i.mode?.mode || null,
      modeLinkOrVenue: i.modeLinkOrVenue,
      interviewer: interviewerName
    };
  });

  // Transform Follow-ups
  const formattedFollowUps = upcomingFollowUps.map((f) => {
    return {
      id: f.id,
      candidateName: f.candidateRequisition.candidate.fullName,
      positionTitle: f.candidateRequisition.requisition.positionTitle,
      roundTypeName: f.roundType.name,
      followUpDate: f.followUpDate ? f.followUpDate.toISOString() : ''
    };
  });

  const financeSummary = {
    pendingInvoicesCount: 0,
    dispatchedInvoicesCount: 0,
    overdueInvoicesCount: 0,
    dueTodayInvoicesCount: 0,
    outstandingBalanceInr: '0.00',
    readyToBillCount: 0
  };

  for (const invoice of financeInvoices) {
    const balance = Number(invoice.balanceInr.toString());
    financeSummary.outstandingBalanceInr = (
      Number(financeSummary.outstandingBalanceInr) + balance
    ).toFixed(2);

    if (invoice.status === 'draft' || invoice.status === 'approved') {
      financeSummary.pendingInvoicesCount += 1;
    }
    if (invoice.status === 'dispatched' || invoice.status === 'partially_paid') {
      financeSummary.dispatchedInvoicesCount += 1;
    }
    if (invoice.status === 'overdue') {
      financeSummary.overdueInvoicesCount += 1;
    }
    if (invoice.dueDate >= startOfToday && invoice.dueDate < startOfTomorrow && balance > 0) {
      financeSummary.dueTodayInvoicesCount += 1;
    }
  }

  financeSummary.readyToBillCount = financeEvents.filter(
    (event) => event.status === 'pending'
  ).length;

  return {
    pipeline,
    upcomingInterviews: formattedInterviews,
    recentCandidates: formattedCandidates,
    recentActivities: formattedActivities,
    pendingApprovals,
    upcomingFollowUps: formattedFollowUps,
    financeSummary,
    todaysWork: {
      overdueRoundsCount,
      pendingFeedbackCount,
      followUpsCount,
      overdueRequisitionsCount,
      openRequisitionsCount
    }
  };
};
