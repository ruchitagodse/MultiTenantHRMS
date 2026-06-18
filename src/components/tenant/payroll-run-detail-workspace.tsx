'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';

type PayrollRunDetail = {
  id: string;
  status: string;
  payrollPeriodId: string;
  employees: Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string | null;
    status: string;
    earningsTotal: number;
    deductionsTotal: number;
    netPay: number;
  }>;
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

export function PayrollRunDetailWorkspace({ initialRun }: { initialRun: PayrollRunDetail }) {
  const [run, setRun] = useState(initialRun);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ run: PayrollRunDetail }>(`/api/tenant/payroll/runs/${run.id}`);
        setRun(response.run);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payroll run');
      }
    });
  };

  const runAction = (path: string, message: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(path, { method: 'POST' });
        setStatusMessage(message);
        load();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to update payroll run');
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll run"
        title={`Run ${run.id.slice(0, 8)}`}
        subtitle="Review calculated employee results, then approve and finalize the payroll run."
        actions={
          <Link href={`/app/payroll/periods/${run.payrollPeriodId}`} className="btn-secondary no-underline">
            Back to period
          </Link>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Run status" description="Move the run through review and finalization without recalculating finalized results.">
        <div className="flex flex-wrap gap-3">
          <span className="status-pill-brand">{run.status}</span>
          {run.status === 'draft' ? (
            <button type="button" className="btn-secondary" disabled={pending} onClick={() => { runAction(`/api/tenant/payroll/runs/${run.id}/review`, 'Payroll run reviewed.'); }}>
              Mark reviewed
            </button>
          ) : null}
          {run.status === 'reviewed' ? (
            <button type="button" className="btn-primary" disabled={pending} onClick={() => { runAction(`/api/tenant/payroll/runs/${run.id}/finalize`, 'Payroll run finalized and payslips generated.'); }}>
              Finalize payroll
            </button>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="Employee results" description="Calculated employee-level earnings, deductions, and net pay for this run.">
        <div className="space-y-3">
          {run.employees.map((employee) => (
            <div key={employee.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{employee.employeeName}</p>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    {employee.employeeCode ?? 'No employee code'} | {employee.status}
                  </p>
                </div>
                <span className="status-pill-success">Net {employee.netPay.toFixed(2)}</span>
              </div>
              <div className="mt-3 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                <p>Earnings: {employee.earningsTotal.toFixed(2)}</p>
                <p>Deductions: {employee.deductionsTotal.toFixed(2)}</p>
                <p>Net pay: {employee.netPay.toFixed(2)}</p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
