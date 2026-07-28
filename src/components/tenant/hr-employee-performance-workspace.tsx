'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SectionCard } from '@/components/ui/workspace-primitives';
import type { HrEmployeePerformanceListPayload } from '@/modules/performance-settings';

type StageFlag = 'na' | 'pending' | 'complete';

type FiltersState = {
  employeeName: string;
  employeeCode: string;
  departmentId: string;
  managerEmployeeId: string;
  performanceReviewName: string;
  cycleName: string;
  periodStartFrom: string;
  periodEndTo: string;
  status: '' | 'awaiting_employee' | 'awaiting_manager' | 'awaiting_hr' | 'finalized' | 'unscored';
  ownedBy: 'all' | 'hr' | 'manager';
};

const EMPTY_FILTERS: FiltersState = {
  employeeName: '',
  employeeCode: '',
  departmentId: '',
  managerEmployeeId: '',
  performanceReviewName: '',
  cycleName: '',
  periodStartFrom: '',
  periodEndTo: '',
  status: '',
  ownedBy: 'all'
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

function StatCard({
  label,
  value,
  helper
}: {
  label: string;
  value: HrEmployeePerformanceListPayload['summary']['topPerformerThisYear'];
  helper: string;
}) {
  return (
    <article className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
        {label}
      </p>
      {value ? (
        <div className="mt-4 space-y-1">
          <p className="text-xl font-semibold text-slate-900">{value.employeeName}</p>
          <p className="text-sm text-[color:var(--text-muted)]">
            {value.departmentName ?? 'No department'} · {value.finalScore.toFixed(2)}
          </p>
          <p className="text-xs text-[color:var(--text-soft)]">
            {value.performanceReviewName} · {value.cycleName}
            {value.tieCount > 1 ? ` · +${String(value.tieCount - 1)} tied` : ''}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-1">
          <p className="text-base font-semibold text-[color:var(--text-soft)]">
            No top performer yet
          </p>
          <p className="text-xs text-[color:var(--text-soft)]">{helper}</p>
        </div>
      )}
    </article>
  );
}

function StageStepper({
  employee,
  manager,
  hr,
  currentStageRole
}: {
  employee: StageFlag;
  manager: StageFlag;
  hr: StageFlag;
  currentStageRole: 'employee' | 'manager' | 'hr' | null;
}) {
  const steps = [
    { key: 'employee', label: 'Emp', flag: employee },
    { key: 'manager', label: 'Mgr', flag: manager },
    { key: 'hr', label: 'HR', flag: hr }
  ] as const;

  return (
    <div className="flex items-center" aria-label="Performance Review stage progress">
      {steps.map((step, index) => {
        const isActive = currentStageRole === step.key && step.flag !== 'complete';
        const dotClass =
          step.flag === 'complete'
            ? 'border-transparent bg-[color:var(--success)] text-white'
            : step.flag === 'na'
              ? 'border-[color:var(--border)] text-[color:var(--text-soft)] opacity-50'
              : isActive
                ? 'border-[color:var(--brand)] text-[color:var(--brand)]'
                : 'border-[color:var(--border-strong)] text-[color:var(--text-soft)]';

        return (
          <div key={step.key} className="flex items-center">
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold ${dotClass}`}
              >
                {step.flag === 'complete' ? '✓' : step.label.charAt(0)}
              </span>
              <span className="text-[10px] text-[color:var(--text-soft)]">{step.label}</span>
            </div>
            {index < steps.length - 1 ? (
              <span
                className={`mx-1 mb-4 h-0.5 w-6 ${
                  step.flag === 'complete'
                    ? 'bg-[color:var(--success)]'
                    : 'bg-[color:var(--border)]'
                }`}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function HrEmployeePerformanceWorkspace({
  initialPayload
}: {
  initialPayload: HrEmployeePerformanceListPayload;
}) {
  const [payload, setPayload] = useState(initialPayload);
  const [filters, setFilters] = useState<FiltersState>(EMPTY_FILTERS);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const loadEmployees = (nextFilters = filters) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        const query = new URLSearchParams();

        if (nextFilters.employeeName.trim()) {
          query.set('employeeName', nextFilters.employeeName.trim());
        }
        if (nextFilters.employeeCode.trim()) {
          query.set('employeeCode', nextFilters.employeeCode.trim());
        }
        if (nextFilters.departmentId) {
          query.set('departmentId', nextFilters.departmentId);
        }
        if (nextFilters.managerEmployeeId) {
          query.set('managerEmployeeId', nextFilters.managerEmployeeId);
        }
        if (nextFilters.performanceReviewName) {
          query.set('performanceReviewName', nextFilters.performanceReviewName);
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
        if (nextFilters.status) {
          query.set('status', nextFilters.status);
        }
        if (nextFilters.ownedBy !== 'all') {
          query.set('ownedBy', nextFilters.ownedBy);
        }

        const response = await requestJson<HrEmployeePerformanceListPayload>(
          `/api/tenant/performance/employees?${query.toString()}`
        );
        setPayload(response);
      } catch (loadError) {
        setRequestError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load employee Performance Reviews'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Top performer this year"
          value={payload.summary.topPerformerThisYear}
          helper="No finalized scored review in the current year."
        />
        <StatCard
          label="Top performer this quarter"
          value={payload.summary.topPerformerThisQuarter}
          helper="No finalized scored review in the current quarter."
        />
        <StatCard
          label="Top performer last month"
          value={payload.summary.topPerformerLastMonth}
          helper="No finalized scored review in the previous month."
        />
        <StatCard
          label="Top performer this month"
          value={payload.summary.topPerformerThisMonth}
          helper="No finalized scored review in the current month."
        />
      </section>

      <SectionCard
        title="Employees"
        description="Track employee-wise Performance Review progress, filters, and scores from an HR/Admin view."
      >
        <div className="grid gap-4 lg:grid-cols-5">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee name
            <input
              value={filters.employeeName}
              onChange={(event) => {
                setFilters((current) => ({ ...current, employeeName: event.target.value }));
              }}
              className="control-input"
              placeholder="Search employee"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee code
            <input
              value={filters.employeeCode}
              onChange={(event) => {
                setFilters((current) => ({ ...current, employeeCode: event.target.value }));
              }}
              className="control-input"
              placeholder="Search code"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Department
            <select
              value={filters.departmentId}
              onChange={(event) => {
                setFilters((current) => ({ ...current, departmentId: event.target.value }));
              }}
              className="control-input"
            >
              <option value="">All departments</option>
              {payload.filterOptions.departments.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Reporting manager
            <select
              value={filters.managerEmployeeId}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  managerEmployeeId: event.target.value
                }));
              }}
              className="control-input"
            >
              <option value="">All reporting managers</option>
              {payload.filterOptions.managers.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Performance Review name
            <select
              value={filters.performanceReviewName}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  performanceReviewName: event.target.value
                }));
              }}
              className="control-input"
            >
              <option value="">All Performance Reviews</option>
              {payload.filterOptions.performanceReviews.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-5">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Cycle name
            <input
              value={filters.cycleName}
              onChange={(event) => {
                setFilters((current) => ({ ...current, cycleName: event.target.value }));
              }}
              className="control-input"
              placeholder="Search cycle"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Period from
            <FormattedDateInput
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
            <FormattedDateInput
                            value={filters.periodEndTo}
              onChange={(event) => {
                setFilters((current) => ({ ...current, periodEndTo: event.target.value }));
              }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Status
            <select
              value={filters.status}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as FiltersState['status']
                }));
              }}
              className="control-input"
            >
              <option value="">All status</option>
              <option value="awaiting_employee">Awaiting employee</option>
              <option value="awaiting_manager">Awaiting manager</option>
              <option value="awaiting_hr">Awaiting HR</option>
              <option value="finalized">Finalized</option>
              <option value="unscored">Unscored</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Owned by
            <select
              value={filters.ownedBy}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  ownedBy: event.target.value as FiltersState['ownedBy']
                }));
              }}
              className="control-input"
            >
              <option value="all">All</option>
              <option value="hr">HR</option>
              <option value="manager">Manager</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              loadEmployees(filters);
            }}
            className="btn-secondary"
            disabled={pending}
          >
            Apply filters
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              loadEmployees(EMPTY_FILTERS);
            }}
            className="btn-secondary"
            disabled={pending}
          >
            Reset
          </button>
        </div>

        {requestError ? <p className="feedback-error mt-4">{requestError}</p> : null}
        {pending ? <p className="mt-4 text-sm text-[color:var(--text-muted)]">Loading employee Performance Reviews...</p> : null}

        <div className="mt-6 space-y-3">
          {payload.employees.length ? (
            payload.employees.map((row) => (
              <article
                key={row.employee.id}
                className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{row.employee.displayName}</p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      {row.employee.employeeCode?.trim() || 'No employee code'} ·{' '}
                      {row.employee.departmentName ?? 'No department'} ·{' '}
                      {row.employee.reportingManagerName ?? 'No reporting manager'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {row.latestReview
                        ? `${row.latestReview.performanceReviewName} · ${row.latestReview.cycleName}`
                        : 'No matching Performance Review'}
                    </p>
                  </div>

                  {row.latestReview ? (
                    <div className="flex flex-wrap items-center gap-4">
                      <StageStepper
                        employee={row.latestReview.filledByEmployee}
                        manager={row.latestReview.filledByManager}
                        hr={row.latestReview.filledByHr}
                        currentStageRole={row.latestReview.currentStageRole}
                      />
                      <div className="text-right">
                        {row.latestReview.finalScoreBand ? (
                          <>
                            <p className="text-lg font-semibold text-slate-900">
                              {row.latestReview.finalScore?.toFixed(1) ?? 'NA'}
                            </p>
                            <span className="status-pill-success">
                              {row.latestReview.finalScoreBand.label}
                            </span>
                          </>
                        ) : (
                          <>
                            <p className="text-lg font-semibold text-[color:var(--text-soft)]">
                              —
                            </p>
                            <p className="text-[10px] text-[color:var(--text-soft)]">unscored</p>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          router.push(`/app/work/performance/employees/${row.employee.id}`);
                        }}
                        className="btn-secondary !px-4 !py-2"
                        disabled={pending}
                      >
                        View
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        router.push(`/app/work/performance/employees/${row.employee.id}`);
                      }}
                      className="btn-secondary !px-4 !py-2"
                      disabled={pending}
                    >
                      View
                    </button>
                  )}
                </div>
              </article>
            ))
          ) : (
            <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              No employees match the current Performance Review filters.
            </p>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
