'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type Actor = { id: string; user: { displayName: string | null; email: string } } | null;

type OnboardingCase = {
  id: string;
  employeeCategory: string;
  track: 'full' | 'light';
  overallStatus: string;
  createdAt: string;
  startedBy: Actor;
  offer: {
    id: string;
    version: number;
    status: string;
    joiningDate: string | null;
    respondedAt: string | null;
    candidateCompMonthlyInr: string | null;
    candidateAnnualCtcInr: string | null;
    clientBillingRateMonthlyInr: string | null;
  };
  prejoining: {
    id: string;
    confirmedJoiningDate: string | null;
    checklistRef: string | null;
    bgvRequired: boolean;
    bgvStatus: string;
    status: string;
    reminderSchedule: Array<{ label: string; remindAt: string; status: string }> | unknown;
  } | null;
  candidateRequisition: {
    id: string;
    candidate: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      currentCity: { city: string; state: string } | null;
    };
    requisition: {
      id: string;
      requisitionCode: string;
      positionTitle: string;
      payrollRelationship: string;
      commercialModel: string;
      derivedEmployeeCategory: string;
      client: { id: string; name: string; code: string };
    };
  };
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, { ...init, credentials: 'include' });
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

const humanize = (value: string | null | undefined) => value?.replace(/_/g, ' ') ?? '-';

const formatDate = (value: string | null | undefined) => {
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

const formatMoney = (value: string | null | undefined) => {
  if (!value) {
    return '-';
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return '-';
  }
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
    style: 'currency',
    currency: 'INR'
  }).format(amount);
};

const actorLabel = (actor: Actor) => actor?.user.displayName || actor?.user.email || '-';

const trackLabel = (value: string) =>
  value === 'full' ? 'Full onboarding' : value === 'light' ? 'Light handoff' : humanize(value);

const trackClass = (value: string) =>
  value === 'full' ? 'status-pill-brand' : 'status-pill-neutral';

const statusClass = (value: string) =>
  value === 'ready_to_join' || value === 'joined' || value === 'completed'
    ? 'status-pill-success'
    : value === 'deferred'
      ? 'status-pill-warning'
      : value === 'withdrawn'
        ? 'status-pill-danger'
        : 'status-pill-neutral';

type Prejoining = NonNullable<OnboardingCase['prejoining']>;

const reminderLabels = (value: Prejoining['reminderSchedule'] | undefined) =>
  Array.isArray(value)
    ? value
        .map((item) =>
          typeof item === 'object' && item !== null && 'label' in item
            ? String((item as { label: unknown }).label)
            : null
        )
        .filter(Boolean)
        .join(', ')
    : '-';

export function HireOnboardingManager() {
  const [cases, setCases] = useState<OnboardingCase[]>([]);
  const [search, setSearch] = useState('');
  const [track, setTrack] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();

  const loadData = () => {
    setLoading(true);
    setError(null);
    startTransition(async () => {
      try {
        const params = new URLSearchParams();
        if (search.trim()) {
          params.set('search', search.trim());
        }
        if (track) {
          params.set('track', track);
        }
        if (status) {
          params.set('status', status);
        }
        const response = await requestJson<{ onboardingCases: OnboardingCase[] }>(
          '/api/v1/hire/onboarding-cases' + (params.size ? `?${params.toString()}` : '')
        );
        setCases(response.onboardingCases);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load onboarding cases');
      } finally {
        setLoading(false);
      }
    });
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const full = cases.filter((item) => item.track === 'full').length;
    const light = cases.filter((item) => item.track === 'light').length;
    const ready = cases.filter((item) => item.overallStatus === 'ready_to_join').length;
    return { full, light, ready };
  }, [cases]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Cases" value={cases.length} hint="Accepted offers handed to onboarding." />
        <StatCard label="Full track" value={stats.full} hint="Our payroll cases needing full onboarding." tone="brand" />
        <StatCard label="Light track" value={stats.light} hint="Client payroll placement handoffs." tone="neutral" />
      </div>

      <SectionCard
        label="Onboarding"
        title="Onboarding cases"
        description="Accepted offers flow here automatically, with track derived from payroll and employee category."
        actions={
          <button type="button" onClick={loadData} className="btn-secondary" disabled={loading || pending}>
            Refresh
          </button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="control-input min-w-[16rem]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search candidate, requisition"
              className="w-full bg-transparent outline-none"
            />
          </div>
          <div className="control-input min-w-[10rem]">
            <select value={track} onChange={(event) => setTrack(event.target.value)} className="w-full bg-transparent outline-none">
              <option value="">All tracks</option>
              <option value="full">Full onboarding</option>
              <option value="light">Light handoff</option>
            </select>
          </div>
          <div className="control-input min-w-[10rem]">
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="w-full bg-transparent outline-none">
              <option value="">All statuses</option>
              <option value="initiated">Initiated</option>
              <option value="pre_joining">Pre joining</option>
              <option value="ready_to_join">Ready to join</option>
              <option value="joined">Joined</option>
              <option value="deferred">Deferred</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </div>
          <button type="button" onClick={loadData} className="btn-primary" disabled={loading || pending}>
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setTrack('');
              setStatus('');
              setTimeout(loadData, 0);
            }}
            className="btn-secondary"
          >
            Reset
          </button>
        </div>

        {error ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            {error}
          </div>
        ) : null}

        <div className="table-shell overflow-x-auto">
          <div className="table-grid-header lg:grid-cols-[1.2fr_1.05fr_0.9fr_0.9fr_1fr]">
            <span>Candidate</span>
            <span>Requisition</span>
            <span>Track</span>
            <span>Pre-joining</span>
            <span>Offer</span>
          </div>
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="table-grid-row lg:grid-cols-[1.2fr_1.05fr_0.9fr_0.9fr_1fr]">
                <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
              </div>
            ))
          ) : cases.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No onboarding cases yet. Accept an offer to create the first case.
            </div>
          ) : (
            cases.map((item) => (
              <div key={item.id} className="table-grid-row items-start lg:grid-cols-[1.2fr_1.05fr_0.9fr_0.9fr_1fr]">
                <div>
                  <p className="font-semibold text-slate-900">{item.candidateRequisition.candidate.fullName}</p>
                  <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                    {[item.candidateRequisition.candidate.email, item.candidateRequisition.candidate.phone]
                      .filter(Boolean)
                      .join(' / ') || 'No contact'}
                  </p>
                  <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                    Started by {actorLabel(item.startedBy)}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{item.candidateRequisition.requisition.requisitionCode}</p>
                  <p className="mt-1 text-xs leading-5 text-[color:var(--text-muted)]">
                    {item.candidateRequisition.requisition.positionTitle}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-slate-600">
                    {item.candidateRequisition.requisition.client.name}
                  </p>
                </div>
                <div className="space-y-2">
                  <span className={trackClass(item.track)}>{trackLabel(item.track)}</span>
                  <p className="text-xs text-[color:var(--text-muted)]">{humanize(item.employeeCategory)}</p>
                  <span className={statusClass(item.overallStatus)}>{humanize(item.overallStatus)}</span>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                  <p><span className="font-semibold text-slate-700">Joining:</span> {formatDate(item.prejoining?.confirmedJoiningDate ?? item.offer.joiningDate)}</p>
                  <p className="mt-1"><span className="font-semibold text-slate-700">BGV:</span> {humanize(item.prejoining?.bgvStatus)}</p>
                  <p className="mt-1"><span className="font-semibold text-slate-700">Reminders:</span> {reminderLabels(item.prejoining?.reminderSchedule)}</p>
                </div>
                <div className="text-sm text-[color:var(--text-muted)]">
                  <p className="font-semibold text-slate-900">V{item.offer.version} {humanize(item.offer.status)}</p>
                  <p className="mt-1">Accepted {formatDate(item.offer.respondedAt)}</p>
                  <p className="mt-1">Monthly {formatMoney(item.offer.candidateCompMonthlyInr)}</p>
                  <p className="mt-1">Client billing {formatMoney(item.offer.clientBillingRateMonthlyInr)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}
