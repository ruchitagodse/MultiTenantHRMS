import { prisma } from '@/shared/db/prisma';
import type { TenantScopedSession, PlatformAdminSession } from '@/modules/auth-session/types';
import { ensureHireTenantScope } from '@/modules/hire/hire-foundation.service';
import { resolveHireCapabilities } from '@/modules/hire/hire-authorization.service';
import { ForbiddenError } from '@/shared/errors';

type HireContext = TenantScopedSession | PlatformAdminSession;

export const resolveDateRange = (
  range?: string,
  startDateStr?: string,
  endDateStr?: string
): { start: Date | null; end: Date | null } => {
  const now = new Date();
  
  if (range === 'custom') {
    return {
      start: startDateStr ? new Date(startDateStr) : null,
      end: endDateStr ? new Date(endDateStr) : null
    };
  }

  const start = new Date(now);
  const end = new Date(now);

  switch (range) {
    case 'today':
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    case 'this_week': {
      const day = start.getDay();
      start.setDate(start.getDate() - day);
      start.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() + (6 - day));
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
    case 'this_month':
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setMonth(end.getMonth() + 1);
      end.setDate(0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    case 'this_quarter': {
      const quarter = Math.floor(start.getMonth() / 3);
      start.setMonth(quarter * 3);
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setMonth((quarter + 1) * 3);
      end.setDate(0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }
    case 'year':
      start.setMonth(0);
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setMonth(11);
      end.setDate(31);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    default:
      return { start: null, end: null };
  }
};

export const getHireRevenueDashboardSummary = async (
  tenantId: string,
  ctx: HireContext,
  filters: { range?: string; startDate?: string; endDate?: string } = {}
) => {
  ensureHireTenantScope(tenantId, ctx);
  const capabilities = await resolveHireCapabilities(ctx);
  if (!capabilities.canRunHireFinance && !capabilities.isTenantAdmin) {
    throw new ForbiddenError('Access to Revenue Dashboard is denied.');
  }

  const now = new Date();
  
  const dateRange = resolveDateRange(filters.range, filters.startDate, filters.endDate);
  
  const invoiceDateFilter: Record<string, Date> = {};
  const feeEventDateFilter: Record<string, Date> = {};

  if (dateRange.start) {
    invoiceDateFilter.gte = dateRange.start;
    feeEventDateFilter.gte = dateRange.start;
  }
  if (dateRange.end) {
    invoiceDateFilter.lte = dateRange.end;
    feeEventDateFilter.lte = dateRange.end;
  }
  
  // 1. Fetch Invoices and Payments
  const invoices = await prisma.hireInvoice.findMany({
    where: {
      tenantId,
      ...(dateRange.start || dateRange.end ? { invoiceDate: invoiceDateFilter } : {})
    },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          accountOwner: {
            include: {
              user: {
                select: {
                  displayName: true,
                  email: true
                }
              }
            }
          }
        }
      },
      payments: true
    }
  });

  // Calculate top-level stats from invoices
  let grossRevenue = 0;
  let collected = 0;
  let outstanding = 0;
  
  const invoiceStatusSummary = {
    draft: { count: 0, amount: 0 },
    approved: { count: 0, amount: 0 },
    dispatched: { count: 0, amount: 0 },
    partially_paid: { count: 0, amount: 0 },
    paid: { count: 0, amount: 0 },
    overdue: { count: 0, amount: 0 },
    disputed: { count: 0, amount: 0 },
    credit_note_issued: { count: 0, amount: 0 }
  };

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  // Aging Analysis
  const agingAnalysis = {
    current: 0,
    days1To30: 0,
    days31To60: 0,
    days61To90: 0,
    days90Plus: 0
  };

  for (const invoice of invoices) {
    const total = Number(invoice.totalInr);
    const balance = Number(invoice.balanceInr);
    const paidAmount = total - balance;
    const status = invoice.status;

    // Invoice Status Count & Amount
    if (invoiceStatusSummary[status as keyof typeof invoiceStatusSummary]) {
      invoiceStatusSummary[status as keyof typeof invoiceStatusSummary].count += 1;
      invoiceStatusSummary[status as keyof typeof invoiceStatusSummary].amount += total;
    }

    if (status !== 'draft') {
      grossRevenue += total;
      collected += paidAmount;
      
      if (['dispatched', 'partially_paid', 'overdue'].includes(status)) {
        outstanding += balance;
      }

      // Aging
      if (balance > 0) {
        if (invoice.dueDate >= now) {
          agingAnalysis.current += balance;
        } else {
          const diffMs = now.getTime() - invoice.dueDate.getTime();
          const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
          if (diffDays <= 30) agingAnalysis.days1To30 += balance;
          else if (diffDays <= 60) agingAnalysis.days31To60 += balance;
          else if (diffDays <= 90) agingAnalysis.days61To90 += balance;
          else agingAnalysis.days90Plus += balance;
        }
      }
    }
  }

  // 2. Fetch Fee Events (for Revenue Breakdown and Recruiter Slices)
  const feeEvents = await prisma.hireFeeEvent.findMany({
    where: {
      tenantId,
      ...(dateRange.start || dateRange.end ? { createdAt: feeEventDateFilter } : {})
    },
    include: {
      client: { select: { id: true, name: true } },
      placement: {
        include: {
          candidateRequisition: {
            include: {
              owner: {
                include: {
                  user: { select: { id: true, displayName: true, email: true } }
                }
              }
            }
          }
        }
      }
    }
  });

  const revenueBreakdown = {
    commissionPlacement: 0,
    contractMargin: 0,
    conversionFee: 0,
    managementFee: 0,
    otherIncome: 0
  };

  for (const fee of feeEvents) {
    const amount = Number(fee.computedAmountInr);
    if (fee.status !== 'void') {
      if (fee.sourceTrigger === 'joining') {
        revenueBreakdown.commissionPlacement += amount;
      } else if (fee.sourceTrigger === 'billing_cycle') {
        revenueBreakdown.contractMargin += amount;
      } else if (fee.sourceTrigger === 'conversion') {
        revenueBreakdown.conversionFee += amount;
      } else if (fee.sourceTrigger === 'exit') {
        revenueBreakdown.managementFee += amount;
      } else {
        revenueBreakdown.otherIncome += amount;
      }
    }
  }

  // 3. Fetch Active Contracts for margin and renewals
  const contracts = await prisma.hireContract.findMany({
    where: { tenantId },
    include: {
      client: {
        select: {
          id: true,
          name: true,
          accountOwner: {
            include: {
              user: {
                select: {
                  displayName: true,
                  email: true
                }
              }
            }
          }
        }
      },
      employee: { select: { id: true, firstName: true, lastName: true, displayName: true } },
      placement: {
        include: {
          candidateRequisition: {
            include: {
              candidate: { select: { fullName: true } },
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
            }
          }
        }
      }
    }
  });

  let activeContractsCount = 0;
  let netMargin = 0;
  const contractRenewals = [];

  for (const contract of contracts) {
    if (contract.status === 'active') {
      activeContractsCount += 1;
      const billingRate = Number(contract.clientBillingRateMonthlyInr || 0);
      const candidateCost = Number(contract.candidateCostMonthlyInr || 0);
      const overhead = Number(contract.overheadPercent || 0);
      const margin = billingRate - candidateCost;
      const netMarginVal = margin * (1 - overhead / 100);
      netMargin += netMarginVal;

      let renewalDate = null;
      const lastWorkingDay = contract.lastWorkingDay;
      if (lastWorkingDay) {
        renewalDate = lastWorkingDay.toISOString();
      }

      let candidateName = 'Unknown Candidate';
      if (contract.employee) {
        const first = contract.employee.firstName || '';
        const last = contract.employee.lastName || '';
        const combined = `${first} ${last}`.trim();
        if (combined && combined !== 'null null') {
          candidateName = combined;
        } else if (contract.employee.displayName) {
          candidateName = contract.employee.displayName;
        }
      }
      if ((candidateName === 'Unknown Candidate' || candidateName === 'null null' || candidateName === '') && contract.placement?.candidateRequisition?.candidate?.fullName) {
        candidateName = contract.placement.candidateRequisition.candidate.fullName;
      }

      contractRenewals.push({
        id: contract.id,
        candidateName,
        clientName: contract.client.name,
        monthlyMargin: margin,
        renewalDate: renewalDate,
        conversionWindow: contract.conversionEligible ? `${contract.windowDays || 90} days` : 'N/A',
        risk: lastWorkingDay && lastWorkingDay < now ? 'High' : 'Low'
      });
    }
  }

  // 4. Client Performance
  const clientPerformanceMap = new Map();
  for (const invoice of invoices) {
    if (invoice.status === 'draft') continue;
    const clientId = invoice.client.id;
    const clientName = invoice.client.name;
    const total = Number(invoice.totalInr);
    const balance = Number(invoice.balanceInr);
    const collectedVal = total - balance;

    const current = clientPerformanceMap.get(clientId) || {
      clientName,
      revenue: 0,
      collected: 0,
      outstanding: 0,
      activeContracts: 0,
      avgCollectionDays: 0,
      paymentDiffs: []
    };

    current.revenue += total;
    current.collected += collectedVal;
    current.outstanding += balance;

    for (const payment of invoice.payments) {
      const diffMs = payment.paymentDate.getTime() - invoice.invoiceDate.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      current.paymentDiffs.push(diffDays);
    }

    clientPerformanceMap.set(clientId, current);
  }

  // Count active contracts per client
  for (const contract of contracts) {
    if (contract.status === 'active') {
      const clientId = contract.client.id;
      const current = clientPerformanceMap.get(clientId) || {
        clientName: contract.client.name,
        revenue: 0,
        collected: 0,
        outstanding: 0,
        activeContracts: 0,
        avgCollectionDays: 0,
        paymentDiffs: []
      };
      current.activeContracts += 1;
      clientPerformanceMap.set(clientId, current);
    }
  }

  const clientPerformance = Array.from(clientPerformanceMap.values()).map((c) => {
    const avg = c.paymentDiffs.length > 0 
      ? Math.round(c.paymentDiffs.reduce((sum: number, val: number) => sum + val, 0) / c.paymentDiffs.length)
      : 0;
    return {
      clientName: c.clientName,
      revenue: c.revenue,
      collected: c.collected,
      outstanding: c.outstanding,
      activeContracts: c.activeContracts,
      avgCollectionDays: avg
    };
  });

  // 5. Account Manager Performance
  const amPerformanceMap = new Map();
  for (const invoice of invoices) {
    if (invoice.status === 'draft') continue;
    const owner = invoice.client.accountOwner;
    const amName = owner?.user.displayName || owner?.user.email || 'Unassigned';
    const amId = owner?.id || 'unassigned';
    const total = Number(invoice.totalInr);
    const balance = Number(invoice.balanceInr);
    const collectedVal = total - balance;

    const current = amPerformanceMap.get(amId) || {
      name: amName,
      revenue: 0,
      activeClients: new Set(),
      outstanding: 0,
      renewalsCount: 0
    };

    current.revenue += total;
    current.collected += collectedVal;
    current.outstanding += balance;
    current.activeClients.add(invoice.client.id);

    amPerformanceMap.set(amId, current);
  }

  const amPerformance = Array.from(amPerformanceMap.values()).map((am) => ({
    name: am.name,
    revenue: am.revenue,
    activeClients: am.activeClients.size,
    outstanding: am.outstanding,
    renewals: 0
  }));

  // 6. Recruiter Performance & Leaderboard
  const recruiterPerformanceMap = new Map();

  const candidateReqs = await prisma.hireCandidateRequisition.findMany({
    where: {
      tenantId,
      ...(dateRange.start || dateRange.end ? { createdAt: feeEventDateFilter } : {})
    },
    include: {
      owner: { include: { user: { select: { displayName: true, email: true } } } },
      requisition: true,
      placement: true
    }
  });

  for (const req of candidateReqs) {
    const owner = req.owner;
    if (!owner) continue;
    const rId = owner.id;
    const rName = owner.user.displayName || owner.user.email || 'Unassigned';

    const current = recruiterPerformanceMap.get(rId) || {
      name: rName,
      requirements: 0,
      placements: 0,
      activeContractsValue: 0,
      revenueGenerated: 0,
      collected: 0,
      outstanding: 0,
      fillTimes: [],
      sourcedCount: 0
    };

    current.sourcedCount += 1;
    current.requirements += 1;

    if (req.status === 'joined' || req.placement) {
      current.placements += 1;
      
      if (req.placement) {
        const diffMs = req.placement.placementDate.getTime() - req.createdAt.getTime();
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        current.fillTimes.push(diffDays);
      }
    }

    recruiterPerformanceMap.set(rId, current);
  }

  for (const fee of feeEvents) {
    const owner = fee.placement?.candidateRequisition?.owner;
    if (!owner) continue;
    const rId = owner.id;
    const amount = Number(fee.computedAmountInr);

    const current = recruiterPerformanceMap.get(rId);
    if (current) {
      current.revenueGenerated += amount;
      if (fee.status === 'invoiced') {
        current.outstanding += amount;
      } else if (fee.status === 'credited') {
        // Ignored
      } else {
        current.collected += amount;
      }
      recruiterPerformanceMap.set(rId, current);
    }
  }

  for (const contract of contracts) {
    if (contract.status === 'active') {
      const owner = contract.placement?.candidateRequisition?.owner;
      if (!owner) continue;
      const rId = owner.id;
      const billingRate = Number(contract.clientBillingRateMonthlyInr || 0);
      const candidateCost = Number(contract.candidateCostMonthlyInr || 0);
      
      const current = recruiterPerformanceMap.get(rId);
      if (current) {
        current.activeContractsValue += (billingRate - candidateCost);
        recruiterPerformanceMap.set(rId, current);
      }
    }
  }

  const recruiterPerformanceList = Array.from(recruiterPerformanceMap.values()).map((r) => {
    const avgFillTime = r.fillTimes.length > 0
      ? Math.round(r.fillTimes.reduce((sum: number, val: number) => sum + val, 0) / r.fillTimes.length)
      : 0;

    const conversionRate = r.sourcedCount > 0 ? (r.placements / r.sourcedCount) * 100 : 0;
    const collectionEfficiency = r.revenueGenerated > 0 ? (r.collected / r.revenueGenerated) * 100 : 100;

    return {
      name: r.name,
      requirements: r.requirements,
      placements: r.placements,
      activeContractsValue: r.activeContractsValue,
      revenueGenerated: r.revenueGenerated,
      collected: r.collected,
      outstanding: r.outstanding,
      conversionRate,
      avgTimeToFill: avgFillTime,
      collectionEfficiency
    };
  });

  const maxRevenue = Math.max(...recruiterPerformanceList.map(r => r.revenueGenerated), 1);
  const maxPlacements = Math.max(...recruiterPerformanceList.map(r => r.placements), 1);
  const maxContracts = Math.max(...recruiterPerformanceList.map(r => r.activeContractsValue), 1);

  const recruiterPerformance = recruiterPerformanceList.map((r) => {
    const revScore = (r.revenueGenerated / maxRevenue) * 35;
    const placementScore = (r.placements / maxPlacements) * 20;
    const contractScore = (r.activeContractsValue / maxContracts) * 15;
    const convScore = (r.conversionRate / 100) * 10;
    const fillScore = r.avgTimeToFill > 0 ? Math.max(0, 10 - r.avgTimeToFill / 10) : 10;
    const colScore = (r.collectionEfficiency / 100) * 10;

    const score = Math.round(revScore + placementScore + contractScore + convScore + fillScore + colScore);

    return {
      ...r,
      score: Math.min(100, Math.max(0, score))
    };
  }).sort((a, b) => b.score - a.score);

  const rankedRecruiters = recruiterPerformance.map((r, index) => {
    let medal = '';
    if (index === 0) medal = '🥇';
    else if (index === 1) medal = '🥈';
    else if (index === 2) medal = '🥉';
    return {
      ...r,
      rank: medal || `${index + 1}`
    };
  });

  // 7. Revenue Trend (Monthly aggregated values for last 6 months)
  const monthlyMap = new Map();
  for (const invoice of invoices) {
    if (invoice.status === 'draft') continue;
    const date = invoice.invoiceDate;
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

    const current = monthlyMap.get(monthKey) || { revenue: 0, collected: 0, outstanding: 0 };
    const total = Number(invoice.totalInr);
    const balance = Number(invoice.balanceInr);
    current.revenue += total;
    current.collected += (total - balance);
    current.outstanding += balance;

    monthlyMap.set(monthKey, current);
  }

  const revenueTrend = Array.from(monthlyMap.entries())
    .map(([month, val]) => ({
      month,
      revenue: val.revenue,
      collection: val.collected,
      outstanding: val.outstanding,
      growthPercent: 0
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  for (let i = 1; i < revenueTrend.length; i++) {
    const prev = revenueTrend[i - 1].revenue;
    const curr = revenueTrend[i].revenue;
    if (prev > 0) {
      revenueTrend[i].growthPercent = Math.round(((curr - prev) / prev) * 100);
    }
  }

  // 8. Upcoming Revenue Forecast
  const expectedPlacementFees = feeEvents
    .filter(fee => fee.status === 'pending' && fee.sourceTrigger === 'joining')
    .reduce((sum, fee) => sum + Number(fee.computedAmountInr), 0);

  const expectedMonthlyMargin = netMargin;

  const expectedConversionFees = contracts
    .filter(c => c.status === 'active' && c.conversionEligible && c.feeValue)
    .reduce((sum, c) => sum + Number(c.feeValue || 0), 0);

  const projectedTotalRevenue = expectedPlacementFees + expectedMonthlyMargin + expectedConversionFees;

  const forecast = {
    expectedPlacementFees,
    expectedMonthlyMargin,
    expectedConversionFees,
    projectedTotalRevenue
  };

  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  const expectedThisWeek = invoices
    .filter(inv => (inv.status === 'dispatched' || inv.status === 'partially_paid' || inv.status === 'overdue') && inv.dueDate <= sevenDaysFromNow)
    .reduce((sum, inv) => sum + Number(inv.balanceInr), 0);

  const expectedThisMonthVal = invoices
    .filter(inv => (inv.status === 'dispatched' || inv.status === 'partially_paid' || inv.status === 'overdue') && inv.dueDate >= startOfThisMonth && inv.dueDate <= endOfThisMonth)
    .reduce((sum, inv) => sum + Number(inv.balanceInr), 0);

  const waitingApprovalCount = invoices.filter(inv => inv.status === 'draft').length;
  const waitingDispatchCount = invoices.filter(inv => inv.status === 'approved').length;

  const upcomingRevenue = {
    expectedThisWeek,
    expectedThisMonth: expectedThisMonthVal,
    invoicesWaitingApproval: waitingApprovalCount,
    invoicesWaitingDispatch: waitingDispatchCount
  };

  // 9. Operational Alerts
  const alerts = [];
  
  const overdueCount = invoiceStatusSummary.overdue.count;
  if (overdueCount > 0) {
    alerts.push({
      type: 'overdue_payments',
      message: `${overdueCount} payment${overdueCount === 1 ? ' is' : 's are'} overdue.`,
      severity: 'high'
    });
  }

  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const endingContracts = contracts.filter(c => c.status === 'active' && c.lastWorkingDay && c.lastWorkingDay <= thirtyDaysFromNow);
  if (endingContracts.length > 0) {
    alerts.push({
      type: 'contracts_ending',
      message: `${endingContracts.length} contract${endingContracts.length === 1 ? ' is' : 's are'} ending within 30 days.`,
      severity: 'medium'
    });
  }

  const replacementGuarantees = contracts.filter(c => {
    if (c.status !== 'active') return false;
    const start = c.placement?.replacementGuaranteeStartDate || c.createdAt;
    if (!start) return false;
    const days = c.placement?.replacementGuaranteeDays || 90;
    const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    return end >= now && end <= thirtyDaysFromNow;
  });
  if (replacementGuarantees.length > 0) {
    alerts.push({
      type: 'replacement_guarantees',
      message: `${replacementGuarantees.length} replacement guarantee period${replacementGuarantees.length === 1 ? ' is' : 's are'} ending within 30 days.`,
      severity: 'medium'
    });
  }

  const draftInvoicesCount = invoiceStatusSummary.draft.count;
  if (draftInvoicesCount > 0) {
    alerts.push({
      type: 'invoices_awaiting_approval',
      message: `${draftInvoicesCount} invoice${draftInvoicesCount === 1 ? ' is' : 's are'} awaiting approval (draft status).`,
      severity: 'medium'
    });
  }

  const activeClientsCount = new Set(invoices.filter(i => i.status !== 'draft').map(i => i.client.id)).size;

  const guaranteePeriodRunning = contracts.filter(c => {
    if (c.status !== 'active') return false;
    const start = c.placement?.replacementGuaranteeStartDate || c.createdAt;
    if (!start) return false;
    const days = c.placement?.replacementGuaranteeDays || 90;
    const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    return end > now;
  }).length;

  const paymentsPending = invoices.filter(inv => inv.status === 'dispatched' || inv.status === 'partially_paid' || inv.status === 'overdue').length;
  const creditNotes = invoices.filter(inv => inv.status === 'credit_note_issued').length;

  const liveOperations = {
    contractsActive: activeContractsCount,
    contractsEnding30Days: endingContracts.length,
    conversionWindowsOpen: contracts.filter(c => c.status === 'active' && c.conversionEligible).length,
    guaranteePeriodRunning,
    invoicesDraft: invoiceStatusSummary.draft.count,
    invoicesPendingApproval: invoiceStatusSummary.draft.count,
    invoicesDispatched: invoiceStatusSummary.dispatched.count,
    paymentsPending,
    creditNotes,
    replacementGuarantees: guaranteePeriodRunning
  };

  return {
    scoreboard: {
      grossRevenue,
      collected,
      outstanding,
      expectedThisMonth: forecast.projectedTotalRevenue,
      overdue: invoiceStatusSummary.overdue.amount,
      collectionRate: grossRevenue > 0 ? Math.round((collected / grossRevenue) * 100) : 0,
      netMargin,
      activeClients: activeClientsCount,
      activeContracts: activeContractsCount,
      placementsThisMonth: rankedRecruiters.reduce((sum, r) => sum + r.placements, 0)
    },
    revenueBreakdown,
    revenueTrend,
    clientPerformance,
    recruiterLeaderboard: rankedRecruiters,
    accountManagerPerformance: amPerformance,
    invoiceStatus: {
      draft: invoiceStatusSummary.draft.count,
      pendingApproval: invoiceStatusSummary.approved.count,
      readyToDispatch: invoiceStatusSummary.approved.count,
      dispatched: invoiceStatusSummary.dispatched.count,
      partiallyPaid: invoiceStatusSummary.partially_paid.count,
      paid: invoiceStatusSummary.paid.count,
      overdue: invoiceStatusSummary.overdue.count
    },
    agingAnalysis,
    contractRenewals,
    forecast,
    upcomingRevenue,
    liveOperations,
    alerts
  };
};
