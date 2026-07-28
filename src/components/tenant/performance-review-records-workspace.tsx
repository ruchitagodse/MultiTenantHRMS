'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type PerformanceReviewRecordSummary = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  employeeId: string;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  filledByEmployee: 'na' | 'pending' | 'complete';
  filledByManager: 'na' | 'pending' | 'complete';
  filledByHr: 'na' | 'pending' | 'complete';
  workflowStatus: 'in_progress' | 'finalized';
  currentStageRole: 'employee' | 'manager' | 'hr' | null;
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

type PerformanceReviewRecordsPayload = {
  template: {
    id: string;
    tenantId: string;
    performanceReviewDefinitionId: string;
    performanceReviewName: string;
    performanceReviewOwnedBy: 'hr' | 'manager';
    templateName: string;
    description: string | null;
    cycleName: string;
    cadence: 'weekly' | 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
    periodStart: string;
    periodEnd: string;
    status: 'draft' | 'ready' | 'active' | 'closed';
    assignmentCount: number;
    hasAssignedEmployees: boolean;
    performanceReviewCount: number;
    actions: readonly ['Prepare', 'Assign', 'View Performance Review'];
    createdAt: string;
    updatedAt: string;
  };
  performanceReviews: PerformanceReviewRecordSummary[];
};

type PerformanceReviewRecordsWorkspaceProps = {
  initialPayload: PerformanceReviewRecordsPayload;
  ownerPath: 'hr' | 'manager';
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

const getFlagLabel = (value: 'na' | 'pending' | 'complete') =>
  value === 'na' ? 'NA' : value === 'complete' ? 'Complete' : 'Pending';
const getFlagClassName = (value: 'na' | 'pending' | 'complete') =>
  value === 'na'
    ? 'status-pill-warning'
    : value === 'complete'
      ? 'status-pill-success'
      : 'status-pill-neutral';

export function PerformanceReviewRecordsWorkspace({
  initialPayload,
  ownerPath
}: PerformanceReviewRecordsWorkspaceProps) {
  const [payload, setPayload] = useState(initialPayload);
  const [filters, setFilters] = useState({
    employeeName: '',
    createdFrom: '',
    createdTo: ''
  });
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const backHref = ownerPath === 'hr' ? '/app/work/performance' : '/ess/performance/manage';
  const baseDetailHref =
    ownerPath === 'hr'
      ? `/app/work/performance/${payload.template.id}/reviews`
      : `/ess/performance/${payload.template.id}/reviews`;

  const loadRecords = (nextFilters = filters) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        const query = new URLSearchParams();
        query.set('ownerPath', ownerPath);

        if (nextFilters.employeeName.trim()) {
          query.set('employeeName', nextFilters.employeeName.trim());
        }

        if (nextFilters.createdFrom) {
          query.set('createdFrom', nextFilters.createdFrom);
        }

        if (nextFilters.createdTo) {
          query.set('createdTo', nextFilters.createdTo);
        }

        const response = await requestJson<PerformanceReviewRecordsPayload>(
          `/api/tenant/performance/templates/${payload.template.id}/performance-reviews?${query.toString()}`
        );
        setPayload(response);
      } catch (loadError) {
        setRequestError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load Performance Review records'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <a href={backHref} className="btn-secondary">
          Back to templates
        </a>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Template assignments"
          value={payload.template.assignmentCount}
          hint="Each assigned employee should have one employee Performance Review record for this template."
        />
        <StatCard
          label="Performance Review records"
          value={payload.performanceReviews.length}
          hint="Records are created or ensured automatically from template assignments when this view loads."
          tone="success"
        />
        <StatCard
          label="Template status"
          value={payload.template.status}
          hint="The template remains the parent context for every employee Performance Review record shown here."
          tone={payload.template.status === 'active' ? 'success' : 'neutral'}
        />
      </section>

      <SectionCard
        title="Performance Review records"
        description={`Performance Review: ${payload.template.performanceReviewName}. Cycle: ${payload.template.cycleName}. Period: ${payload.template.periodStart} to ${payload.template.periodEnd}.`}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee name
            <input
              value={filters.employeeName}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  employeeName: event.target.value
                }));
              }}
              className="control-input"
              placeholder="Search employee"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Created from
            <FormattedDateInput
                            value={filters.createdFrom}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  createdFrom: event.target.value
                }));
              }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Created to
            <FormattedDateInput
                            value={filters.createdTo}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  createdTo: event.target.value
                }));
              }}
              className="control-input"
            />
          </label>
          <div className="flex items-end gap-3">
            <button
              type="button"
              onClick={() => {
                loadRecords(filters);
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
                  employeeName: '',
                  createdFrom: '',
                  createdTo: ''
                };
                setFilters(resetFilters);
                loadRecords(resetFilters);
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
            Loading Performance Review records...
          </p>
        ) : null}

        <div className="mt-6 overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border)]">
          <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
            <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee name</th>
                <th className="px-4 py-3 font-semibold">Filled by employee</th>
                <th className="px-4 py-3 font-semibold">Filled by manager</th>
                <th className="px-4 py-3 font-semibold">Filled by HR</th>
                <th className="px-4 py-3 font-semibold">Workflow</th>
                <th className="px-4 py-3 font-semibold">Final score</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)] bg-white">
              {payload.performanceReviews.length ? (
                payload.performanceReviews.map((review) => (
                  <tr key={review.id}>
                    <td className="px-4 py-4 align-top">
                      <p className="font-semibold text-slate-900">{review.employee.displayName}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {review.employee.employeeCode?.trim() || 'No employee code'} ·{' '}
                        {review.employee.email}
                      </p>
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
                      <div className="space-y-2">
                        <span
                          className={
                            review.workflowStatus === 'finalized'
                              ? 'status-pill-success'
                              : 'status-pill-brand'
                          }
                        >
                          {review.workflowStatus === 'finalized' ? 'Finalized' : 'In progress'}
                        </span>
                        <p className="text-xs uppercase tracking-[0.12em]">
                          {review.currentStageRole ? `Current: ${review.currentStageRole}` : 'Closed'}
                        </p>
                      </div>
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
                          router.push(`${baseDetailHref}/${review.id}`);
                        }}
                        className="btn-secondary !px-3 !py-2"
                        disabled={pending}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-sm text-[color:var(--text-muted)]"
                  >
                    No employee Performance Review records match the current filters.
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
