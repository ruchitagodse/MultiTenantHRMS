'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type EssPerformanceReviewSummary = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  performanceReviewName: string;
  performanceReviewOwnedBy: 'hr' | 'manager';
  templateName: string;
  cycleName: string;
  periodStart: string;
  periodEnd: string;
  templateStatus: 'draft' | 'ready' | 'active' | 'closed';
  filledByEmployee: boolean | 'na';
  filledByManager: boolean | 'na';
  filledByHr: boolean | 'na';
  finalScore: number | null;
  finalScoreBand: {
    id: string;
    label: string;
    color: string | null;
  } | null;
  finalScoreComputedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type EssPerformanceReviewListPayload = {
  actorEmployee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  performanceReviews: EssPerformanceReviewSummary[];
};

type EssPerformanceReviewListProps = {
  initialPayload: EssPerformanceReviewListPayload;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const getFlagLabel = (value: boolean | 'na') =>
  value === 'na' ? 'NA' : value ? 'Yes' : 'No';

const getFlagClassName = (value: boolean | 'na') =>
  value === 'na'
    ? 'status-pill-warning'
    : value
      ? 'status-pill-success'
      : 'status-pill-neutral';

export function EssPerformanceReviewList({
  initialPayload
}: EssPerformanceReviewListProps) {
  const [payload, setPayload] = useState(initialPayload);
  const [filters, setFilters] = useState({
    performanceReviewName: '',
    templateName: '',
    cycleName: '',
    periodStartFrom: '',
    periodEndTo: ''
  });
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const loadReviews = (nextFilters = filters) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        const query = new URLSearchParams();

        if (nextFilters.performanceReviewName.trim()) {
          query.set('performanceReviewName', nextFilters.performanceReviewName.trim());
        }

        if (nextFilters.templateName.trim()) {
          query.set('templateName', nextFilters.templateName.trim());
        }

        if (nextFilters.cycleName.trim()) {
          query.set('cycleName', nextFilters.cycleName.trim());
        }

        if (nextFilters.periodStartFrom) {
          query.set('periodStartFrom', nextFilters.periodStartFrom);
        }

        if (nextFilters.periodEndTo) {
          query.set('periodEndTo', nextFilters.periodEndTo);
        }

        const response = await requestJson<EssPerformanceReviewListPayload>(
          `/api/ess/performance-reviews?${query.toString()}`
        );
        setPayload(response);
      } catch (loadError) {
        setRequestError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load your Performance Reviews'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Employee Self-Service"
        title="My Performance Review"
        subtitle={`View and complete your assigned Performance Reviews here. The same record will later be used by your manager and HR where applicable.`}
      />

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Assigned reviews"
          value={payload.performanceReviews.length}
          hint="Each row is one Performance Review record assigned to you."
        />
        <StatCard
          label="Employee complete"
          value={
            payload.performanceReviews.filter(
              (review) => review.filledByEmployee === true
            ).length
          }
          hint="Shows how many assigned Performance Reviews already have your saved input."
          tone="success"
        />
        <StatCard
          label="Employee pending"
          value={
            payload.performanceReviews.filter(
              (review) => review.filledByEmployee === false
            ).length
          }
          hint="These Performance Reviews still need your input where employee fields exist."
          tone="warning"
        />
      </section>

      <SectionCard
        title="My assigned Performance Reviews"
        description={`${payload.actorEmployee.displayName}${payload.actorEmployee.designation ? ` · ${payload.actorEmployee.designation}` : ''}`}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_11rem_11rem_auto]">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Performance Review
            <input
              value={filters.performanceReviewName}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  performanceReviewName: event.target.value
                }));
              }}
              className="control-input"
              placeholder="Search Performance Review"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Template name
            <input
              value={filters.templateName}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  templateName: event.target.value
                }));
              }}
              className="control-input"
              placeholder="Search template"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Cycle name
            <input
              value={filters.cycleName}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  cycleName: event.target.value
                }));
              }}
              className="control-input"
              placeholder="Search cycle"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Period from
            <input
              type="date"
              value={filters.periodStartFrom}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  periodStartFrom: event.target.value
                }));
              }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Period to
            <input
              type="date"
              value={filters.periodEndTo}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  periodEndTo: event.target.value
                }));
              }}
              className="control-input"
            />
          </label>
          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => {
                loadReviews(filters);
              }}
              className="btn-secondary"
              disabled={pending}
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                const resetFilters = {
                  performanceReviewName: '',
                  templateName: '',
                  cycleName: '',
                  periodStartFrom: '',
                  periodEndTo: ''
                };
                setFilters(resetFilters);
                loadReviews(resetFilters);
              }}
              className="btn-secondary"
              disabled={pending}
            >
              Reset
            </button>
          </div>
        </div>

        {requestError ? <p className="feedback-error mt-4">{requestError}</p> : null}
        {pending ? (
          <p className="mt-4 text-sm text-[color:var(--text-muted)]">
            Loading your Performance Reviews...
          </p>
        ) : null}

        <div className="mt-6 overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border)]">
          <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
            <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Performance Review</th>
                <th className="px-4 py-3 font-semibold">Template name</th>
                <th className="px-4 py-3 font-semibold">Cycle</th>
                <th className="px-4 py-3 font-semibold">Filled by employee</th>
                <th className="px-4 py-3 font-semibold">Filled by manager</th>
                <th className="px-4 py-3 font-semibold">Filled by HR</th>
                <th className="px-4 py-3 font-semibold">Final score</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)] bg-white">
              {payload.performanceReviews.length ? (
                payload.performanceReviews.map((review) => (
                  <tr key={review.id}>
                    <td className="px-4 py-4 align-top">
                      <p className="font-semibold text-slate-900">{review.performanceReviewName}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {review.performanceReviewOwnedBy === 'manager'
                          ? 'Manager owned'
                          : 'HR owned'}
                      </p>
                    </td>
                    <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                      <p>{review.templateName}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        {review.periodStart} to {review.periodEnd}
                      </p>
                    </td>
                    <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                      {review.cycleName}
                    </td>
                    <td className="px-4 py-4 align-top">
                      <span className={getFlagClassName(review.filledByEmployee)}>
                        {getFlagLabel(review.filledByEmployee)}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <span className={getFlagClassName(review.filledByManager)}>
                        {getFlagLabel(review.filledByManager)}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <span className={getFlagClassName(review.filledByHr)}>
                        {getFlagLabel(review.filledByHr)}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                      {review.finalScoreBand ? (
                        <div className="space-y-2">
                          <p className="font-semibold text-slate-900">
                            {review.finalScore?.toFixed(2) ?? 'NA'}
                          </p>
                          <span className="status-pill-success">{review.finalScoreBand.label}</span>
                        </div>
                      ) : (
                        <span className="status-pill-neutral">NA</span>
                      )}
                    </td>
                    <td className="px-4 py-4 align-top">
                      <button
                        type="button"
                        onClick={() => {
                          router.push(`/ess/performance/my/${review.id}`);
                        }}
                        className="btn-secondary !px-3 !py-2"
                        disabled={pending}
                      >
                        View & fill
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-sm text-[color:var(--text-muted)]"
                  >
                    No assigned Performance Reviews match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
