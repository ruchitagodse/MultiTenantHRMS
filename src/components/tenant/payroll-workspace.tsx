'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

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

  const createPeriod = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/payroll/periods', {
          method: 'POST',
          body: JSON.stringify({
            periodYear,
            periodMonth
          })
        });
        setStatusMessage('Payroll period created.');
        load();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to create payroll period');
      }
    });
  };

  const deletePeriod = (period: PayrollPeriod) => {
    const confirmed = window.confirm(
      `Delete payroll period "${period.periodLabel}"? This will permanently remove its inputs, runs, and any related draft payroll data.`
    );

    if (!confirmed) {
      return;
    }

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
        title="Payroll periods and runs"
        subtitle="Freeze attendance, capture inputs, calculate payroll, review, finalize, and publish payslips."
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Payroll periods" value={periods.length} hint="Tenant-scoped monthly payroll periods." />
        <StatCard label="Finalized" value={finalizedCount} hint="Locked periods that already generated payslips." tone="success" />
        <StatCard label="Open work" value={periods.length - finalizedCount} hint="Periods still awaiting freeze, run, or approval." tone="warning" />
      </div>

      <SectionCard title="Create payroll period" description="Create one unique payroll period per month and year.">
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
            <button type="button" onClick={createPeriod} disabled={pending} className="btn-primary">
              Create period
            </button>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Payroll periods" description="Open a period to freeze inputs and operate the payroll lifecycle.">
        <div className="space-y-3">
          {periods.map((period) => (
            <div key={period.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{period.periodLabel}</p>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    {period.startDate.slice(0, 10)} to {period.endDate.slice(0, 10)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="status-pill-brand">{period.status}</span>
                  <Link href={`/app/payroll/periods/${period.id}`} className="btn-secondary no-underline">
                    Open period
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      deletePeriod(period);
                    }}
                    disabled={pending || period.status === 'finalized'}
                    className="btn-secondary"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
