'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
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

export function PayrollWorkspace({ initialPeriods }: { initialPeriods?: PayrollPeriod[] | null }) {
  const router = useRouter();
  const [periods, setPeriods] = useState<PayrollPeriod[]>(initialPeriods ?? []);
  const [periodYear, setPeriodYear] = useState(new Date().getUTCFullYear());
  const [periodMonth, setPeriodMonth] = useState(new Date().getUTCMonth() + 1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeletePeriod, setPendingDeletePeriod] = useState<PayrollPeriod | null>(null);
  const [pending, startTransition] = useTransition();

  const load = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ periods: PayrollPeriod[] }>('/api/tenant/payroll/periods');
        setPeriods(response.periods);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payroll periods');
      }
    });
  };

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

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Payroll months" value={periods.length} hint="All month-by-month payroll cycles for this tenant." />
        <StatCard label="Closed" value={finalizedCount} hint="Payroll periods already completed and locked." tone="success" />
        <StatCard label="In progress" value={periods.length - finalizedCount} hint="Months still waiting on payroll steps." tone="warning" />
      </div>

      <SectionCard
        title="Start payroll month"
        description="Create a payroll period for the selected month and continue the remaining payroll stages from there."
      >
        <div className="grid gap-4 md:grid-cols-3">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Year
            <input type="number" value={periodYear} onChange={(event) => { setPeriodYear(Number(event.target.value)); }} className="control-input" />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Month
            <input type="number" min="1" max="12" value={periodMonth} onChange={(event) => { setPeriodMonth(Number(event.target.value)); }} className="control-input" />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setStatusMessage(null);
                setError(null);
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
              Create payroll period
            </button>
          </div>
        </div>
        <p className="mt-4 text-sm text-[color:var(--text-muted)]">
          This creates the payroll month directly. You can open the month afterwards to continue the payroll journey.
        </p>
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

      {pendingDeletePeriod ? (
        <ConfirmModal
          open={Boolean(pendingDeletePeriod)}
          title="Confirm payroll month deletion"
          confirmLabel="Delete month"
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
    </div>
  );
}
