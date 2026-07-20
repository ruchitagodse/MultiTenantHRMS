'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import {
  getPayrollPeriodNextAction,
  getPayrollPeriodStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type PayrollPeriod = {
  id: string;
  periodLabel: string;
  periodYear: number;
  periodMonth: number;
  startDate: string;
  endDate: string;
  status: string;
  attendanceFrozenAt: string | null;
  variableInputFrozenAt: string | null;
  finalizedAt: string | null;
  counts: {
    runs: number;
    payslips: number;
    inputs: number;
  };
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    headers,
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

const getMonthKey = (date: Date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${String(year)}-${month}`;
};

const formatMonthLabel = (monthKey: string) => {
  const [yearPart, monthPart] = monthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return monthKey;
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, 1)));
};

const formatMonthRange = (monthKey: string) => {
  const [yearPart, monthPart] = monthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0));
  const formatter = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });

  return {
    start: formatter.format(startDate),
    end: formatter.format(endDate)
  };
};

export function PayrollWorkspace({ initialPeriods }: { initialPeriods?: PayrollPeriod[] | null }) {
  const router = useRouter();
  const [periods, setPeriods] = useState<PayrollPeriod[]>(initialPeriods ?? []);
  const [selectedMonthKey, setSelectedMonthKey] = useState(getMonthKey(new Date()));
  const [activeTab, setActiveTab] = useState<'general' | 'months'>('general');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeletePeriod, setPendingDeletePeriod] = useState<PayrollPeriod | null>(null);
  const [pending, startTransition] = useTransition();
  const selectedMonthRange = formatMonthRange(selectedMonthKey);
  const selectedPeriod = periods.find((period) => `${String(period.periodYear)}-${String(period.periodMonth).padStart(2, '0')}` === selectedMonthKey) ?? null;
  const selectedMonthLabel = selectedMonthRange ? formatMonthLabel(selectedMonthKey) : 'Selected month';
  const sortedPeriods = [...periods].sort((left, right) => {
    const leftKey = `${String(left.periodYear)}-${String(left.periodMonth).padStart(2, '0')}`;
    const rightKey = `${String(right.periodYear)}-${String(right.periodMonth).padStart(2, '0')}`;
    return rightKey.localeCompare(leftKey);
  });

  const deletePeriod = (period: PayrollPeriod) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/periods/${period.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Payroll period deleted.');
        setPeriods((current) => current.filter((entry) => entry.id !== period.id));
        router.refresh();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete payroll period');
      }
    });
  };

  const finalizedCount = periods.filter((period) => period.status === 'finalized').length;

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll"
        title="Monthly payroll workspace"
        subtitle="Track each payroll month from attendance finalization through closure."
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Workspace"
        description="Switch between the month-wise payroll overview and the month creation/open flow."
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={activeTab === 'general' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => {
              setActiveTab('general');
            }}
          >
            General
          </button>
          <button
            type="button"
            className={activeTab === 'months' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => {
              setActiveTab('months');
            }}
          >
            Months
          </button>
        </div>
      </SectionCard>

      {activeTab === 'general' ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Payroll months" value={periods.length} hint="All month-by-month payroll cycles for this tenant." />
            <StatCard label="Closed" value={finalizedCount} hint="Payroll periods already completed and locked." tone="success" />
            <StatCard label="In progress" value={periods.length - finalizedCount} hint="Months still waiting on payroll steps." tone="warning" />
          </div>

          <SectionCard
            title="Month-wise general summary"
            description="A compact view of each payroll month, with the month status and operational counts."
          >
            <div className="table-shell overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Month</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Next action</th>
                    <th className="px-4 py-3 font-semibold">Runs</th>
                    <th className="px-4 py-3 font-semibold">Payslips</th>
                    <th className="px-4 py-3 font-semibold">Inputs</th>
                    <th className="px-4 py-3 font-semibold">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedPeriods.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[color:var(--text-muted)]">
                        No payroll months have been created yet.
                      </td>
                    </tr>
                  ) : (
                    sortedPeriods.map((period) => (
                      <tr key={period.id} className="border-t border-[color:var(--border)]">
                        <td className="px-4 py-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900">{period.periodLabel}</span>
                            <span className="text-xs text-[color:var(--text-muted)]">
                              {period.startDate.slice(0, 10)} to {period.endDate.slice(0, 10)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">{getPayrollPeriodStatusLabel(period.status)}</td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">{getPayrollPeriodNextAction(period.status) ?? 'Payroll closed'}</td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">{period.counts.runs}</td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">{period.counts.payslips}</td>
                        <td className="px-4 py-4 text-[color:var(--text-muted)]">{period.counts.inputs}</td>
                        <td className="px-4 py-4">
                          <Link href={`/app/payroll/periods/${period.id}`} className="btn-secondary no-underline">
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      ) : (
        <>
          <SectionCard
            title="Start payroll month"
            description="Choose a payroll month to open or create its period."
          >
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
              <div className="space-y-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Payroll month
                  <input
                    type="month"
                    value={selectedMonthKey}
                    onChange={(event) => {
                      setSelectedMonthKey(event.target.value);
                    }}
                    className="control-input max-w-xs"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusMessage(null);
                      setError(null);

                      if (!selectedMonthRange) {
                        setError('Select a valid payroll month.');
                        return;
                      }

                      if (selectedPeriod) {
                        router.push(`/app/payroll/periods/${selectedPeriod.id}`);
                        return;
                      }

                      const [periodYear, periodMonth] = selectedMonthKey.split('-').map((part) => Number(part));

                      startTransition(async () => {
                        try {
                          const response = await requestJson<{ period: PayrollPeriod }>('/api/tenant/payroll/periods', {
                            method: 'POST',
                            body: JSON.stringify({
                              periodYear,
                              periodMonth
                            })
                          });

                          setPeriods((current) => {
                            const remaining = current.filter((entry) => entry.id !== response.period.id);
                            return [response.period, ...remaining];
                          });
                          setStatusMessage(`Payroll period "${response.period.periodLabel}" created.`);
                          router.push(`/app/payroll/periods/${response.period.id}`);
                          router.refresh();
                        } catch (createError) {
                          setError(createError instanceof Error ? createError.message : 'Unable to create payroll period');
                        }
                      });
                    }}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending
                      ? selectedPeriod
                        ? 'Opening...'
                        : 'Creating...'
                      : selectedPeriod
                        ? `Open ${selectedMonthLabel}`
                        : `Create ${selectedMonthLabel} payroll period`}
                  </button>
                </div>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
                <p className="section-label">Preview</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">{selectedMonthLabel}</p>
                <div className="mt-4 grid gap-3 text-sm text-[color:var(--text-muted)]">
                  <p>
                    {selectedMonthRange
                      ? `${selectedMonthRange.start} to ${selectedMonthRange.end}`
                      : 'Pick a payroll month to preview the date range.'}
                  </p>
                  <p>
                    {selectedPeriod
                      ? `Existing payroll status: ${getPayrollPeriodStatusLabel(selectedPeriod.status)}`
                      : 'A new payroll period will start in the open state.'}
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Payroll months" description="Open a month to continue the payroll journey.">
            <div className="space-y-3">
              {periods.map((period) => (
                <div key={period.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{period.periodLabel}</p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {period.startDate.slice(0, 10)} to {period.endDate.slice(0, 10)}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        Stage: {getPayrollPeriodStatusLabel(period.status)}
                      </p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        Next: {getPayrollPeriodNextAction(period.status) ?? 'Payroll closed'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="status-pill-brand">{getPayrollPeriodStatusLabel(period.status)}</span>
                      <Link href={`/app/payroll/periods/${period.id}`} className="btn-secondary no-underline">
                        Continue month
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingDeletePeriod(period);
                        }}
                        disabled={pending || period.status === 'finalized'}
                        className="btn-secondary"
                      >
                        Delete month
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </>
      )}

      {pendingDeletePeriod ? (
        <ConfirmModal
          open={Boolean(pendingDeletePeriod)}
          title="Confirm payroll month deletion"
          confirmLabel={pending ? 'Deleting...' : 'Delete month'}
          confirmButtonClassName="btn-primary"
          pending={pending}
          message={
            <div className="space-y-4">
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
                <p className="text-sm font-semibold text-rose-900">{pendingDeletePeriod.periodLabel}</p>
                <p className="mt-1 text-sm text-rose-800">
                  Inputs: {pendingDeletePeriod.counts.inputs} | Runs: {pendingDeletePeriod.counts.runs} | Payslips: {pendingDeletePeriod.counts.payslips}
                </p>
              </div>
              <p>
                This month is shown here because you selected it for permanent deletion. The action removes the payroll
                period and its draft payroll data.
              </p>
            </div>
          }
          onConfirm={() => {
            deletePeriod(pendingDeletePeriod);
          }}
          onCancel={() => {
            setPendingDeletePeriod(null);
          }}
        />
      ) : null}
      <ActionFeedbackModal
        open={Boolean(statusMessage || error)}
        kind={error ? 'error' : 'success'}
        title={error ? 'Payroll action failed' : 'Payroll action completed'}
        message={error ?? statusMessage ?? ''}
        onClose={() => {
          setStatusMessage(null);
          setError(null);
        }}
      />
    </div>
  );
}
