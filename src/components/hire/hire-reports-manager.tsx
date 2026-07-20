'use client';

import { useEffect, useMemo, useState } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type FunnelSummary = {
  sourced: number;
  screened: number;
  submitted: number;
  interviewing: number;
  selected: number;
  offered: number;
  accepted: number;
  joined: number;
};

type TimeMetrics = {
  avgDaysToScreen: number | null;
  avgDaysToSubmit: number | null;
  avgDaysToOffer: number | null;
  avgDaysToJoin: number | null;
  submissionSlaTargetDays: number;
  submissionSlaMetCount: number;
  submissionSlaMeasuredCount: number;
  submissionSlaMetPercent: number | null;
};

type GroupRow = {
  id: string;
  label: string;
  secondary: string;
  requisitionsCount: number;
  candidatesCount: number;
  funnel: FunnelSummary;
  conversionFromSourcedPercent: {
    screened: number | null;
    submitted: number | null;
    interviewing: number | null;
    selected: number | null;
    offered: number | null;
    accepted: number | null;
    joined: number | null;
  };
  metrics: TimeMetrics;
};

type ReportsResponse = {
  access: {
    scopeMode: 'tenant_wide' | 'finance_wide' | 'hr_wide' | 'account_owned' | 'recruiter_owned' | 'ess_personal' | 'ess_team';
    scopeLabel: string;
    canExportSensitive: boolean;
    visibleSections: {
      pipeline: boolean;
      contracts: boolean;
      finance: boolean;
      requisitionHealth: boolean;
    };
  };
  filters: {
    applied: {
      clientId?: string;
      requisitionId?: string;
      recruiterMembershipId?: string;
      hiringStream?: 'internal' | 'external';
    };
    options: {
      clients: Array<{ id: string; name: string; code: string }>;
      requisitions: Array<{ id: string; requisitionCode: string; positionTitle: string; clientName: string }>;
      recruiters: Array<{ id: string; label: string; email: string }>;
    };
  };
  summary: {
    requisitionsCount: number;
    candidatesCount: number;
    funnel: FunnelSummary;
    metrics: TimeMetrics;
    internalRejectedCount: number;
    externalRejectedCount: number;
  };
  groups: {
    byRequisition: GroupRow[];
    byClient: GroupRow[];
    byRecruiter: GroupRow[];
  };
  analytics: {
    rejectionReasons: Array<{
      key: string;
      label: string;
      category: string | null;
      count: number;
      percent: number | null;
    }>;
    sourceEffectiveness: Array<{
      key: string;
      label: string;
      count: number;
      percent: number | null;
      submittedCount: number;
      joinedCount: number;
    }>;
    recruiterProductivity: Array<{
      id: string;
      label: string;
      email: string;
      sourced: number;
      submitted: number;
      interviewed: number;
      selected: number;
      offered: number;
      joined: number;
      joinedConversionPercent: number | null;
      avgDaysToSubmit: number | null;
      avgDaysToJoin: number | null;
    }>;
  };
  contracts: {
    summary: {
      totalContracts: number;
      activeContracts: number;
      endingIn30Days: number;
      onHoldContracts: number;
      conversionDueIn30Days: number;
    };
    contractBook: Array<{
      id: string;
      placementId: string;
      candidateName: string;
      clientName: string;
      clientCode: string;
      requisitionCode: string;
      positionTitle: string;
      placementType: string;
      payrollRelationship: string;
      contractStatus: string;
      currentTermVersion: number | null;
      termStartDate: string | null;
      termEndDate: string | null;
      daysToTermEnd: number | null;
      monthlyBillingRateInr: string | null;
      monthlyCostInr: string | null;
      conversionEligible: boolean;
      conversionWindowEndDate: string | null;
      conversionWindowDaysRemaining: number | null;
      replacementGuaranteeEndDate: string | null;
    }>;
  };
  finance: {
    summary: {
      feeEventsTotalInr: string;
      invoicedTotalInr: string;
      collectedTotalInr: string;
      outstandingTotalInr: string;
      creditedTotalInr: string;
      aging: {
        currentInr: string;
        days1To30Inr: string;
        days31To60Inr: string;
        days61To90Inr: string;
        days90PlusInr: string;
      };
    };
    byClient: Array<{
      key: string;
      label: string;
      secondary: string;
      feeEventsTotalInr: string;
      invoicedTotalInr: string;
      collectedTotalInr: string;
      outstandingTotalInr: string;
      creditedTotalInr: string;
    }>;
    byModel: Array<{
      key: string;
      label: string;
      secondary: string;
      feeEventsTotalInr: string;
      invoicedTotalInr: string;
      collectedTotalInr: string;
      outstandingTotalInr: string;
      creditedTotalInr: string;
    }>;
  };
  requisitionHealth: {
    summary: {
      total: number;
      onTrack: number;
      atRisk: number;
      stalled: number;
      overdue: number;
      filled: number;
    };
    rows: Array<{
      id: string;
      label: string;
      secondary: string;
      status: string;
      healthStatus: 'on_track' | 'at_risk' | 'stalled' | 'overdue' | 'filled' | 'closed';
      healthReason: string;
      numberOfPositions: number;
      positionsFilled: number;
      openPositionsRemaining: number;
      ageDays: number;
      targetJoiningDate: string | null;
      daysToTarget: number | null;
      sourcedCount: number;
      submittedCount: number;
      interviewingCount: number;
      selectedCount: number;
      offeredCount: number;
      acceptedCount: number;
      joinedCount: number;
    }>;
  };
};

type ReportFilters = {
  clientId: string;
  requisitionId: string;
  recruiterMembershipId: string;
  hiringStream: '' | 'internal' | 'external';
};

const emptyFilters: ReportFilters = {
  clientId: '',
  requisitionId: '',
  recruiterMembershipId: '',
  hiringStream: ''
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Unable to load hire reports';
    throw new Error(message);
  }

  return data as T;
};

const formatMetric = (value: number | null) => (value === null ? '-' : `${String(value)}d`);
const formatPercent = (value: number | null) => (value === null ? '-' : `${String(value)}%`);
const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const formatMoney = (value: string | null) =>
  value === null
    ? '-'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value));

const humanize = (value: string) =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const healthPillClass = (status: ReportsResponse['requisitionHealth']['rows'][number]['healthStatus']) => {
  if (status === 'on_track' || status === 'filled') return 'status-pill-success';
  if (status === 'at_risk' || status === 'stalled') return 'status-pill-warning';
  if (status === 'overdue') return 'status-pill-danger';
  return 'status-pill-neutral';
};

function FunnelFlow({ funnel }: { funnel: FunnelSummary }) {
  const stages = [
    { label: 'Sourced', count: funnel.sourced, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    { label: 'Screened', count: funnel.screened, color: 'bg-blue-50 text-blue-700 border-blue-200' },
    { label: 'Submitted', count: funnel.submitted, color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
    { label: 'Interview', count: funnel.interviewing, color: 'bg-sky-50 text-sky-700 border-sky-200' },
    { label: 'Selected', count: funnel.selected, color: 'bg-teal-50 text-teal-700 border-teal-200' },
    { label: 'Offered', count: funnel.offered, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'Joined', count: funnel.joined, color: 'bg-green-50 text-green-700 border-green-200' }
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-1">
      {stages.map((stage, idx) => (
        <div key={stage.label} className="flex items-center">
          <div
            className={`inline-flex flex-col items-center justify-center rounded-xl border px-2 py-1 text-center transition-all duration-200 hover:scale-105 hover:shadow-sm ${stage.color} min-w-[72px]`}
          >
            <span className="text-[9px] uppercase tracking-wider font-semibold opacity-70">{stage.label}</span>
            <span className="text-sm font-bold mt-0.5">{stage.count}</span>
          </div>
          {idx < stages.length - 1 && (
            <span className="text-slate-300 font-bold px-1 select-none">→</span>
          )}
        </div>
      ))}
    </div>
  );
}

function ConversionBars({ conversion }: { conversion: GroupRow['conversionFromSourcedPercent'] }) {
  const steps = [
    { label: 'Screen', val: conversion.screened },
    { label: 'Submit', val: conversion.submitted },
    { label: 'Offer', val: conversion.offered },
    { label: 'Join', val: conversion.joined }
  ];

  return (
    <div className="space-y-2 py-1 min-w-[110px]">
      {steps.map((step) => {
        const percentVal = step.val !== null ? step.val : 0;
        const colorClass =
          percentVal >= 75
            ? 'bg-emerald-500'
            : percentVal >= 40
              ? 'bg-blue-500'
              : percentVal >= 15
                ? 'bg-amber-500'
                : 'bg-rose-500';

        return (
          <div key={step.label} className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold text-slate-600">
              <span>{step.label}</span>
              <span>{step.val !== null ? `${String(step.val)}%` : '-'}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
                style={{ width: `${String(percentVal)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TimeMetricsView({ metrics }: { metrics: TimeMetrics }) {
  const slaMet = metrics.submissionSlaMetPercent !== null ? metrics.submissionSlaMetPercent : 0;
  const slaColor =
    slaMet >= 80
      ? 'bg-green-50 text-green-700 border-green-200'
      : slaMet >= 50
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';

  return (
    <div className="space-y-2 py-1 min-w-[120px]">
      <div className="grid grid-cols-2 gap-1 text-[10px]">
        <div className="rounded bg-slate-50 border border-slate-100 p-1 text-center">
          <span className="block text-[8px] uppercase tracking-wider font-semibold text-slate-500">Screen</span>
          <span className="font-bold text-slate-800">{formatMetric(metrics.avgDaysToScreen)}</span>
        </div>
        <div className="rounded bg-slate-50 border border-slate-100 p-1 text-center">
          <span className="block text-[8px] uppercase tracking-wider font-semibold text-slate-500">Submit</span>
          <span className="font-bold text-slate-800">{formatMetric(metrics.avgDaysToSubmit)}</span>
        </div>
        <div className="rounded bg-slate-50 border border-slate-100 p-1 text-center">
          <span className="block text-[8px] uppercase tracking-wider font-semibold text-slate-500">Offer</span>
          <span className="font-bold text-slate-800">{formatMetric(metrics.avgDaysToOffer)}</span>
        </div>
        <div className="rounded bg-slate-50 border border-slate-100 p-1 text-center">
          <span className="block text-[8px] uppercase tracking-wider font-semibold text-slate-500">Join</span>
          <span className="font-bold text-slate-800">{formatMetric(metrics.avgDaysToJoin)}</span>
        </div>
      </div>
      {metrics.submissionSlaMeasuredCount > 0 ? (
        <div className={`rounded-xl border p-1.5 text-center ${slaColor}`}>
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span>SLA Met</span>
            <span>{metrics.submissionSlaMetPercent !== null ? `${String(metrics.submissionSlaMetPercent)}%` : '-'}</span>
          </div>
          <p className="mt-0.5 text-[9px] opacity-85">
            {metrics.submissionSlaMetCount} of {metrics.submissionSlaMeasuredCount} met
          </p>
        </div>
      ) : null}
    </div>
  );
}

function GroupTable({
  title,
  description,
  rows
}: {
  title: string;
  description: string;
  rows: GroupRow[];
}) {
  return (
    <SectionCard title={title} description={description}>
      <div className="table-shell overflow-x-auto">
        <div className="table-grid-header lg:grid-cols-[minmax(0,1.5fr)_0.7fr_3fr_1.1fr_1.2fr] !py-2 text-xs">
          <span>Scope</span>
          <span>Volume</span>
          <span>Funnel</span>
          <span>Conversion</span>
          <span>Time metrics</span>
        </div>
        <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100">
          {rows.length === 0 ? (
            <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
              No report rows match the current filters.
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className="table-grid-row items-center lg:grid-cols-[minmax(0,1.5fr)_0.7fr_3fr_1.1fr_1.2fr] !py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{row.label}</p>
                  <p className="mt-0.5 text-[color:var(--text-muted)]">{row.secondary}</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{row.candidatesCount} candidates</p>
                  <p className="mt-0.5 text-[color:var(--text-muted)]">
                    {row.requisitionsCount} requisition{row.requisitionsCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div>
                  <FunnelFlow funnel={row.funnel} />
                </div>
                <div>
                  <ConversionBars conversion={row.conversionFromSourcedPercent} />
                </div>
                <div>
                  <TimeMetricsView metrics={row.metrics} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </SectionCard>
  );
}

export function HireReportsManager({ isEss = false }: { isEss?: boolean }) {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [filters, setFilters] = useState<ReportFilters>(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingSection, setExportingSection] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<string>('overview');

  const loadReports = async (nextFilters: ReportFilters) => {
    setLoading(true);
    setError(null);

    try {
      const query = new URLSearchParams();
      if (nextFilters.clientId) query.set('clientId', nextFilters.clientId);
      if (nextFilters.requisitionId) query.set('requisitionId', nextFilters.requisitionId);
      if (nextFilters.recruiterMembershipId) query.set('recruiterMembershipId', nextFilters.recruiterMembershipId);
      if (nextFilters.hiringStream) query.set('hiringStream', nextFilters.hiringStream);
      if (isEss) query.set('scope', 'ess');

      const response = await requestJson<ReportsResponse>(
        `/api/v1/hire/reports${query.toString() ? `?${query.toString()}` : ''}`
      );
      setData(response);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load hire reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports(filters);
  }, []);

  useEffect(() => {
    if (data) {
      if (data.access.visibleSections.pipeline && !activeTab) {
        setActiveTab('pipeline');
      } else if (data.access.visibleSections.contracts && !activeTab) {
        setActiveTab('contracts');
      } else if (data.access.visibleSections.finance && !activeTab) {
        setActiveTab('finance');
      } else if (data.access.visibleSections.requisitionHealth && !activeTab) {
        setActiveTab('health');
      }
    }
  }, [data]);

  const summaryCards = useMemo(() => {
    if (!data) {
      return [];
    }

    return [
      {
        label: 'Requisitions',
        value: data.summary.requisitionsCount,
        hint: 'Tenant-wide requisitions included in the current report scope.',
        tone: 'brand' as const
      },
      {
        label: 'Candidates',
        value: data.summary.candidatesCount,
        hint: 'Candidate-requisition links currently included in this funnel.',
        tone: 'success' as const
      },
      {
        label: 'Submission SLA',
        value:
          data.summary.metrics.submissionSlaMetPercent === null
            ? '-'
            : `${String(data.summary.metrics.submissionSlaMetPercent)}%`,
        hint: `Profiles submitted within ${String(data.summary.metrics.submissionSlaTargetDays)} days from sourcing.`,
        tone: 'warning' as const
      },
      {
        label: 'Joined',
        value: data.summary.funnel.joined,
        hint: 'Profiles that reached actual joining in the current scope.',
        tone: 'neutral' as const
      },
      {
        label: 'Rejection mix',
        value: `${data.summary.internalRejectedCount} / ${data.summary.externalRejectedCount}`,
        hint: 'Internal vs external rejected candidate paths in this scope.',
        tone: 'brand' as const
      }
    ];
  }, [data]);

  const applyFilters = () => {
    void loadReports(filters);
  };

  const exportSection = async (
    section: 'pipeline' | 'contracts' | 'finance_clients' | 'finance_models' | 'requisition_health'
  ) => {
    setExportingSection(section);
    setError(null);

    try {
      const query = new URLSearchParams();
      if (filters.clientId) query.set('clientId', filters.clientId);
      if (filters.requisitionId) query.set('requisitionId', filters.requisitionId);
      if (filters.recruiterMembershipId) query.set('recruiterMembershipId', filters.recruiterMembershipId);
      if (filters.hiringStream) query.set('hiringStream', filters.hiringStream);
      if (isEss) query.set('scope', 'ess');
      query.set('section', section);

      const response = await fetch(`/api/v1/hire/reports/export?${query.toString()}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(data?.error?.message || 'Unable to export hire report');
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const fileNameMatch = disposition.match(/filename=\"?([^"]+)\"?/i);
      const fileName = fileNameMatch?.[1] || `hire-${section}-report.csv`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Unable to export hire report');
    } finally {
      setExportingSection(null);
    }
  };

  return (
    <div className="space-y-4">
      {data ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          <div>
            <span className="font-semibold text-slate-900">Report scope:</span> {data.access.scopeLabel}
          </div>
          {data.access.canExportSensitive ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
              Export enabled
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
              Scoped view only
            </span>
          )}
        </div>
      ) : null}

      <SectionCard
        label="Filters"
        title="Pipeline & filters"
        description="Configure client, requisition, and recruiter scoping."
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={applyFilters} className="btn-primary !px-3 !py-1 text-xs" disabled={loading}>
              {loading ? 'Loading...' : 'Apply'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters(emptyFilters);
                void loadReports(emptyFilters);
              }}
              className="btn-secondary !px-3 !py-1 text-xs"
              disabled={loading}
            >
              Reset
            </button>
          </div>
        }
      >
        <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs text-slate-700">
            <FormLabel>Client</FormLabel>
            <select
              value={filters.clientId}
              onChange={(event) => setFilters((current) => ({ ...current, clientId: event.target.value }))}
              className="control-input !py-1 text-xs"
            >
              <option value="">All clients</option>
              {data?.filters.options.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name} ({client.code})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-700">
            <FormLabel>Requisition</FormLabel>
            <select
              value={filters.requisitionId}
              onChange={(event) => setFilters((current) => ({ ...current, requisitionId: event.target.value }))}
              className="control-input !py-1 text-xs"
            >
              <option value="">All requisitions</option>
              {data?.filters.options.requisitions.map((requisition) => (
                <option key={requisition.id} value={requisition.id}>
                  {requisition.requisitionCode} / {requisition.positionTitle}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-700">
            <FormLabel>Recruiter</FormLabel>
            <select
              value={filters.recruiterMembershipId}
              onChange={(event) =>
                setFilters((current) => ({ ...current, recruiterMembershipId: event.target.value }))
              }
              className="control-input !py-1 text-xs"
            >
              <option value="">All recruiters</option>
              {data?.filters.options.recruiters.map((recruiter) => (
                <option key={recruiter.id} value={recruiter.id}>
                  {recruiter.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-700">
            <FormLabel>Hiring stream</FormLabel>
            <select
              value={filters.hiringStream}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  hiringStream: event.target.value as ReportFilters['hiringStream']
                }))
              }
              className="control-input !py-1 text-xs"
            >
              <option value="">All streams</option>
              <option value="internal">Internal</option>
              <option value="external">External</option>
            </select>
          </label>
        </div>

        {error ? (
          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
            {error}
          </div>
        ) : null}
      </SectionCard>

      {/* Tabs Selector */}
      {data ? (
        <div className="flex border-b border-slate-200 gap-4 overflow-x-auto whitespace-nowrap scrollbar-none text-xs pb-px">
          {data.access.visibleSections.pipeline && (
            <button
              type="button"
              onClick={() => setActiveTab('pipeline')}
              className={`flex items-center gap-1.5 px-1 py-2 font-semibold border-b-2 transition-all duration-200 ${
                activeTab === 'pipeline'
                  ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-200'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              Recruitment Funnel
            </button>
          )}
          {data.access.visibleSections.contracts && (
            <button
              type="button"
              onClick={() => setActiveTab('contracts')}
              className={`flex items-center gap-1.5 px-1 py-2 font-semibold border-b-2 transition-all duration-200 ${
                activeTab === 'contracts'
                  ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-200'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Contracts Book
            </button>
          )}
          {data.access.visibleSections.finance && (
            <button
              type="button"
              onClick={() => setActiveTab('finance')}
              className={`flex items-center gap-1.5 px-1 py-2 font-semibold border-b-2 transition-all duration-200 ${
                activeTab === 'finance'
                  ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-200'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Finance Operations
            </button>
          )}
          {data.access.visibleSections.requisitionHealth && (
            <button
              type="button"
              onClick={() => setActiveTab('health')}
              className={`flex items-center gap-1.5 px-1 py-2 font-semibold border-b-2 transition-all duration-200 ${
                activeTab === 'health'
                  ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-200'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              Requisition Health
            </button>
          )}
        </div>
      ) : null}

      {/* Tab Contents */}
      {data && activeTab === 'pipeline' && data.access.visibleSections.pipeline && (
        <div className="space-y-4">
          {/* Sub-tabs Selector */}
          <div className="flex bg-slate-100 p-1 rounded-lg gap-1 overflow-x-auto whitespace-nowrap scrollbar-none text-xs w-fit">
            <button
              type="button"
              onClick={() => setSubTab('overview')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-all duration-200 ${
                subTab === 'overview'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
              Overview
            </button>
            <button
              type="button"
              onClick={() => setSubTab('requisition')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-all duration-200 ${
                subTab === 'requisition'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 002 2h2a2 2 0 002-2" />
              </svg>
              By Requisition
            </button>
            <button
              type="button"
              onClick={() => setSubTab('client')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-all duration-200 ${
                subTab === 'client'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              By Client
            </button>
            <button
              type="button"
              onClick={() => setSubTab('recruiter')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-all duration-200 ${
                subTab === 'recruiter'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20H2m5 0v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              By Recruiter
            </button>
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-md transition-all duration-200 ${
                subTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Analytics
            </button>
          </div>

          {subTab === 'overview' && (
            <div className="space-y-4">
              {/* Funnel KPI Cards */}
              {summaryCards.length > 0 ? (
                <section className="grid gap-3 grid-cols-2 xl:grid-cols-5">
                  {summaryCards.map((card) => (
                    <StatCard key={card.label} label={card.label} value={card.value} hint={card.hint} tone={card.tone} />
                  ))}
                </section>
              ) : null}

              {/* Funnel overview totals */}
              <div className="grid gap-3 grid-cols-2 xl:grid-cols-5 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Funnel total</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 text-ellipsis overflow-hidden">
                    {data.summary.funnel.sourced} sourced / {data.summary.funnel.joined} joined
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avg screen</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToScreen)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avg submit</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToSubmit)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avg offer</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToOffer)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avg join</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToJoin)}</p>
                </div>
              </div>
            </div>
          )}

          {subTab === 'requisition' && (
            <GroupTable
              title="By requisition"
              description="Where each requisition stands."
              rows={data.groups.byRequisition ?? []}
            />
          )}

          {subTab === 'client' && (
            <GroupTable
              title="By client"
              description="Delivery by client account."
              rows={data.groups.byClient ?? []}
            />
          )}

          {subTab === 'recruiter' && (
            <div className="grid gap-4 xl:grid-cols-2">
              <GroupTable
                title="By recruiter"
                description="Pipeline speed by recruiter."
                rows={data.groups.byRecruiter ?? []}
              />

              {/* Recruiter productivity */}
              <SectionCard
                title="Recruiter productivity"
                description="Delivery ownership and conversion view."
              >
                <div className="table-shell overflow-x-auto">
                  <div className="table-grid-header lg:grid-cols-[minmax(0,1.25fr)_1fr_0.9fr_1fr] !py-2 text-xs">
                    <span>Recruiter</span>
                    <span>Volume</span>
                    <span>Conversion</span>
                    <span>Speed</span>
                  </div>
                  <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                    {(data.analytics.recruiterProductivity ?? []).length === 0 ? (
                      <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No recruiter productivity yet.</div>
                    ) : (
                      data.analytics.recruiterProductivity.map((row) => (
                        <div key={row.id} className="table-grid-row items-center lg:grid-cols-[minmax(0,1.25fr)_1fr_0.9fr_1fr] !py-2 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">{row.label}</p>
                            <p className="text-[color:var(--text-muted)]">{row.email}</p>
                          </div>
                          <div className="text-[color:var(--text-muted)]">
                            <p>Sourced {row.sourced} · Sub {row.submitted}</p>
                            <p>Int {row.interviewed} · Offered {row.offered}</p>
                            <p>Sel {row.selected} · Joined {row.joined}</p>
                          </div>
                          <div className="text-[color:var(--text-muted)]">
                            <p>Join conversion {formatPercent(row.joinedConversionPercent)}</p>
                          </div>
                          <div className="text-[color:var(--text-muted)]">
                            <p>Avg sub {formatMetric(row.avgDaysToSubmit)}</p>
                            <p>Avg join {formatMetric(row.avgDaysToJoin)}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </SectionCard>
            </div>
          )}

          {subTab === 'analytics' && (
            <div className="grid gap-4 xl:grid-cols-2">
              {/* Rejection analytics */}
              <SectionCard
                title="Rejection analytics"
                description="Rejection reasons breakdown."
                actions={
                  data.access.canExportSensitive ? (
                    <button type="button" className="btn-secondary !px-2 !py-0.5 text-xs" onClick={() => void exportSection('pipeline')} disabled={exportingSection !== null}>
                      {exportingSection === 'pipeline' ? 'Exporting...' : 'Export'}
                    </button>
                  ) : undefined
                }
              >
                <div className="table-shell overflow-x-auto">
                  <div className="table-grid-header lg:grid-cols-[minmax(0,1.5fr)_0.9fr_0.8fr] !py-2 text-xs">
                    <span>Reason</span>
                    <span>Category</span>
                    <span>Share</span>
                  </div>
                  <div className="max-h-[180px] overflow-y-auto divide-y divide-slate-100">
                    {(data.analytics.rejectionReasons ?? []).length === 0 ? (
                      <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No rejection analytics yet.</div>
                    ) : (
                      data.analytics.rejectionReasons.map((row) => (
                        <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.5fr)_0.9fr_0.8fr] !py-2 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">{row.label}</p>
                          </div>
                          <div className="text-[color:var(--text-muted)]">{row.category || '-'}</div>
                          <div className="text-[color:var(--text-muted)]">
                            {row.count} / {formatPercent(row.percent)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </SectionCard>

              {/* Source effectiveness */}
              <SectionCard
                title="Source effectiveness"
                description="Sourcing channel outcomes."
              >
                <div className="table-shell overflow-x-auto">
                  <div className="table-grid-header lg:grid-cols-[minmax(0,1.4fr)_0.85fr_0.8fr_0.8fr] !py-2 text-xs">
                    <span>Source</span>
                    <span>Sourced</span>
                    <span>Submitted</span>
                    <span>Joined</span>
                  </div>
                  <div className="max-h-[180px] overflow-y-auto divide-y divide-slate-100">
                    {(data.analytics.sourceEffectiveness ?? []).length === 0 ? (
                      <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No source analytics yet.</div>
                    ) : (
                      data.analytics.sourceEffectiveness.map((row) => (
                        <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.4fr)_0.85fr_0.8fr_0.8fr] !py-2 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">{row.label}</p>
                          </div>
                          <div className="text-[color:var(--text-muted)]">{row.count}</div>
                          <div className="text-[color:var(--text-muted)]">{row.submittedCount}</div>
                          <div className="text-[color:var(--text-muted)]">
                            {row.joinedCount} / {formatPercent(row.percent)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </SectionCard>
            </div>
          )}
        </div>
      )}

      {data && activeTab === 'contracts' && data.access.visibleSections.contracts && (
        <div className="space-y-4">
          {/* Contracts KPI Cards */}
          <section className="grid gap-3 grid-cols-2 xl:grid-cols-5">
            <StatCard label="Contracts" value={data.contracts.summary.totalContracts ?? 0} hint="Contract placements visible in this scope." tone="neutral" />
            <StatCard label="Active contracts" value={data.contracts.summary.activeContracts ?? 0} hint="Live contracts still in force." tone="success" />
            <StatCard label="Ending in 30d" value={data.contracts.summary.endingIn30Days ?? 0} hint="Contracts nearing current closure." tone="warning" />
            <StatCard label="On hold" value={data.contracts.summary.onHoldContracts ?? 0} hint="Contracts currently paused." tone="neutral" />
            <StatCard label="Conversion due" value={data.contracts.summary.conversionDueIn30Days ?? 0} hint="Conversion window closing in next 30 days." tone="brand" />
          </section>

          {/* Contract book table */}
          <SectionCard
            title="Contract book"
            description="Active and historical contractor placements."
            actions={
              data.access.canExportSensitive ? (
                <button type="button" className="btn-secondary !px-2 !py-0.5 text-xs" onClick={() => void exportSection('contracts')} disabled={exportingSection !== null}>
                  {exportingSection === 'contracts' ? 'Exporting...' : 'Export'}
                </button>
              ) : undefined
            }
          >
            <div className="table-shell overflow-x-auto">
              <div className="table-grid-header lg:grid-cols-[minmax(0,1.5fr)_1fr_0.95fr_1.1fr_1.1fr] !py-2 text-xs">
                <span>Placement</span>
                <span>Commercial</span>
                <span>Term</span>
                <span>Conversion</span>
                <span>Commercials</span>
              </div>
              <div className="max-h-[250px] overflow-y-auto divide-y divide-slate-100">
                {(data.contracts.contractBook ?? []).length === 0 ? (
                  <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No contracts found.</div>
                ) : (
                  data.contracts.contractBook.map((row) => (
                    <div key={row.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.5fr)_1fr_0.95fr_1.1fr_1.1fr] !py-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{row.candidateName}</p>
                        <p className="text-[color:var(--text-muted)]">
                          {row.requisitionCode} / {row.positionTitle}
                        </p>
                        <p className="text-[color:var(--text-muted)]">
                          {row.clientName} ({row.clientCode})
                        </p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>{humanize(row.placementType)}</p>
                        <p>{humanize(row.payrollRelationship)}</p>
                        <p className={row.contractStatus === 'active' ? 'status-pill-success inline-flex' : row.contractStatus === 'on_hold' ? 'status-pill-warning inline-flex' : 'status-pill-neutral inline-flex'}>
                          {humanize(row.contractStatus)}
                        </p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>V{row.currentTermVersion ?? '-'}</p>
                        <p>{formatDate(row.termStartDate)} to {formatDate(row.termEndDate)}</p>
                        <p>{row.daysToTermEnd === null ? 'No end' : `${row.daysToTermEnd}d to end`}</p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>{row.conversionEligible ? 'Eligible' : 'Not eligible'}</p>
                        <p>{formatDate(row.conversionWindowEndDate)}</p>
                        <p>
                          {row.conversionWindowDaysRemaining === null
                            ? 'No window'
                            : `${row.conversionWindowDaysRemaining}d remaining`}
                        </p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>Bill {formatMoney(row.monthlyBillingRateInr)}</p>
                        <p>Cost {formatMoney(row.monthlyCostInr)}</p>
                        <p>Guarantee until {formatDate(row.replacementGuaranteeEndDate)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {data && activeTab === 'finance' && data.access.visibleSections.finance && (
        <div className="space-y-4">
          {/* Finance KPI Cards */}
          <section className="grid gap-3 grid-cols-2 xl:grid-cols-5">
            <StatCard label="Fee value" value={formatMoney(data.finance.summary.feeEventsTotalInr ?? '0')} hint="Fee events generated." tone="brand" />
            <StatCard label="Invoiced" value={formatMoney(data.finance.summary.invoicedTotalInr ?? '0')} hint="Fee value attached to invoice lines." tone="neutral" />
            <StatCard label="Collected" value={formatMoney(data.finance.summary.collectedTotalInr ?? '0')} hint="Payments allocated back." tone="success" />
            <StatCard label="Outstanding" value={formatMoney(data.finance.summary.outstandingTotalInr ?? '0')} hint="Open receivables." tone="warning" />
            <StatCard label="Credits" value={formatMoney(data.finance.summary.creditedTotalInr ?? '0')} hint="Credit-notes allocated." tone="neutral" />
          </section>

          {/* Finance Grids side-by-side */}
          <div className="grid gap-4 xl:grid-cols-2">
            {/* Finance by client */}
            <SectionCard
              title="Finance by client"
              description="Earned, invoiced, collected grouped by client."
              actions={
                data.access.canExportSensitive ? (
                  <button type="button" className="btn-secondary !px-2 !py-0.5 text-xs" onClick={() => void exportSection('finance_clients')} disabled={exportingSection !== null}>
                    {exportingSection === 'finance_clients' ? 'Exporting...' : 'Export'}
                  </button>
                ) : undefined
              }
            >
              <div className="table-shell overflow-x-auto">
                <div className="table-grid-header lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr] !py-2 text-xs">
                  <span>Client</span>
                  <span>Fee</span>
                  <span>Invoiced</span>
                  <span>Collected</span>
                  <span>Outstanding</span>
                  <span>Credits</span>
                </div>
                <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                  {(data.finance.byClient ?? []).length === 0 ? (
                    <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No finance activity.</div>
                  ) : (
                    data.finance.byClient.map((row) => (
                      <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr] !py-2 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{row.label}</p>
                          <p className="text-[color:var(--text-muted)]">{row.secondary}</p>
                        </div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.feeEventsTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.invoicedTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.collectedTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.outstandingTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.creditedTotalInr)}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SectionCard>

            {/* Finance by model */}
            <SectionCard
              title="Finance by model"
              description="Commercial-model revenue view."
              actions={
                data.access.canExportSensitive ? (
                  <button type="button" className="btn-secondary !px-2 !py-0.5 text-xs" onClick={() => void exportSection('finance_models')} disabled={exportingSection !== null}>
                    {exportingSection === 'finance_models' ? 'Exporting...' : 'Export'}
                  </button>
                ) : undefined
              }
            >
              <div className="table-shell overflow-x-auto">
                <div className="table-grid-header lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr] !py-2 text-xs">
                  <span>Model</span>
                  <span>Fee</span>
                  <span>Invoiced</span>
                  <span>Collected</span>
                  <span>Outstanding</span>
                  <span>Credits</span>
                </div>
                <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                  {(data.finance.byModel ?? []).length === 0 ? (
                    <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No model finance data yet.</div>
                  ) : (
                    data.finance.byModel.map((row) => (
                      <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr] !py-2 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{humanize(row.label)}</p>
                          <p className="text-[color:var(--text-muted)]">{row.secondary}</p>
                        </div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.feeEventsTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.invoicedTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.collectedTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.outstandingTotalInr)}</div>
                        <div className="text-[color:var(--text-muted)]">{formatMoney(row.creditedTotalInr)}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Receivables Aging */}
          <SectionCard
            title="Receivables Aging"
            description="Outstanding invoices aging breakdown."
          >
            <div className="grid gap-3 grid-cols-5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Current</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(data.finance.summary.aging.currentInr ?? '0')}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">1-30 days</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(data.finance.summary.aging.days1To30Inr ?? '0')}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">31-60 days</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(data.finance.summary.aging.days31To60Inr ?? '0')}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">61-90 days</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(data.finance.summary.aging.days61To90Inr ?? '0')}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">90+ days</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(data.finance.summary.aging.days90PlusInr ?? '0')}</p>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {data && activeTab === 'health' && data.access.visibleSections.requisitionHealth && (
        <div className="space-y-4">
          {/* Requisition Health KPI Cards */}
          <section className="grid gap-3 grid-cols-2 xl:grid-cols-5">
            <StatCard label="Req total" value={data.requisitionHealth.summary.total ?? 0} hint="Visible requisitions in this report scope." tone="neutral" />
            <StatCard label="On track" value={data.requisitionHealth.summary.onTrack ?? 0} hint="Healthy requisitions with workable timelines." tone="success" />
            <StatCard label="At risk" value={data.requisitionHealth.summary.atRisk ?? 0} hint="Pipeline may be too thin for target." tone="warning" />
            <StatCard label="Stalled" value={data.requisitionHealth.summary.stalled ?? 0} hint="Little or no movement." tone="warning" />
            <StatCard label="Overdue" value={data.requisitionHealth.summary.overdue ?? 0} hint="Target dates have already slipped." tone="brand" />
          </section>

          {/* Requisition health book */}
          <SectionCard
            title="Requisition health"
            description="Readout based on age, target date, pipeline depth, and fill progress."
            actions={
              data.access.canExportSensitive ? (
                <button type="button" className="btn-secondary !px-2 !py-0.5 text-xs" onClick={() => void exportSection('requisition_health')} disabled={exportingSection !== null}>
                  {exportingSection === 'requisition_health' ? 'Exporting...' : 'Export'}
                </button>
              ) : undefined
            }
          >
            <div className="table-shell overflow-x-auto">
              <div className="table-grid-header lg:grid-cols-[minmax(0,1.45fr)_0.9fr_1.2fr_1fr_1.2fr] !py-2 text-xs">
                <span>Requisition</span>
                <span>Status</span>
                <span>Fill progress</span>
                <span>Timeline</span>
                <span>Pipeline signal</span>
              </div>
              <div className="max-h-[250px] overflow-y-auto divide-y divide-slate-100">
                {(data.requisitionHealth.rows ?? []).length === 0 ? (
                  <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">No requisitions in this scope.</div>
                ) : (
                  data.requisitionHealth.rows.map((row) => (
                    <div key={row.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.45fr)_0.9fr_1.2fr_1fr_1.2fr] !py-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{row.label}</p>
                        <p className="text-[color:var(--text-muted)]">{row.secondary}</p>
                        <p className="text-[color:var(--text-muted)] text-[10px]">{row.healthReason}</p>
                      </div>
                      <div className="space-y-1">
                        <span className={healthPillClass(row.healthStatus)}>{humanize(row.healthStatus)}</span>
                        <p className="text-[color:var(--text-muted)]">{humanize(row.status)}</p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>{row.positionsFilled}/{row.numberOfPositions} filled</p>
                        <p>{row.openPositionsRemaining} remaining</p>
                        <p>{row.joinedCount} joined</p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>Age {row.ageDays}d</p>
                        <p>Target {formatDate(row.targetJoiningDate)}</p>
                        <p>{row.daysToTarget === null ? 'No target' : `${row.daysToTarget}d to target`}</p>
                      </div>
                      <div className="space-y-0.5 text-[color:var(--text-muted)]">
                        <p>Source {row.sourcedCount} | Sub {row.submittedCount}</p>
                        <p>Int {row.interviewingCount} | Sel {row.selectedCount}</p>
                        <p>Off {row.offeredCount} | Acc {row.acceptedCount}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
