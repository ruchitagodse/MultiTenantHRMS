'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';

type Placement = {
  id: string;
  placementType: string;
  payrollRelationship: string;
  placementDate: string;
  replacementGuaranteeStartDate: string | null;
  replacementGuaranteeDays: number | null;
  status: string;
  client: {
    id: string;
    name: string;
    code: string;
  };
  employee: {
    id: string;
    displayName: string;
    email: string;
    employeeCode: string | null;
  };
  candidateRequisition: {
    id: string;
    candidate: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      isFlagged: boolean;
    };
    requisition: {
      id: string;
      requisitionCode: string;
      positionTitle: string;
      commercialModel: string;
      payrollRelationship: string;
    };
  };
  contract: {
    id: string;
    status: string;
    currentTerm: {
      id: string;
      version: number;
      startDate: string;
      endDate: string | null;
    } | null;
  } | null;
  onboardingCase: {
    id: string;
    overallStatus: string;
  } | null;
  offboarding: {
    id: string;
    status: string;
    abscondingFlagSet: boolean;
    replacementGuaranteeOutcome: string | null;
  } | null;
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
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

const statusLabel = (value: string | null | undefined) => (value ? value.replace(/_/g, ' ') : '-');

const formatShortDate = (value: string | null | undefined) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
};

export function HirePlacementsManager() {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return '-';
    return formatDisplayDate(value, '-', tenantDateTimeSettings);
  };

  const [placements, setPlacements] = useState<Placement[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const query = new URLSearchParams();
      if (search.trim()) {
        query.set('search', search.trim());
      }
      if (status) {
        query.set('status', status);
      }

      const response = await requestJson<{ placements: Placement[] }>(
        `/api/v1/hire/placements${query.toString() ? `?${query.toString()}` : ''}`
      );
      setPlacements(response.placements);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load placements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const activeCount = useMemo(
    () => placements.filter((placement) => placement.status === 'active').length,
    [placements]
  );
  const contractorCount = useMemo(
    () =>
      placements.filter((placement) =>
        ['contract_margin', 'contract_plus_conversion'].includes(placement.placementType)
      ).length,
    [placements]
  );
  const offboardingCount = useMemo(
    () => placements.filter((placement) => placement.offboarding && placement.offboarding.status !== 'completed').length,
    [placements]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        label="Hire"
        title="Placements"
        subtitle="See everyone who has joined through Hire, including placement model, payroll relationship, contract coverage, and offboarding state."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Active placements" value={activeCount} hint="Joined and still active in the Hire placement lifecycle." tone="success" />
        <StatCard label="Contract-backed" value={contractorCount} hint="Placements that should flow through contract, conversion, and offboarding operations." />
        <StatCard label="Offboarding open" value={offboardingCount} hint="Placements with offboarding started but not yet completed." tone="warning" />
      </div>

      <SectionCard
        label="Hire"
        title="Placement book"
        description="A joined-offer view across commission, internal managed, and contractor placements."
      >
        <div className="grid gap-3 border-b border-slate-200 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_0.8fr_0.8fr_0.8fr_auto]">
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Candidate, requisition, client"
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-300"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="converted">Converted</option>
              <option value="offboarded">Offboarded</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <div className="md:col-span-3 flex items-end justify-end">
            <button type="button" onClick={() => void loadData()} className="btn-primary">
              Refresh placements
            </button>
          </div>
        </div>

        {error ? <div className="px-5 py-4 text-sm font-medium text-red-600">{error}</div> : null}

        <div className="table-grid">
          <div className="table-grid-header lg:grid-cols-[minmax(0,1.3fr)_0.9fr_0.9fr_0.9fr_0.9fr]">
            <span>Placement</span>
            <span>Commercial</span>
            <span>Lifecycle</span>
            <span>Contract</span>
            <span>Offboarding</span>
          </div>

          {loading ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">Loading placements...</div>
          ) : placements.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No placements found yet.</div>
          ) : (
            placements.map((placement) => (
              <div
                key={placement.id}
                className="table-grid-row items-start lg:grid-cols-[minmax(0,1.3fr)_0.9fr_0.9fr_0.9fr_0.9fr]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {placement.candidateRequisition.candidate.fullName}
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {placement.candidateRequisition.requisition.requisitionCode} / {placement.candidateRequisition.requisition.positionTitle}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {placement.client.name} ({placement.client.code}) / employee {placement.employee.employeeCode ?? placement.employee.displayName}
                  </p>
                  {placement.candidateRequisition.candidate.isFlagged ? (
                    <div className="mt-2">
                      <span className="status-pill-warning">Candidate flagged</span>
                    </div>
                  ) : null}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{statusLabel(placement.placementType)}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {statusLabel(placement.payrollRelationship)}
                  </p>
                </div>
                <div>
                  <span className={placement.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                    {statusLabel(placement.status)}
                  </span>
                  <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                    Joined {formatShortDate(placement.placementDate)}
                  </p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Onboarding {statusLabel(placement.onboardingCase?.overallStatus)}
                  </p>
                </div>
                <div>
                  {placement.contract ? (
                    <>
                      <span className="status-pill-neutral">{statusLabel(placement.contract.status)}</span>
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                        Term V{placement.contract.currentTerm?.version ?? '-'} / end {formatShortDate(placement.contract.currentTerm?.endDate ?? null)}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-[color:var(--text-muted)]">No contract</p>
                  )}
                </div>
                <div>
                  {placement.offboarding ? (
                    <>
                      <span className={placement.offboarding.status === 'completed' ? 'status-pill-success' : 'status-pill-warning'}>
                        {statusLabel(placement.offboarding.status)}
                      </span>
                      {placement.offboarding.abscondingFlagSet ? (
                        <p className="mt-2 text-xs font-semibold text-rose-700">Absconding flagged</p>
                      ) : null}
                      {placement.offboarding.replacementGuaranteeOutcome ? (
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {statusLabel(placement.offboarding.replacementGuaranteeOutcome)}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-sm text-[color:var(--text-muted)]">Not started</p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}
