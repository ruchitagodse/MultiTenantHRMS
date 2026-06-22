'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import {
  getPayrollRunNextAction,
  getPayrollRunStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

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
    attendanceSummary: {
      employeeName?: string;
      employeeCode?: string | null;
      workingDays?: number;
      payableDays?: number;
      lopDays?: number;
      paidLeaveDays?: number;
      presentDays?: number;
      absentDays?: number;
      holidayDays?: number;
      notes?: string;
    } | null;
    calculationSummary: {
      reason?: string;
      assignment?: {
        id: string;
        salaryStructureId: string;
        salaryStructureName: string;
        monthlyGross: number;
        monthlyCtc: number | null;
      };
      lines?: Array<{
        componentId: string | null;
        componentName: string;
        componentCode: string;
        componentType: 'earning' | 'deduction';
        calculationMode: 'fixed' | 'formula' | 'input_based';
        amount: number;
      }>;
    } | null;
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
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);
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
        title="Payroll preview"
        subtitle="Review employee results, approve the payroll, and then close the month."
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
          <span className="status-pill-brand">{getPayrollRunStatusLabel(run.status)}</span>
          {run.status === 'draft' ? (
            <button type="button" className="btn-secondary" disabled={pending} onClick={() => { runAction(`/api/tenant/payroll/runs/${run.id}/review`, 'Payroll approved for closure.'); }}>
              Approve payroll
            </button>
          ) : null}
          {run.status === 'reviewed' ? (
            <button type="button" className="btn-primary" disabled={pending} onClick={() => { runAction(`/api/tenant/payroll/runs/${run.id}/finalize`, 'Payroll closed and payslips generated.'); }}>
              Close payroll
            </button>
          ) : null}
          {getPayrollRunNextAction(run.status) ? (
            <p className="text-sm text-[color:var(--text-muted)]">
              Next: {getPayrollRunNextAction(run.status)}
            </p>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Employee results"
        description="Calculated employee-level earnings, deductions, and net pay for this run. Attendance snapshot values already treat unpaid absences as LOP."
      >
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
                <div className="flex flex-wrap items-center gap-2">
                  <span className="status-pill-success">Net {employee.netPay.toFixed(2)}</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setExpandedEmployeeId((current) => (current === employee.id ? null : employee.id));
                    }}
                  >
                    {expandedEmployeeId === employee.id ? 'Hide salary slip' : 'View salary slip'}
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                <p>Earnings: {employee.earningsTotal.toFixed(2)}</p>
                <p>Deductions: {employee.deductionsTotal.toFixed(2)}</p>
                <p>Net pay: {employee.netPay.toFixed(2)}</p>
              </div>
              {expandedEmployeeId === employee.id ? (
                <div className="mt-4 space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white/70 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Salary slip preview
                      </p>
                      <p className="mt-1 text-base font-semibold text-slate-900">
                        {employee.employeeName}
                      </p>
                    </div>
                    <span className="status-pill-brand">
                      {employee.calculationSummary?.assignment?.salaryStructureName ?? 'No structure'}
                    </span>
                  </div>

                  {employee.calculationSummary?.reason ? (
                    <p className="text-sm text-amber-700">{employee.calculationSummary.reason}</p>
                  ) : null}

                  {employee.calculationSummary?.assignment ? (
                    <div className="grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                      <p>Monthly Gross: {employee.calculationSummary.assignment.monthlyGross.toFixed(2)}</p>
                      <p>
                        Monthly CTC:{' '}
                        {employee.calculationSummary.assignment.monthlyCtc?.toFixed(2) ?? 'Not set'}
                      </p>
                      <p>Structure: {employee.calculationSummary.assignment.salaryStructureName}</p>
                    </div>
                  ) : null}

                  {employee.attendanceSummary ? (
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Attendance snapshot
                      </p>
                      <div className="mt-2 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                        <p>Working days: {employee.attendanceSummary.workingDays ?? '-'}</p>
                        <p>Present days: {employee.attendanceSummary.presentDays ?? '-'}</p>
                        <p>Paid leave: {employee.attendanceSummary.paidLeaveDays ?? '-'}</p>
                        <p>LOP days: {employee.attendanceSummary.lopDays ?? '-'}</p>
                        <p>Absent days: {employee.attendanceSummary.absentDays ?? '-'}</p>
                        <p>Holiday days: {employee.attendanceSummary.holidayDays ?? '-'}</p>
                      </div>
                    </div>
                  ) : null}

                  {employee.calculationSummary?.lines?.length ? (
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Salary lines
                      </p>
                      <div className="mt-3 space-y-2">
                        {employee.calculationSummary.lines.map((line) => (
                          <div
                            key={`${line.componentCode}-${line.componentId ?? 'custom'}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
                          >
                            <div>
                              <p className="font-medium text-slate-900">{line.componentName}</p>
                              <p className="text-[color:var(--text-muted)]">
                                {line.componentCode} | {line.componentType} | {line.calculationMode}
                              </p>
                            </div>
                            <span className={line.componentType === 'earning' ? 'status-pill-success' : 'status-pill-neutral'}>
                              {line.amount.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                    <p>Earnings total: {employee.earningsTotal.toFixed(2)}</p>
                    <p>Deductions total: {employee.deductionsTotal.toFixed(2)}</p>
                    <p>Net pay: {employee.netPay.toFixed(2)}</p>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
