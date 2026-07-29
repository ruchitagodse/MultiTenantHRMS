import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const tenant = await prisma.tenant.findUnique({
    where: { subdomain: 'karuyaki' }
  });
  if (!tenant) {
    console.error('Tenant karuyaki not found');
    return;
  }
  console.log('Found tenant ID:', tenant.id);

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  const [
    candidateGroupCounts,
    overdueRoundsCount,
    pendingFeedbackCount,
    followUpsCount,
    overdueRequisitionsCount,
    openRequisitionsCount
  ] = await Promise.all([
    prisma.hireCandidateRequisition.groupBy({
      by: ['status'],
      where: { tenantId: tenant.id },
      _count: true
    }),
    prisma.hireInterviewRound.count({
      where: {
        tenantId: tenant.id,
        status: 'scheduled',
        scheduledAt: { lt: now }
      }
    }),
    prisma.hireInterviewRound.count({
      where: {
        tenantId: tenant.id,
        status: { in: ['scheduled', 'in_progress'] },
        scheduledAt: { lt: now },
        rating: null
      }
    }),
    prisma.hireInterviewRound.count({
      where: {
        tenantId: tenant.id,
        followUpDate: { gte: now }
      }
    }),
    prisma.hireRequisition.count({
      where: {
        tenantId: tenant.id,
        status: 'open',
        targetJoiningDate: { lt: now }
      }
    }),
    prisma.hireRequisition.count({
      where: {
        tenantId: tenant.id,
        status: 'open'
      }
    })
  ]);

  const [
    upcomingInterviews,
    pendingRequisitions,
    pendingOffers,
    submittedDocuments,
    recentCandidates,
    financeInvoices,
    financeEvents
  ] = await Promise.all([
    prisma.hireInterviewRound.findMany({
      where: {
        tenantId: tenant.id,
        status: 'scheduled',
        scheduledAt: { gte: now }
      },
      include: {
        candidateRequisition: {
          include: {
            candidate: { select: { fullName: true } },
            requisition: { select: { requisitionCode: true, positionTitle: true } }
          }
        },
        roundType: { select: { name: true } },
        mode: { select: { mode: true } }
      },
      orderBy: { scheduledAt: 'asc' },
      take: 8
    }),
    prisma.hireRequisition.findMany({
      where: { tenantId: tenant.id, status: 'pending_approval' },
      select: {
        id: true,
        requisitionCode: true,
        positionTitle: true,
        createdAt: true
      },
      take: 5
    }),
    prisma.hireOffer.findMany({
      where: {
        tenantId: tenant.id,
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
    prisma.hireOnboardingDocument.findMany({
      where: {
        tenantId: tenant.id,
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
    prisma.hireCandidateRequisition.findMany({
      where: { tenantId: tenant.id },
      include: {
        candidate: { select: { fullName: true, email: true } },
        requisition: { select: { requisitionCode: true, positionTitle: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 8
    }),
    prisma.hireInvoice.findMany({
      where: { tenantId: tenant.id },
      select: {
        id: true,
        status: true,
        balanceInr: true,
        dueDate: true
      }
    }),
    prisma.hireFeeEvent.findMany({
      where: { tenantId: tenant.id },
      select: {
        id: true,
        status: true
      }
    })
  ]);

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

  const financeSummary = {
    pendingInvoicesCount: 0,
    dispatchedInvoicesCount: 0,
    overdueInvoicesCount: 0,
    dueTodayInvoicesCount: 0,
    outstandingBalanceInr: 0,
    readyToBillCount: 0
  };

  for (const invoice of financeInvoices) {
    const balance = Number(invoice.balanceInr.toString());
    financeSummary.outstandingBalanceInr += balance;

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

  console.log('SUMMARY DATA:');
  console.log(JSON.stringify({
    pipeline,
    openRequisitionsCount,
    overdueRoundsCount,
    pendingFeedbackCount,
    followUpsCount,
    upcomingInterviews: upcomingInterviews.map(i => ({
      candidate: i.candidateRequisition.candidate.fullName,
      role: i.candidateRequisition.requisition.positionTitle,
      round: i.roundType.name,
      scheduledAt: i.scheduledAt
    })),
    pendingRequisitions,
    pendingOffers,
    submittedDocuments,
    recentCandidates: recentCandidates.map(c => ({
      name: c.candidate.fullName,
      role: c.requisition.positionTitle,
      status: c.status
    })),
    financeSummary
  }, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
