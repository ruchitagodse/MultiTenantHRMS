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
    scopeMode: 'tenant_wide' | 'finance_wide' | 'hr_wide' | 'account_owned' | 'recruiter_owned';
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
        <div className="table-grid-header lg:grid-cols-[minmax(0,1.45fr)_0.85fr_1.45fr_1.1fr_1fr]">
          <span>Scope</span>
          <span>Volume</span>
          <span>Funnel</span>
          <span>Conversion</span>
          <span>Time metrics</span>
        </div>
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
            No report rows match the current filters.
          </div>
        ) : (
          rows.map((row) => (
            <div
              key={row.id}
              className="table-grid-row items-start lg:grid-cols-[minmax(0,1.45fr)_0.85fr_1.45fr_1.1fr_1fr]"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">{row.secondary}</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{row.candidatesCount} candidates</p>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  {row.requisitionsCount} requisition{row.requisitionsCount === 1 ? '' : 's'}
                </p>
              </div>
              <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                <p>Sourced {row.funnel.sourced} · Screened {row.funnel.screened}</p>
                <p>Submitted {row.funnel.submitted} · Interview {row.funnel.interviewing}</p>
                <p>Selected {row.funnel.selected} · Offered {row.funnel.offered}</p>
                <p>Accepted {row.funnel.accepted} · Joined {row.funnel.joined}</p>
              </div>
              <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                <p>Screen {formatPercent(row.conversionFromSourcedPercent.screened)}</p>
                <p>Submit {formatPercent(row.conversionFromSourcedPercent.submitted)}</p>
                <p>Offer {formatPercent(row.conversionFromSourcedPercent.offered)}</p>
                <p>Join {formatPercent(row.conversionFromSourcedPercent.joined)}</p>
              </div>
              <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                <p>Screen {formatMetric(row.metrics.avgDaysToScreen)}</p>
                <p>Submit {formatMetric(row.metrics.avgDaysToSubmit)}</p>
                <p>Offer {formatMetric(row.metrics.avgDaysToOffer)}</p>
                <p>Join {formatMetric(row.metrics.avgDaysToJoin)}</p>
                <p>
                  SLA met {row.metrics.submissionSlaMetCount}/{row.metrics.submissionSlaMeasuredCount}
                  {' · '}
                  {formatPercent(row.metrics.submissionSlaMetPercent)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}

export function HireReportsManager() {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [filters, setFilters] = useState<ReportFilters>(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingSection, setExportingSection] = useState<string | null>(null);

  const loadReports = async (nextFilters: ReportFilters) => {
    setLoading(true);
    setError(null);

    try {
      const query = new URLSearchParams();
      if (nextFilters.clientId) query.set('clientId', nextFilters.clientId);
      if (nextFilters.requisitionId) query.set('requisitionId', nextFilters.requisitionId);
      if (nextFilters.recruiterMembershipId) query.set('recruiterMembershipId', nextFilters.recruiterMembershipId);
      if (nextFilters.hiringStream) query.set('hiringStream', nextFilters.hiringStream);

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
    <div className="space-y-6">
      {data ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Report scope:</span> {data.access.scopeLabel}
          {data.access.canExportSensitive ? (
            <span className="ml-3 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              Export enabled
            </span>
          ) : (
            <span className="ml-3 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              Scoped view only
            </span>
          )}
        </div>
      ) : null}

      {summaryCards.length > 0 ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => (
            <StatCard key={card.label} label={card.label} value={card.value} hint={card.hint} tone={card.tone} />
          ))}
        </section>
      ) : null}

      <SectionCard
        label="Reports"
        title="Pipeline & time metrics"
        description="Track funnel movement and execution speed by requisition, client, and recruiter using the live Hire pipeline."
        actions={
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={applyFilters} className="btn-primary" disabled={loading}>
              {loading ? 'Loading...' : 'Apply filters'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters(emptyFilters);
                void loadReports(emptyFilters);
              }}
              className="btn-secondary"
              disabled={loading}
            >
              Reset
            </button>
          </div>
        }
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-2 text-sm text-slate-700">
            <FormLabel>Client</FormLabel>
            <select
              value={filters.clientId}
              onChange={(event) => setFilters((current) => ({ ...current, clientId: event.target.value }))}
              className="control-input"
            >
              <option value="">All clients</option>
              {data?.filters.options.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name} ({client.code})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm text-slate-700">
            <FormLabel>Requisition</FormLabel>
            <select
              value={filters.requisitionId}
              onChange={(event) => setFilters((current) => ({ ...current, requisitionId: event.target.value }))}
              className="control-input"
            >
              <option value="">All requisitions</option>
              {data?.filters.options.requisitions.map((requisition) => (
                <option key={requisition.id} value={requisition.id}>
                  {requisition.requisitionCode} / {requisition.positionTitle}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm text-slate-700">
            <FormLabel>Recruiter</FormLabel>
            <select
              value={filters.recruiterMembershipId}
              onChange={(event) =>
                setFilters((current) => ({ ...current, recruiterMembershipId: event.target.value }))
              }
              className="control-input"
            >
              <option value="">All recruiters</option>
              {data?.filters.options.recruiters.map((recruiter) => (
                <option key={recruiter.id} value={recruiter.id}>
                  {recruiter.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm text-slate-700">
            <FormLabel>Hiring stream</FormLabel>
            <select
              value={filters.hiringStream}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  hiringStream: event.target.value as ReportFilters['hiringStream']
                }))
              }
              className="control-input"
            >
              <option value="">All streams</option>
              <option value="internal">Internal</option>
              <option value="external">External</option>
            </select>
          </label>
        </div>

        {error ? (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {data ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Funnel total</p>
              <p className="mt-3 text-lg font-semibold text-slate-900">
                {data.summary.funnel.sourced} sourced / {data.summary.funnel.joined} joined
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Avg screen</p>
              <p className="mt-3 text-lg font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToScreen)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Avg submit</p>
              <p className="mt-3 text-lg font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToSubmit)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Avg offer</p>
              <p className="mt-3 text-lg font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToOffer)}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Avg join</p>
              <p className="mt-3 text-lg font-semibold text-slate-900">{formatMetric(data.summary.metrics.avgDaysToJoin)}</p>
            </div>
          </div>
        ) : null}
      </SectionCard>

      {data?.access.visibleSections.pipeline ? (
        <>
          <GroupTable
            title="By requisition"
            description="Where each requisition stands from sourcing through joining."
            rows={data?.groups.byRequisition ?? []}
          />
          <GroupTable
            title="By client"
            description="How delivery is moving across client accounts."
            rows={data?.groups.byClient ?? []}
          />
          <GroupTable
            title="By recruiter"
            description="Current pipeline ownership and execution speed by recruiter."
            rows={data?.groups.byRecruiter ?? []}
          />
        </>
      ) : null}

      {data?.access.visibleSections.pipeline ? (
      <SectionCard
        title="Rejection analytics"
        description="Structured rejection breakdown from screenings and interview outcomes."
        actions={
          data.access.canExportSensitive ? (
            <button type="button" className="btn-secondary" onClick={() => void exportSection('pipeline')} disabled={exportingSection !== null}>
              {exportingSection === 'pipeline' ? 'Exporting...' : 'Export CSV'}
            </button>
          ) : undefined
        }
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.5fr)_0.9fr_0.8fr]">
            <span>Reason</span>
            <span>Category</span>
            <span>Share</span>
          </div>
          {(data?.analytics.rejectionReasons ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No rejection analytics available yet.</div>
          ) : (
            data?.analytics.rejectionReasons.map((row) => (
              <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.5fr)_0.9fr_0.8fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">{row.category || '-'}</div>
                <div className="text-sm text-[color:var(--text-muted)]">
                  {row.count} / {formatPercent(row.percent)}
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.pipeline ? (
      <SectionCard
        title="Source effectiveness"
        description="Which sourcing channels are actually producing submissions and joins."
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.4fr)_0.85fr_0.8fr_0.8fr]">
            <span>Source</span>
            <span>Sourced</span>
            <span>Submitted</span>
            <span>Joined</span>
          </div>
          {(data?.analytics.sourceEffectiveness ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No source-channel analytics available yet.</div>
          ) : (
            data?.analytics.sourceEffectiveness.map((row) => (
              <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.4fr)_0.85fr_0.8fr_0.8fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">{row.count}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{row.submittedCount}</div>
                <div className="text-sm text-[color:var(--text-muted)]">
                  {row.joinedCount} / {formatPercent(row.percent)}
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.pipeline ? (
      <SectionCard
        title="Recruiter productivity"
        description="Delivery ownership view across sourcing, submissions, joins, and speed."
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.25fr)_1fr_0.9fr_1fr]">
            <span>Recruiter</span>
            <span>Volume</span>
            <span>Conversion</span>
            <span>Speed</span>
          </div>
          {(data?.analytics.recruiterProductivity ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No recruiter-owned analytics available yet.</div>
          ) : (
            data?.analytics.recruiterProductivity.map((row) => (
              <div key={row.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.25fr)_1fr_0.9fr_1fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.email}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Sourced {row.sourced} · Submitted {row.submitted}</p>
                  <p>Interviewed {row.interviewed} · Offered {row.offered}</p>
                  <p>Selected {row.selected} · Joined {row.joined}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Join conversion {formatPercent(row.joinedConversionPercent)}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Avg submit {formatMetric(row.avgDaysToSubmit)}</p>
                  <p>Avg join {formatMetric(row.avgDaysToJoin)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.contracts ? (
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Contracts" value={data?.contracts.summary.totalContracts ?? 0} hint="Contract placements currently visible in this scope." tone="neutral" />
        <StatCard label="Active contracts" value={data?.contracts.summary.activeContracts ?? 0} hint="Live contracts still in force." tone="success" />
        <StatCard label="Ending in 30d" value={data?.contracts.summary.endingIn30Days ?? 0} hint="Contracts nearing current-term closure." tone="warning" />
        <StatCard label="On hold" value={data?.contracts.summary.onHoldContracts ?? 0} hint="Contracts currently paused operationally." tone="neutral" />
        <StatCard label="Conversion due" value={data?.contracts.summary.conversionDueIn30Days ?? 0} hint="Conversion-eligible contracts with windows closing in the next 30 days." tone="brand" />
      </section>
      ) : null}

      {data?.access.visibleSections.contracts ? (
      <SectionCard
        title="Contract book"
        description="Active and historical contractor placements with term, conversion, and guarantee visibility."
        actions={
          data.access.canExportSensitive ? (
            <button type="button" className="btn-secondary" onClick={() => void exportSection('contracts')} disabled={exportingSection !== null}>
              {exportingSection === 'contracts' ? 'Exporting...' : 'Export CSV'}
            </button>
          ) : undefined
        }
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.5fr)_1fr_0.95fr_1.1fr_1.1fr]">
            <span>Placement</span>
            <span>Commercial</span>
            <span>Term</span>
            <span>Conversion</span>
            <span>Commercials</span>
          </div>
          {(data?.contracts.contractBook ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No contracts found in this scope.</div>
          ) : (
            data?.contracts.contractBook.map((row) => (
              <div key={row.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.5fr)_1fr_0.95fr_1.1fr_1.1fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.candidateName}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {row.requisitionCode} / {row.positionTitle}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {row.clientName} ({row.clientCode})
                  </p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>{humanize(row.placementType)}</p>
                  <p>{humanize(row.payrollRelationship)}</p>
                  <p className={row.contractStatus === 'active' ? 'status-pill-success inline-flex' : row.contractStatus === 'on_hold' ? 'status-pill-warning inline-flex' : 'status-pill-neutral inline-flex'}>
                    {humanize(row.contractStatus)}
                  </p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>V{row.currentTermVersion ?? '-'}</p>
                  <p>{formatDate(row.termStartDate)} to {formatDate(row.termEndDate)}</p>
                  <p>{row.daysToTermEnd === null ? 'No end date' : `${row.daysToTermEnd}d to end`}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>{row.conversionEligible ? 'Eligible' : 'Not eligible'}</p>
                  <p>{formatDate(row.conversionWindowEndDate)}</p>
                  <p>
                    {row.conversionWindowDaysRemaining === null
                      ? 'Window not set'
                      : `${row.conversionWindowDaysRemaining}d remaining`}
                  </p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Bill {formatMoney(row.monthlyBillingRateInr)}</p>
                  <p>Cost {formatMoney(row.monthlyCostInr)}</p>
                  <p>Guarantee until {formatDate(row.replacementGuaranteeEndDate)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.finance ? (
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Fee value" value={formatMoney(data?.finance.summary.feeEventsTotalInr ?? '0')} hint="All fee events generated in this scope." tone="brand" />
        <StatCard label="Invoiced" value={formatMoney(data?.finance.summary.invoicedTotalInr ?? '0')} hint="Fee value already attached to invoice lines." tone="neutral" />
        <StatCard label="Collected" value={formatMoney(data?.finance.summary.collectedTotalInr ?? '0')} hint="Payments allocated back across invoice lines in scope." tone="success" />
        <StatCard label="Outstanding" value={formatMoney(data?.finance.summary.outstandingTotalInr ?? '0')} hint="Open receivables still not settled." tone="warning" />
        <StatCard label="Credits" value={formatMoney(data?.finance.summary.creditedTotalInr ?? '0')} hint="Credit-note value allocated in this scope." tone="neutral" />
      </section>
      ) : null}

      {data?.access.visibleSections.finance ? (
      <SectionCard
        title="Finance by client"
        description="Earned, invoiced, collected, and outstanding values grouped by client."
        actions={
          data.access.canExportSensitive ? (
            <button type="button" className="btn-secondary" onClick={() => void exportSection('finance_clients')} disabled={exportingSection !== null}>
              {exportingSection === 'finance_clients' ? 'Exporting...' : 'Export CSV'}
            </button>
          ) : undefined
        }
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr]">
            <span>Client</span>
            <span>Fee value</span>
            <span>Invoiced</span>
            <span>Collected</span>
            <span>Outstanding</span>
            <span>Credits</span>
          </div>
          {(data?.finance.byClient ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No finance activity found in this scope.</div>
          ) : (
            data?.finance.byClient.map((row) => (
              <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.secondary}</p>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.feeEventsTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.invoicedTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.collectedTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.outstandingTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.creditedTotalInr)}</div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.finance ? (
      <SectionCard
        title="Finance by model"
        description="Commercial-model revenue view across fee events, invoices, and collections."
        actions={
          data.access.canExportSensitive ? (
            <button type="button" className="btn-secondary" onClick={() => void exportSection('finance_models')} disabled={exportingSection !== null}>
              {exportingSection === 'finance_models' ? 'Exporting...' : 'Export CSV'}
            </button>
          ) : undefined
        }
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr]">
            <span>Model</span>
            <span>Fee value</span>
            <span>Invoiced</span>
            <span>Collected</span>
            <span>Outstanding</span>
            <span>Credits</span>
          </div>
          {(data?.finance.byModel ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No commercial-model finance data found yet.</div>
          ) : (
            data?.finance.byModel.map((row) => (
              <div key={row.key} className="table-grid-row lg:grid-cols-[minmax(0,1.3fr)_0.95fr_0.95fr_0.95fr_0.95fr_0.95fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{humanize(row.label)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.secondary}</p>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.feeEventsTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.invoicedTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.collectedTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.outstandingTotalInr)}</div>
                <div className="text-sm text-[color:var(--text-muted)]">{formatMoney(row.creditedTotalInr)}</div>
              </div>
            ))
          )}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Current</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{formatMoney(data?.finance.summary.aging.currentInr ?? '0')}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">1-30 days</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{formatMoney(data?.finance.summary.aging.days1To30Inr ?? '0')}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">31-60 days</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{formatMoney(data?.finance.summary.aging.days31To60Inr ?? '0')}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">61-90 days</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{formatMoney(data?.finance.summary.aging.days61To90Inr ?? '0')}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">90+ days</p>
            <p className="mt-2 text-base font-semibold text-slate-900">{formatMoney(data?.finance.summary.aging.days90PlusInr ?? '0')}</p>
          </div>
        </div>
      </SectionCard>
      ) : null}

      {data?.access.visibleSections.requisitionHealth ? (
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Req total" value={data?.requisitionHealth.summary.total ?? 0} hint="Visible requisitions in this report scope." tone="neutral" />
        <StatCard label="On track" value={data?.requisitionHealth.summary.onTrack ?? 0} hint="Healthy requisitions with workable timelines." tone="success" />
        <StatCard label="At risk" value={data?.requisitionHealth.summary.atRisk ?? 0} hint="Pipeline may be too thin for the target." tone="warning" />
        <StatCard label="Stalled" value={data?.requisitionHealth.summary.stalled ?? 0} hint="Little or no movement despite elapsed time." tone="warning" />
        <StatCard label="Overdue" value={data?.requisitionHealth.summary.overdue ?? 0} hint="Target dates have already slipped." tone="brand" />
      </section>
      ) : null}

      {data?.access.visibleSections.requisitionHealth ? (
      <SectionCard
        title="Requisition health"
        description="A delivery-health readout for each requisition based on age, target date, pipeline depth, and fill progress."
        actions={
          data.access.canExportSensitive ? (
            <button type="button" className="btn-secondary" onClick={() => void exportSection('requisition_health')} disabled={exportingSection !== null}>
              {exportingSection === 'requisition_health' ? 'Exporting...' : 'Export CSV'}
            </button>
          ) : undefined
        }
      >
        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.45fr)_0.9fr_1.2fr_1fr_1.2fr]">
            <span>Requisition</span>
            <span>Status</span>
            <span>Fill progress</span>
            <span>Timeline</span>
            <span>Pipeline signal</span>
          </div>
          {(data?.requisitionHealth.rows ?? []).length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No requisitions available in this scope.</div>
          ) : (
            data?.requisitionHealth.rows.map((row) => (
              <div key={row.id} className="table-grid-row items-start lg:grid-cols-[minmax(0,1.45fr)_0.9fr_1.2fr_1fr_1.2fr]">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">{row.secondary}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.healthReason}</p>
                </div>
                <div className="space-y-2">
                  <span className={healthPillClass(row.healthStatus)}>{humanize(row.healthStatus)}</span>
                  <p className="text-xs text-[color:var(--text-muted)]">{humanize(row.status)}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>{row.positionsFilled}/{row.numberOfPositions} filled</p>
                  <p>{row.openPositionsRemaining} remaining</p>
                  <p>{row.joinedCount} joined</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Age {row.ageDays}d</p>
                  <p>Target {formatDate(row.targetJoiningDate)}</p>
                  <p>{row.daysToTarget === null ? 'No target date' : `${row.daysToTarget}d to target`}</p>
                </div>
                <div className="space-y-1 text-xs text-[color:var(--text-muted)]">
                  <p>Sourced {row.sourcedCount} | Submitted {row.submittedCount}</p>
                  <p>Interview {row.interviewingCount} | Selected {row.selectedCount}</p>
                  <p>Offer {row.offeredCount} | Accepted {row.acceptedCount}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
      ) : null}
    </div>
  );
}
