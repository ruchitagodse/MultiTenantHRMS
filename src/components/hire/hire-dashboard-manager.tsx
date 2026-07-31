'use client';

import { useEffect, useState, useTransition, useMemo } from 'react';
import Link from 'next/link';
import {
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel,
  StatCard
} from '@/components/ui/workspace-primitives';

type HireDashboardCapabilities = {
  isTenantAdmin: boolean;
  canManageHireClients: boolean;
  canRunHireFinance: boolean;
  canManageHireMasters: boolean;
  canViewHireManagement: boolean;
  canManageHireRecruitment: boolean;
  canManageHireOnboarding: boolean;
  canManageHireContracts: boolean;
};

type UpcomingInterview = {
  id: string;
  candidateName: string;
  positionTitle: string;
  roundTypeName: string;
  scheduledAt: string;
  modeName: string | null;
  modeLinkOrVenue: string | null;
  interviewer: string;
};

type RecentCandidate = {
  id: string;
  candidateName: string;
  email: string;
  positionTitle: string;
  requisitionCode: string;
  status: string;
  recruiter: string;
  updatedAt: string;
};

type RecentActivity = {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  actorName: string;
  createdAt: string;
  metadata: unknown;
};

type PendingApproval = {
  id: string;
  type: 'requisition' | 'offer' | 'document';
  title: string;
  subtitle: string;
  date: string;
  link: string;
};

type UpcomingFollowUp = {
  id: string;
  candidateName: string;
  positionTitle: string;
  roundTypeName: string;
  followUpDate: string;
};

type TodaysWork = {
  overdueRoundsCount: number;
  pendingFeedbackCount: number;
  followUpsCount: number;
  overdueRequisitionsCount: number;
  openRequisitionsCount: number;
};

type PipelineStats = {
  applied: number;
  screening: number;
  technical: number;
  hr: number;
  offer: number;
  hired: number;
};

type DashboardData = {
  pipeline: PipelineStats;
  upcomingInterviews: UpcomingInterview[];
  recentCandidates: RecentCandidate[];
  recentActivities: RecentActivity[];
  pendingApprovals: PendingApproval[];
  upcomingFollowUps: UpcomingFollowUp[];
  financeSummary: {
    pendingInvoicesCount: number;
    dispatchedInvoicesCount: number;
    overdueInvoicesCount: number;
    dueTodayInvoicesCount: number;
    outstandingBalanceInr: string;
    readyToBillCount: number;
  };
  todaysWork: TodaysWork;
};

type ScoreboardStats = {
  grossRevenue: number;
  collected: number;
  outstanding: number;
  expectedThisMonth: number;
  overdue: number;
  collectionRate: number;
  netMargin: number;
  activeClients: number;
  activeContracts: number;
  placementsThisMonth: number;
};

type RevenueBreakdown = {
  commissionPlacement: number;
  contractMargin: number;
  conversionFee: number;
  managementFee: number;
  otherIncome: number;
};

type RevenueTrendPoint = {
  month: string;
  revenue: number;
  collection: number;
  outstanding: number;
  growthPercent: number;
};

type ClientPerformanceRow = {
  clientName: string;
  revenue: number;
  collected: number;
  outstanding: number;
  activeContracts: number;
  avgCollectionDays: number;
};

type RecruiterPerformanceRow = {
  rank: string;
  name: string;
  requirements: number;
  placements: number;
  activeContractsValue: number;
  revenueGenerated: number;
  collected: number;
  outstanding: number;
  conversionRate: number;
  avgTimeToFill: number;
  collectionEfficiency: number;
  score: number;
};

type AccountManagerPerformanceRow = {
  name: string;
  revenue: number;
  activeClients: number;
  outstanding: number;
  renewals: number;
};

type AgingAnalysis = {
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  days90Plus: number;
};

type ContractRenewalRow = {
  id: string;
  candidateName: string;
  clientName: string;
  monthlyMargin: number;
  renewalDate: string | null;
  conversionWindow: string;
  risk: string;
};

type Forecast = {
  expectedPlacementFees: number;
  expectedMonthlyMargin: number;
  expectedConversionFees: number;
  projectedTotalRevenue: number;
};

type RevenueAlert = {
  type: string;
  message: string;
  severity: 'high' | 'medium' | 'low';
};

type RevenueDashboardData = {
  scoreboard: ScoreboardStats;
  revenueBreakdown: RevenueBreakdown;
  revenueTrend: RevenueTrendPoint[];
  clientPerformance: ClientPerformanceRow[];
  recruiterLeaderboard: RecruiterPerformanceRow[];
  accountManagerPerformance: AccountManagerPerformanceRow[];
  invoiceStatus: {
    draft: number;
    pendingApproval: number;
    readyToDispatch: number;
    dispatched: number;
    partiallyPaid: number;
    paid: number;
    overdue: number;
  };
  agingAnalysis: AgingAnalysis;
  contractRenewals: ContractRenewalRow[];
  forecast: Forecast;
  upcomingRevenue: {
    expectedThisWeek: number;
    expectedThisMonth: number;
    invoicesWaitingApproval: number;
    invoicesWaitingDispatch: number;
  };
  liveOperations: {
    contractsActive: number;
    contractsEnding30Days: number;
    conversionWindowsOpen: number;
    guaranteePeriodRunning: number;
    invoicesDraft: number;
    invoicesPendingApproval: number;
    invoicesDispatched: number;
    paymentsPending: number;
    creditNotes: number;
    replacementGuarantees: number;
  };
  alerts: RevenueAlert[];
};

type QuickAction = {
  label: string;
  description: string;
  href: string;
  tone: 'primary' | 'secondary';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const formatTime = (isoString: string) => {
  if (!isoString) return '-';
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatRelativeTime = (isoString: string) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

const formatInr = (value: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(value || '0'));

const formatInrCompact = (value: string | number) => {
  const num = Number(value || 0);
  if (Math.abs(num) >= 10000000) {
    const cr = num / 10000000;
    return `₹${cr % 1 === 0 ? cr : cr.toFixed(1)}Cr`;
  }
  if (Math.abs(num) >= 100000) {
    const lakh = num / 100000;
    return `₹${lakh % 1 === 0 ? lakh : lakh.toFixed(1)}L`;
  }
  return formatInr(num.toString());
};

const formatStatusLabel = (value: string) =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const getInitials = (name: string) => {
  if (!name) return 'C';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0][0].toUpperCase();
};

const getStageTone = (status: string) => {
  const normalized = status.toLowerCase();

  if (normalized === 'hired' || normalized === 'joined') {
    return 'status-pill-success';
  }
  if (normalized === 'offer') {
    return 'status-pill-brand';
  }
  if (
    normalized === 'in_interview' ||
    normalized === 'technical' ||
    normalized === 'submitted_to_client'
  ) {
    return 'status-pill-warning';
  }

  return 'status-pill-neutral';
};

const humanizeActivityType = (eventType: string) =>
  eventType.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

const getQuickActions = (
  capabilities: HireDashboardCapabilities,
  isEss: boolean = true
): QuickAction[] => {
  const prefix = isEss ? '/ess' : '/app';
  return [
    ...(capabilities.canManageHireRecruitment
      ? [
          {
            label: 'Open candidates',
            description: 'Review active profiles and move them forward.',
            href: `${prefix}/hire/candidates`,
            tone: 'primary' as const
          },
          {
            label: 'Manage requisitions',
            description: 'Create or update open role demand.',
            href: `${prefix}/hire/requisitions`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canManageHireClients
      ? [
          {
            label: 'Client pipeline',
            description: 'Track accounts, roles, and delivery expectations.',
            href: `${prefix}/hire/clients`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canManageHireContracts
      ? [
          {
            label: 'Placements',
            description: 'Check joined candidates and contract readiness.',
            href: `${prefix}/hire/placements`,
            tone: 'secondary' as const
          },
          {
            label: 'Contracts',
            description: 'Follow conversions and agreement status.',
            href: `${prefix}/hire/contracts`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canManageHireOnboarding
      ? [
          {
            label: 'Onboarding',
            description: 'Keep document and joining steps on track.',
            href: `${prefix}/hire/onboarding`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canRunHireFinance
      ? [
          {
            label: 'Finance queue',
            description: 'Review invoice and payout dependencies.',
            href: `${prefix}/hire/finance`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canManageHireMasters
      ? [
          {
            label: 'Masters',
            description: 'Maintain lookup data and operating controls.',
            href: `${prefix}/hire/settings/masters`,
            tone: 'secondary' as const
          }
        ]
      : []),
    ...(capabilities.canViewHireManagement
      ? [
          {
            label: 'Reports',
            description: 'Inspect delivery, hiring volume, and trends.',
            href: `${prefix}/hire/reports`,
            tone: 'secondary' as const
          }
        ]
      : [])
  ];
};

function HireDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="surface-panel h-40" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[...Array(4)].map((_, index) => (
          <div key={index} className="kpi-card h-36" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_24rem]">
        <div className="surface-card h-[36rem]" />
        <div className="space-y-6">
          <div className="surface-card h-80" />
          <div className="surface-card h-72" />
        </div>
      </div>
    </div>
  );
}

import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';

export function HireDashboardManager({
  capabilities,
  isEss = true
}: {
  capabilities: HireDashboardCapabilities;
  isEss?: boolean;
}) {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatTime = (isoString: string) => {
    if (!isoString) return '-';
    return formatDisplayDateTime(isoString, '-', tenantDateTimeSettings);
  };

  const formatDate = (value: string | Date | null | undefined) => {
    if (!value) return '--';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecruiter, setSelectedRecruiter] = useState('All');
  const [selectedJob, setSelectedJob] = useState('All');
  const [selectedStage, setSelectedStage] = useState('All');
  const currentDate = useMemo(() => {
    return formatDisplayDate(new Date(), '--', tenantDateTimeSettings);
  }, [tenantDateTimeSettings]);

  const [dashboardTab, setDashboardTab] = useState<'operations' | 'revenue'>('operations');
  const [revenueData, setRevenueData] = useState<RevenueDashboardData | null>(null);
  const [isRevenuePending, startRevenueTransition] = useTransition();

  const [dateRange, setDateRange] = useState<'today' | 'this_week' | 'this_month' | 'this_quarter' | 'year' | 'custom'>('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadDashboardData = () => {
    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<DashboardData>('/api/v1/hire/dashboard');
        setData(response);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load dashboard data'
        );
      }
    });
  };

  const loadRevenueDashboardData = (rangeVal = dateRange, startVal = startDate, endVal = endDate) => {
    setError(null);
    startRevenueTransition(async () => {
      try {
        const queryParams = new URLSearchParams();
        if (rangeVal) queryParams.set('range', rangeVal);
        if (rangeVal === 'custom') {
          if (startVal) queryParams.set('startDate', startVal);
          if (endVal) queryParams.set('endDate', endVal);
        }
        const response = await requestJson<RevenueDashboardData>(
          `/api/v1/hire/dashboard/revenue?${queryParams.toString()}`
        );
        setRevenueData(response);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load revenue dashboard data'
        );
      }
    });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDashboardData();
  }, []);

  useEffect(() => {
    if (dashboardTab === 'revenue') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadRevenueDashboardData(dateRange, startDate, endDate);
    }
  }, [dashboardTab, dateRange, startDate, endDate]);

  if (error) {
    return (
      <div className="space-y-4">
        <div className="feedback-error">{error}</div>
        <button
          type="button"
          onClick={
            dashboardTab === 'revenue'
              ? () => {
                  loadRevenueDashboardData();
                }
              : loadDashboardData
          }
          className="btn-secondary"
        >
          Reload dashboard
        </button>
      </div>
    );
  }

  if (!data || isPending) {
    return <HireDashboardSkeleton />;
  }

  const {
    pipeline,
    upcomingInterviews,
    recentCandidates,
    recentActivities,
    pendingApprovals,
    upcomingFollowUps,
    financeSummary,
    todaysWork
  } = data;

  const recruitersList = ['All', ...Array.from(new Set(recentCandidates.map((item) => item.recruiter)))];
  const jobsList = ['All', ...Array.from(new Set(recentCandidates.map((item) => item.positionTitle)))];
  const stagesList = ['All', 'Applied', 'Screening', 'In Interview', 'Selected', 'Offer', 'Hired'];

  const filteredCandidates = recentCandidates.filter((candidate) => {
    const matchesSearch =
      searchQuery === '' ||
      candidate.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      candidate.positionTitle.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRecruiter =
      selectedRecruiter === 'All' || candidate.recruiter === selectedRecruiter;
    const matchesJob = selectedJob === 'All' || candidate.positionTitle === selectedJob;
    const matchesStage =
      selectedStage === 'All' ||
      candidate.status.toLowerCase() === selectedStage.toLowerCase().replace(/ /g, '_') ||
      (selectedStage === 'In Interview' &&
        (candidate.status === 'in_interview' || candidate.status === 'submitted_to_client'));

    return matchesSearch && matchesRecruiter && matchesJob && matchesStage;
  });

  const filteredInterviews = upcomingInterviews.filter((interview) => {
    const matchesSearch =
      searchQuery === '' ||
      interview.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      interview.positionTitle.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesJob = selectedJob === 'All' || interview.positionTitle === selectedJob;

    return matchesSearch && matchesJob;
  });

  const quickActions = getQuickActions(capabilities, isEss);
  const prefix = isEss ? '/ess' : '/app';
  const pipelineStages = [
    { label: 'Applied', value: pipeline.applied },
    { label: 'Screening', value: pipeline.screening },
    { label: 'Technical', value: pipeline.technical },
    { label: 'HR Final', value: pipeline.hr },
    { label: 'Offer', value: pipeline.offer },
    { label: 'Hired', value: pipeline.hired }
  ];
  const pipelineTotal = pipelineStages.reduce((sum, stage) => sum + stage.value, 0);
  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire workspace"
        title={dashboardTab === 'revenue' ? "Revenue Dashboard" : "Recruitment operations overview"}
        subtitle={dashboardTab === 'revenue' ? `A shared executive scoreboard for gross revenue, net margins, aging collections, and recruiter performance. Snapshot for ${currentDate}.` : `A shared operating view for active hiring demand, interviews, follow-ups, and approvals. Snapshot for ${currentDate}.`}
        actions={
          <>
            <button
              type="button"
              onClick={
                dashboardTab === 'revenue'
                  ? () => {
                      loadRevenueDashboardData();
                    }
                  : loadDashboardData
              }
              className="btn-secondary"
            >
              Refresh
            </button>
            {quickActions[0] ? (
              <Link
                href={quickActions[0].href}
                className={quickActions[0].tone === 'primary' ? 'btn-primary no-underline' : 'btn-secondary no-underline'}
              >
                {quickActions[0].label}
              </Link>
            ) : null}
          </>
        }
      />

      <section className="flex bg-slate-100 p-1 rounded-xl gap-1 overflow-x-auto whitespace-nowrap scrollbar-none text-xs w-fit">
        <button
          type="button"
          onClick={() => {
            setDashboardTab('operations');
          }}
          className={`flex items-center gap-1.5 px-4 py-2 font-semibold rounded-lg transition-all duration-200 ${
            dashboardTab === 'operations'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
          }`}
        >
          Operations Dashboard
        </button>
        {(capabilities.canRunHireFinance || capabilities.isTenantAdmin) && (
          <button
            type="button"
            onClick={() => {
              setDashboardTab('revenue');
            }}
            className={`flex items-center gap-1.5 px-4 py-2 font-semibold rounded-lg transition-all duration-200 ${
              dashboardTab === 'revenue'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
            }`}
          >
            Revenue Dashboard
          </button>
        )}
      </section>

      {dashboardTab === 'revenue' && (isRevenuePending || !revenueData) ? (
        <HireDashboardSkeleton />
      ) : dashboardTab === 'revenue' && revenueData ? (
        <div className="space-y-6">
          {/* Date Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 surface-card rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Date Period:</span>
              <div className="flex bg-slate-100 p-0.5 rounded-lg gap-0.5 text-xs">
                {(['today', 'this_week', 'this_month', 'this_quarter', 'year', 'custom'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setDateRange(r);
                    }}
                    className={`px-3 py-1.5 font-semibold rounded-md transition ${
                      dateRange === r
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r === 'today' && 'Today'}
                    {r === 'this_week' && 'This Week'}
                    {r === 'this_month' && 'This Month'}
                    {r === 'this_quarter' && 'This Quarter'}
                    {r === 'year' && 'Year'}
                    {r === 'custom' && 'Custom'}
                  </button>
                ))}
              </div>
            </div>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600 font-medium">
                  Start:
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                    }}
                    className="control-input py-1 px-2.5 h-8 bg-white border-slate-200"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-600 font-medium">
                  End:
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                    }}
                    className="control-input py-1 px-2.5 h-8 bg-white border-slate-200"
                  />
                </label>
              </div>
            )}
          </div>

          {/* KPI CARDS / SCOREBOARD */}
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Total Revenue"
              value={formatInr(revenueData.scoreboard.grossRevenue.toString())}
              hint="Total invoiced revenue across the workspace"
              tone="brand"
            />
            <StatCard
              label="Collected"
              value={formatInr(revenueData.scoreboard.collected.toString())}
              hint="Realized cash collected from payments"
              tone="success"
            />
            <StatCard
              label="Outstanding"
              value={formatInr(revenueData.scoreboard.outstanding.toString())}
              hint="Open unpaid/partially paid receivables"
              tone="warning"
            />
            <StatCard
              label="Expected Revenue"
              value={formatInr(revenueData.scoreboard.expectedThisMonth.toString())}
              hint="Projected placement fees, margins, and conversions"
              tone="neutral"
            />
            <StatCard
              label="Overdue"
              value={formatInr(revenueData.scoreboard.overdue.toString())}
              hint="Amount of invoices past their due date"
              tone="warning"
            />
            <StatCard
              label="Collection %"
              value={`${revenueData.scoreboard.collectionRate}%`}
              hint="Percentage of total revenue collected"
              tone={revenueData.scoreboard.collectionRate >= 80 ? 'success' : 'warning'}
            />
          </div>

          <SplitPanel
            main={
              <div className="space-y-6">
                {/* ALERTS PANEL */}
                {revenueData.alerts.length > 0 && (
                  <SectionCard
                    label="Alerts"
                    title="Revenue Operations Alerts"
                    description="Real-time warning signs for renewals, overdue collections, and guarantees."
                  >
                    <div className="space-y-3">
                      {revenueData.alerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className={`flex items-center justify-between p-4 rounded-xl border ${
                            alert.severity === 'high'
                              ? 'bg-rose-50 border-rose-200 text-rose-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          <p className="text-sm font-semibold">{alert.message}</p>
                          <span className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${
                            alert.severity === 'high' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {alert.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                )}

                {/* REVENUE TREND (MONTHLY) */}
                <SectionCard
                  label="Trend"
                  title="Monthly Revenue & Collection Trend"
                  description="Analysis of billings (revenue), outstanding, and collections over time."
                >
                  <div className="pt-2">
                    {revenueData.revenueTrend.length === 0 ? (
                      <p className="text-xs text-[color:var(--text-muted)]">No monthly trend data available.</p>
                    ) : (
                      (() => {
                        const maxVal = Math.max(...revenueData.revenueTrend.map(t => Math.max(t.revenue, t.collection, t.outstanding || 0)), 1);

                        // Generate 5 Y-axis labels from maxVal down to 0
                        const yAxisLabels = [
                          formatInrCompact(maxVal),
                          formatInrCompact(maxVal * 0.75),
                          formatInrCompact(maxVal * 0.5),
                          formatInrCompact(maxVal * 0.25),
                          "₹0"
                        ];

                        return (
                          <div className="w-full">
                            {/* Legend at the top left */}
                            <div className="flex flex-wrap gap-5 text-xs font-semibold mb-6 px-2">
                              <div className="flex items-center gap-2">
                                <span className="w-3 h-3 bg-[#00A3E0] rounded-full"></span>
                                <span className="text-slate-700">Income (Billed)</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-3 h-3 bg-[#A0A0A0] rounded-full"></span>
                                <span className="text-slate-700">Outstanding</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-3 h-3 bg-[#10B981] rounded-full"></span>
                                <span className="text-slate-700">Collected</span>
                              </div>
                            </div>

                            <div className="flex items-start w-full gap-4">
                              {/* Y-Axis Labels */}
                              <div className="flex flex-col justify-between h-64 text-[10px] font-bold text-slate-500 w-16 text-right pb-6">
                                {yAxisLabels.map((lbl, idx) => (
                                  <span key={idx}>{lbl}</span>
                                ))}
                              </div>

                              {/* Chart Grid Area */}
                              <div className="flex-1 relative h-64 border-b border-slate-200 pb-6 pr-4">
                                {/* Background Grid Lines */}
                                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
                                  <div className="border-t border-slate-100 w-full h-0"></div>
                                  <div className="border-t border-slate-100 w-full h-0"></div>
                                  <div className="border-t border-slate-100 w-full h-0"></div>
                                  <div className="border-t border-slate-100 w-full h-0"></div>
                                  <div className="w-full h-0"></div>
                                </div>

                                {/* Bars container */}
                                <div className="absolute inset-0 flex items-end justify-between pb-6 px-4 gap-4 h-full">
                                  {revenueData.revenueTrend.map((point) => {
                                    const [year, month] = point.month.split('-');
                                    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                    const monthName = months[parseInt(month, 10) - 1] || month;
                                    const formattedMonth = `${monthName} '${year.slice(2)}`;

                                    const billedHeight = `${(point.revenue / maxVal) * 100}%`;
                                    const outstandingHeight = `${((point.outstanding || 0) / maxVal) * 100}%`;
                                    const collectedHeight = `${(point.collection / maxVal) * 100}%`;

                                    return (
                                      <div key={point.month} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                                        {/* Tooltip on hover */}
                                        <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col items-center bg-slate-800 text-white text-[10px] p-2.5 rounded-lg shadow-lg z-10 w-36 text-center pointer-events-none">
                                          <span className="font-bold border-b border-slate-700 pb-1 mb-1 block w-full text-white">{monthName} 20{year.slice(2)}</span>
                                          <span className="block text-slate-300">Billed: <strong className="text-white">{formatInr(point.revenue.toString())}</strong></span>
                                          <span className="block text-slate-400">Outstanding: <strong className="text-white">{formatInr((point.outstanding || 0).toString())}</strong></span>
                                          <span className="block text-emerald-400">Collected: <strong className="text-white">{formatInr(point.collection.toString())}</strong></span>
                                          {point.growthPercent !== 0 && (
                                            <span className={`block mt-1 font-bold ${point.growthPercent > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                              {point.growthPercent > 0 ? '▲ +' : '▼ '}{point.growthPercent}%
                                            </span>
                                          )}
                                        </div>

                                        {/* Three Vertical Bars */}
                                        <div className="flex items-end gap-1 h-full w-full justify-center">
                                          {/* Billed (Blue) */}
                                          <div
                                            className="w-3.5 bg-[#00A3E0] rounded-t hover:brightness-95 transition-all duration-300 relative group/bar"
                                            style={{ height: billedHeight }}
                                          >
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/bar:block bg-slate-900 text-white text-[9px] px-1.5 py-0.5 rounded shadow whitespace-nowrap z-20">
                                              Billed: {formatInrCompact(point.revenue)}
                                            </div>
                                          </div>
                                          
                                          {/* Outstanding (Grey) */}
                                          <div
                                            className="w-3.5 bg-[#A0A0A0] rounded-t hover:brightness-95 transition-all duration-300 relative group/bar"
                                            style={{ height: outstandingHeight }}
                                          >
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/bar:block bg-slate-900 text-white text-[9px] px-1.5 py-0.5 rounded shadow whitespace-nowrap z-20">
                                              Outstanding: {formatInrCompact(point.outstanding || 0)}
                                            </div>
                                          </div>

                                          {/* Collected (Green) */}
                                          <div
                                            className="w-3.5 bg-[#10B981] rounded-t hover:brightness-95 transition-all duration-300 relative group/bar"
                                            style={{ height: collectedHeight }}
                                          >
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/bar:block bg-slate-900 text-white text-[9px] px-1.5 py-0.5 rounded shadow whitespace-nowrap z-20">
                                              Collected: {formatInrCompact(point.collection)}
                                            </div>
                                          </div>
                                        </div>

                                        {/* Month Label */}
                                        <span className="absolute top-full mt-2 text-xs font-semibold text-slate-600 whitespace-nowrap">{formattedMonth}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </div>
                </SectionCard>

                {/* REVENUE BREAKDOWN & AGING */}
                <div className="grid gap-6 xl:grid-cols-2">
                  <SectionCard
                    label="Commercial Models"
                    title="Revenue by Commercial Model"
                    description="A breakdown of earnings based on client commercial structures."
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-sm font-medium text-[color:var(--text-muted)]">Commission Placement</span>
                        <span className="text-sm font-semibold text-slate-900">{formatInrCompact(revenueData.revenueBreakdown.commissionPlacement)}</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-sm font-medium text-[color:var(--text-muted)]">Contract Margin</span>
                        <span className="text-sm font-semibold text-slate-900">{formatInrCompact(revenueData.revenueBreakdown.contractMargin)}</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-sm font-medium text-[color:var(--text-muted)]">Conversion Fee</span>
                        <span className="text-sm font-semibold text-slate-900">{formatInrCompact(revenueData.revenueBreakdown.conversionFee)}</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-sm font-medium text-[color:var(--text-muted)]">Management Fee</span>
                        <span className="text-sm font-semibold text-slate-900">{formatInrCompact(revenueData.revenueBreakdown.managementFee)}</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-sm font-medium text-[color:var(--text-muted)]">Other Income</span>
                        <span className="text-sm font-semibold text-slate-900">{formatInrCompact(revenueData.revenueBreakdown.otherIncome)}</span>
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard
                    label="Aging Analysis"
                    title="Receivables Aging Buckets"
                    description="Outstanding invoice totals grouped chronologically."
                  >
                    <div className="grid gap-3 grid-cols-2 md:grid-cols-5 text-center">
                      <div className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Current</p>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">{formatInr(revenueData.agingAnalysis.current.toString())}</p>
                      </div>
                      <div className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">1-30 Days</p>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">{formatInr(revenueData.agingAnalysis.days1To30.toString())}</p>
                      </div>
                      <div className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">31-60 Days</p>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">{formatInr(revenueData.agingAnalysis.days31To60.toString())}</p>
                      </div>
                      <div className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">61-90 Days</p>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">{formatInr(revenueData.agingAnalysis.days61To90.toString())}</p>
                      </div>
                      <div className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">90+ Days</p>
                        <p className="mt-1.5 text-sm font-bold text-slate-900">{formatInr(revenueData.agingAnalysis.days90Plus.toString())}</p>
                      </div>
                    </div>
                  </SectionCard>
                </div>

                {/* CLIENT PERFORMANCE */}
                <SectionCard
                  label="Clients"
                  title="Client Performance Ledger"
                  description="Analysis of total billings, receipts, and receivables grouped by client."
                >
                  <div className="table-shell overflow-x-auto">
                    <div className="table-grid-header grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] text-xs">
                      <span>Client Name</span>
                      <span>Revenue</span>
                      <span>Collected</span>
                      <span>Outstanding</span>
                      <span>Active Contracts</span>
                      <span>Avg Collection Days</span>
                    </div>
                    {revenueData.clientPerformance.length === 0 ? (
                      <p className="p-5 text-sm text-[color:var(--text-muted)]">No client performance data.</p>
                    ) : (
                      revenueData.clientPerformance.map((row, idx) => (
                        <div key={idx} className="table-grid-row grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] text-xs">
                          <span className="font-semibold text-slate-900">{row.clientName}</span>
                          <span>{formatInrCompact(row.revenue)}</span>
                          <span className="text-emerald-700 font-semibold">{formatInrCompact(row.collected)}</span>
                          <span className="text-amber-700 font-semibold">{formatInrCompact(row.outstanding)}</span>
                          <span>{row.activeContracts}</span>
                          <span>{row.avgCollectionDays} days</span>
                        </div>
                      ))
                    )}
                  </div>
                </SectionCard>

                {/* RECRUITER LEADERBOARD */}
                <SectionCard
                  label="Recruiters"
                  title="Recruiter Performance Leaderboard"
                  description="Evaluates hiring efficiency, conversions, contract volume, and collection rates."
                >
                  <div className="table-shell overflow-x-auto">
                    <div className="table-grid-header grid-cols-[0.4fr_minmax(0,1.2fr)_0.6fr_0.6fr_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] text-xs">
                      <span>Rank</span>
                      <span>Recruiter</span>
                      <span>Reqs</span>
                      <span>Hires</span>
                      <span>Contracts Value</span>
                      <span>Revenue</span>
                      <span>Conversion</span>
                      <span>Collection %</span>
                      <span>Score</span>
                    </div>
                    {revenueData.recruiterLeaderboard.length === 0 ? (
                      <p className="p-5 text-sm text-[color:var(--text-muted)]">No recruiter performance data.</p>
                    ) : (
                      revenueData.recruiterLeaderboard.map((row, idx) => (
                        <div key={idx} className="table-grid-row grid-cols-1 gap-3 lg:grid-cols-[0.4fr_minmax(0,1.2fr)_0.6fr_0.6fr_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] text-xs">
                          <span className="font-bold text-slate-800 text-center">{row.rank}</span>
                          <span className="font-semibold text-slate-900">{row.name}</span>
                          <span>{row.requirements}</span>
                          <span>{row.placements}</span>
                          <span>{formatInrCompact(row.activeContractsValue)}</span>
                          <span className="font-semibold">{formatInrCompact(row.revenueGenerated)}</span>
                          <span>{Math.round(row.conversionRate)}%</span>
                          <span>{Math.round(row.collectionEfficiency)}%</span>
                          <span className="font-extrabold text-[color:var(--brand-deep)]">{row.score}/100</span>
                        </div>
                      ))
                    )}
                  </div>
                </SectionCard>

                {/* AM PERFORMANCE */}
                <SectionCard
                  label="Account Managers"
                  title="Revenue by Account Manager"
                  description="Tracking revenue outcomes against client owner accounts."
                >
                  <div className="table-shell overflow-x-auto">
                    <div className="table-grid-header grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)] text-xs">
                      <span>Account Manager</span>
                      <span>Revenue Generated</span>
                      <span>Active Clients</span>
                      <span>Outstanding</span>
                    </div>
                    {revenueData.accountManagerPerformance.length === 0 ? (
                      <p className="p-5 text-sm text-[color:var(--text-muted)]">No account manager performance data.</p>
                    ) : (
                      revenueData.accountManagerPerformance.map((row, idx) => (
                        <div key={idx} className="table-grid-row grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)] text-xs">
                          <span className="font-semibold text-slate-900">{row.name}</span>
                          <span className="font-semibold">{formatInrCompact(row.revenue)}</span>
                          <span>{row.activeClients}</span>
                          <span className="text-amber-700">{formatInrCompact(row.outstanding)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </SectionCard>
              </div>
            }
            aside={
              <div className="space-y-6">
                {/* UPCOMING REVENUE */}
                <SectionCard
                  label="Upcoming"
                  title="Upcoming Revenue"
                  description="Expected cash collections and processing queues."
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-xs">
                      <span className="text-slate-600 font-medium">Expected this week</span>
                      <span className="font-bold text-slate-900">{formatInr(revenueData.upcomingRevenue.expectedThisWeek.toString())}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-xs">
                      <span className="text-slate-600 font-medium">Expected this month</span>
                      <span className="font-bold text-slate-900">{formatInr(revenueData.upcomingRevenue.expectedThisMonth.toString())}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-xs">
                      <span className="text-slate-600 font-medium">Invoices waiting approval</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">{revenueData.upcomingRevenue.invoicesWaitingApproval}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 text-xs">
                      <span className="text-slate-600 font-medium">Invoices waiting dispatch</span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold">{revenueData.upcomingRevenue.invoicesWaitingDispatch}</span>
                    </div>
                  </div>
                </SectionCard>

                {/* LIVE OPERATIONAL CARDS */}
                <SectionCard
                  label="Operations"
                  title="Live Operational Cards"
                  description="Real-time volumes of active work-items and financial nodes."
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Contracts Active</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.contractsActive}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Ending 30 Days</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.contractsEnding30Days}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Conversions Open</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.conversionWindowsOpen}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Guarantees Running</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.guaranteePeriodRunning}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Invoices Draft</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.invoicesDraft}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pending Approval</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.invoicesPendingApproval}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Invoices Dispatched</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.invoicesDispatched}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Payments Pending</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.paymentsPending}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Credit Notes</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.creditNotes}</p>
                    </div>
                    <div className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Replacement Guarantees</p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{revenueData.liveOperations.replacementGuarantees}</p>
                    </div>
                  </div>
                </SectionCard>

                {/* QUICK ACTIONS */}
                <SectionCard
                  label="Actions"
                  title="Quick Actions"
                  description="Administrative shortcuts for billing, invoice, and reminder management."
                >
                  <div className="space-y-2.5">
                    <Link
                      href={`${prefix}/hire/finance`}
                      className="btn-primary flex justify-center py-2 text-xs font-bold no-underline"
                    >
                      + Create Invoice
                    </Link>
                    <Link
                      href={`${prefix}/hire/finance`}
                      className="btn-secondary flex justify-center py-2 text-xs font-bold no-underline"
                    >
                      + Record Payment
                    </Link>
                    <Link
                      href={`${prefix}/hire/finance`}
                      className="btn-secondary flex justify-center py-2 text-xs font-bold no-underline"
                    >
                      + Generate Billing
                    </Link>
                    <Link
                      href={`${prefix}/hire/finance`}
                      className="btn-secondary flex justify-center py-2 text-xs font-bold no-underline"
                    >
                      + Send Reminder
                    </Link>
                    <Link
                      href={`${prefix}/hire/finance`}
                      className="btn-secondary flex justify-center py-2 text-xs font-bold no-underline border border-dashed text-center"
                    >
                      View Finance
                    </Link>
                  </div>
                </SectionCard>

                {/* CONTRACT RENEWALS WATCHLIST */}
                <SectionCard
                  label="Contracts"
                  title="Contracts Watchlist"
                  description="Contracts approaching renewals or conversion opportunities."
                >
                  {revenueData.contractRenewals.length === 0 ? (
                    <p className="text-xs text-[color:var(--text-muted)]">No active contracts watchlist.</p>
                  ) : (
                    <div className="space-y-3">
                      {revenueData.contractRenewals.map((item, idx) => (
                        <div key={idx} className="p-3 border border-slate-100 bg-slate-50 rounded-xl text-xs space-y-1">
                          <div className="flex justify-between font-bold">
                            <span className="text-slate-900">{item.candidateName}</span>
                            <span className={item.risk === 'High' ? 'text-rose-600' : 'text-emerald-600'}>{item.risk} Risk</span>
                          </div>
                          <p className="text-slate-500">Client: {item.clientName}</p>
                          <p className="text-slate-500">Margin: {formatInr(item.monthlyMargin.toString())}/mo</p>
                          <p className="text-slate-500">Renewal: {item.renewalDate ? formatDate(item.renewalDate) : 'Continuous'}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            <StatCard
              label="Open requisitions"
              value={todaysWork.openRequisitionsCount}
              hint="Current hiring demand still open across the workspace"
              tone="brand"
            />
            <StatCard
              label="Active candidates"
              value={pipelineTotal}
              hint="Candidates across active hiring stages"
              tone="neutral"
            />
            <StatCard
              label="Interviews today"
              value={upcomingInterviews.length}
              hint="Scheduled conversations and assessments"
              tone="neutral"
            />
            <StatCard
              label="Pending approvals"
              value={pendingApprovals.length}
              hint="Offers, requisitions, and document actions"
              tone={pendingApprovals.length > 0 ? 'warning' : 'success'}
            />
            <StatCard
              label="Ready to bill"
              value={financeSummary.readyToBillCount}
              hint="Pending fee events waiting to become invoices"
              tone={financeSummary.readyToBillCount > 0 ? 'warning' : 'neutral'}
            />
            <StatCard
              label="Outstanding"
              value={formatInr(financeSummary.outstandingBalanceInr)}
              hint={`${financeSummary.overdueInvoicesCount} overdue invoice${financeSummary.overdueInvoicesCount === 1 ? '' : 's'}`}
              tone={financeSummary.overdueInvoicesCount > 0 ? 'warning' : 'brand'}
            />
          </div>

          <SplitPanel
            main={
              <div className="space-y-6">
                <SectionCard
                  label="Pipeline"
                  title="Hiring pipeline"
                  description="A stage-by-stage view of the current recruitment load, paired with search and operational filters for the candidate stream."
                >
                  <div className="space-y-6">
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
                      {pipelineStages.map((stage) => (
                        <div
                          key={stage.label}
                          className="surface-muted flex min-h-28 flex-col justify-between p-4"
                        >
                          <div>
                            <p className="section-label">{stage.label}</p>
                            <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                              {stage.value}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="filter-bar">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Search
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(event) => {
                            setSearchQuery(event.target.value);
                          }}
                          placeholder="Candidate name or position"
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Recruiter
                        <select
                          value={selectedRecruiter}
                          onChange={(event) => {
                            setSelectedRecruiter(event.target.value);
                          }}
                          className="control-input"
                        >
                          {recruitersList.map((recruiter) => (
                            <option key={recruiter} value={recruiter}>
                              {recruiter}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Position
                        <select
                          value={selectedJob}
                          onChange={(event) => {
                            setSelectedJob(event.target.value);
                          }}
                          className="control-input"
                        >
                          {jobsList.map((job) => (
                            <option key={job} value={job}>
                              {job}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Stage
                        <select
                          value={selectedStage}
                          onChange={(event) => {
                            setSelectedStage(event.target.value);
                          }}
                          className="control-input"
                        >
                          {stagesList.map((stage) => (
                            <option key={stage} value={stage}>
                              {stage}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                </SectionCard>

                {capabilities.canRunHireFinance ? (
                  <SectionCard
                    label="Finance"
                    title="Billing and collections summary"
                    description="A compact finance view inside the Hire overview so delivery and revenue stay in the same operating picture."
                    actions={
                      <Link href={`${prefix}/hire/finance`} className="btn-secondary no-underline">
                        Open finance
                      </Link>
                    }
                  >
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      <div className="surface-muted p-4">
                        <p className="section-label">Pending invoices</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {financeSummary.pendingInvoicesCount}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Draft or approved invoices still inside internal finance handling.
                        </p>
                      </div>
                      <div className="surface-muted p-4">
                        <p className="section-label">Dispatched invoices</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {financeSummary.dispatchedInvoicesCount}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Client-facing invoices now in collection or follow-up stage.
                        </p>
                      </div>
                      <div className="surface-muted p-4">
                        <p className="section-label">Outstanding balance</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {formatInr(financeSummary.outstandingBalanceInr)}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Open invoice value across due today, overdue, and partially paid items.
                        </p>
                      </div>
                      <div className="surface-muted p-4">
                        <p className="section-label">Due today</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {financeSummary.dueTodayInvoicesCount}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Invoices that need same-day collection attention.
                        </p>
                      </div>
                      <div className="surface-muted p-4">
                        <p className="section-label">Overdue invoices</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {financeSummary.overdueInvoicesCount}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Items already beyond due date and needing escalation.
                        </p>
                      </div>
                      <div className="surface-muted p-4">
                        <p className="section-label">Ready to bill</p>
                        <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                          {financeSummary.readyToBillCount}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Fee events available for invoice creation from hiring activity.
                        </p>
                      </div>
                    </div>
                  </SectionCard>
                ) : null}

                <SectionCard
                  label="Schedule"
                  title="Upcoming interviews"
                  description="Today and near-term interview activity, scoped by the same candidate and position filters."
                  actions={
                    <span className="status-pill-brand">
                      {filteredInterviews.length} scheduled
                    </span>
                  }
                >
                  {filteredInterviews.length === 0 ? (
                    <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                      No interviews match the current filters.
                    </p>
                  ) : (
                    <div className="table-shell">
                      <div className="table-grid-header grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]">
                        <span>Candidate</span>
                        <span>Role</span>
                        <span>Interviewer</span>
                        <span>Scheduled</span>
                        <span>Action</span>
                      </div>
                      {filteredInterviews.map((interview) => (
                        <div
                          key={interview.id}
                          className="table-grid-row grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--brand-soft)] text-sm font-semibold text-[color:var(--brand-deep)]">
                              {getInitials(interview.candidateName)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {interview.candidateName}
                              </p>
                              <p className="truncate text-xs text-[color:var(--text-muted)]">
                                {interview.roundTypeName}
                              </p>
                            </div>
                          </div>
                          <p className="text-sm text-slate-900">{interview.positionTitle}</p>
                          <p className="text-sm text-[color:var(--text-muted)]">{interview.interviewer}</p>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            {formatTime(interview.scheduledAt)}
                          </p>
                          <div className="flex justify-start lg:justify-end">
                            {interview.modeLinkOrVenue?.startsWith('http') ? (
                              <a
                                href={interview.modeLinkOrVenue}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary no-underline"
                              >
                                Join call
                              </a>
                            ) : (
                              <span className="text-sm text-[color:var(--text-soft)]">
                                {interview.modeName ?? 'No link'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard
                  label="Candidates"
                  title="Recent candidates"
                  description="The most recently updated applications in the current workspace view."
                  actions={
                    <span className="status-pill-neutral">
                      {filteredCandidates.length} visible
                    </span>
                  }
                >
                  {filteredCandidates.length === 0 ? (
                    <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                      No candidates match the current filters.
                    </p>
                  ) : (
                    <div className="table-shell">
                      <div className="table-grid-header grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_auto]">
                        <span>Candidate</span>
                        <span>Role</span>
                        <span>Stage</span>
                        <span>Recruiter</span>
                        <span>Updated</span>
                        <span>Action</span>
                      </div>
                      {filteredCandidates.map((candidate) => (
                        <div
                          key={candidate.id}
                          className="table-grid-row grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_auto]"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                              {getInitials(candidate.candidateName)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {candidate.candidateName}
                              </p>
                              <p className="truncate text-xs text-[color:var(--text-muted)]">
                                {candidate.email}
                              </p>
                            </div>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {candidate.positionTitle}
                            </p>
                            <p className="truncate text-xs text-[color:var(--text-muted)]">
                              {candidate.requisitionCode}
                            </p>
                          </div>
                          <div>
                            <span className={getStageTone(candidate.status)}>
                              {formatStatusLabel(candidate.status)}
                            </span>
                          </div>
                          <p className="text-sm text-[color:var(--text-muted)]">{candidate.recruiter}</p>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            {formatRelativeTime(candidate.updatedAt)}
                          </p>
                          <div className="flex justify-start lg:justify-end">
                            <Link href={`${prefix}/hire/candidates`} className="btn-secondary no-underline">
                              Open
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard
                  label="Activity"
                  title="Recruiter activity feed"
                  description="Recent hiring events across requisitions, candidates, and offer movement."
                >
                  {recentActivities.length === 0 ? (
                    <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                      No recent activity is available yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {recentActivities.map((activity) => (
                        <div
                          key={activity.id}
                          className="surface-muted flex items-start justify-between gap-4 p-4"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {humanizeActivityType(activity.eventType)}
                            </p>
                            <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
                              {activity.actorName} updated {activity.entityType} ({activity.entityId}).
                            </p>
                          </div>
                          <span className="whitespace-nowrap text-xs text-[color:var(--text-soft)]">
                            {formatRelativeTime(activity.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>
            }
            aside={
              <div className="space-y-6 xl:pt-1">
                <div className="xl:sticky xl:top-4 xl:space-y-6">
                  <InfoCard label="Today's work">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span>Overdue rounds</span>
                        <span className="status-pill-danger">{todaysWork.overdueRoundsCount}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>Pending feedback</span>
                        <span className="status-pill-warning">{todaysWork.pendingFeedbackCount}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>Follow-ups</span>
                        <span className="status-pill-brand">{todaysWork.followUpsCount}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span>Overdue requisitions</span>
                        <span className="status-pill-neutral">{todaysWork.overdueRequisitionsCount}</span>
                      </div>
                    </div>
                  </InfoCard>

                  {capabilities.canRunHireFinance ? (
                    <InfoCard label="Finance watchlist">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <span>Outstanding</span>
                          <span className="status-pill-brand">
                            {formatInr(financeSummary.outstandingBalanceInr)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span>Due today</span>
                          <span className="status-pill-warning">
                            {financeSummary.dueTodayInvoicesCount}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span>Overdue</span>
                          <span className="status-pill-danger">
                            {financeSummary.overdueInvoicesCount}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span>Ready to bill</span>
                          <span className="status-pill-neutral">
                            {financeSummary.readyToBillCount}
                          </span>
                        </div>
                      </div>
                    </InfoCard>
                  ) : null}

                  <section className="surface-card p-5">
                    <div className="flex items-center justify-between">
                      <p className="section-label">Quick actions</p>
                      <span className="status-pill-neutral">{quickActions.length}</span>
                    </div>
                    <div className="mt-4 space-y-3">
                      {quickActions.map((action) => (
                        <Link
                          key={action.href}
                          href={action.href}
                          className="surface-muted block p-4 no-underline transition hover:border-[color:var(--brand)]"
                        >
                          <p className="text-sm font-semibold text-slate-900">{action.label}</p>
                          <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
                            {action.description}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>

                  <section className="surface-card p-5">
                    <div className="flex items-center justify-between">
                      <p className="section-label">Pending approvals</p>
                      <span
                        className={
                          pendingApprovals.length > 0 ? 'status-pill-warning' : 'status-pill-success'
                        }
                      >
                        {pendingApprovals.length}
                      </span>
                    </div>
                    {pendingApprovals.length === 0 ? (
                      <p className="mt-4 text-sm leading-7 text-[color:var(--text-muted)]">
                        No approval items are waiting right now.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {pendingApprovals.map((approval) => (
                          <div key={approval.id} className="surface-muted p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="status-pill-neutral">{approval.type}</span>
                                <p className="mt-2 text-sm font-semibold text-slate-900">
                                  {approval.title}
                                </p>
                                <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
                                  {approval.subtitle}
                                </p>
                              </div>
                              <span className="whitespace-nowrap text-xs text-[color:var(--text-soft)]">
                                {formatRelativeTime(approval.date)}
                              </span>
                            </div>
                            <div className="mt-3">
                              <Link href={approval.link} className="btn-secondary no-underline">
                                Review
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="surface-card p-5">
                    <div className="flex items-center justify-between">
                      <p className="section-label">Follow-ups</p>
                      <span className="status-pill-brand">{upcomingFollowUps.length}</span>
                    </div>
                    {upcomingFollowUps.length === 0 ? (
                      <p className="mt-4 text-sm leading-7 text-[color:var(--text-muted)]">
                        No follow-ups are currently scheduled.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {upcomingFollowUps.map((followUp) => (
                          <div key={followUp.id} className="surface-muted p-4">
                            <div className="flex items-start gap-3">
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--accent-soft)] text-sm font-semibold text-[color:var(--accent-deep)]">
                                {getInitials(followUp.candidateName)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-900">
                                  {followUp.candidateName}
                                </p>
                                <p className="truncate text-sm text-[color:var(--text-muted)]">
                                  {followUp.positionTitle}
                                </p>
                                <p className="mt-2 text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                                  {followUp.roundTypeName}
                                </p>
                                <p className="mt-1 text-sm text-slate-900">
                                  {formatTime(followUp.followUpDate)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}
