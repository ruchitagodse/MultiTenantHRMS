'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import {
  getPayrollPeriodJourney,
  getPayrollPeriodNextAction,
  getPayrollPeriodProgress,
  getPayrollPeriodStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type FrozenAttendanceSummary = {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  workingDays: number;
  payableDays: number;
  lopDays: number;
  paidLeaveDays: number;
  presentDays: number;
  absentDays: number;
  holidayDays: number;
  notes: string;
};

type PayrollPeriodDetail = {
  period: {
    id: string;
    periodLabel: string;
    status: string;
    attendanceFrozenAt: string | null;
    variableInputFrozenAt: string | null;
    finalizedAt: string | null;
  };
  runs: Array<{
    id: string;
    status: string;
    runType: string;
    createdAt: string;
    employeeCount: number;
  }>;
  inputs: Array<{
    id: string;
    employeeId: string;
    employeeName: string | null;
    employeeCode: string | null;
    inputType: string;
    amountOrValue: number;
    notes: string | null;
  }>;
  payslipCount: number;
};

type EmployeeOption = {
  id: string;
  displayName: string;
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

export function PayrollPeriodDetailWorkspace({
  periodId,
  initialData,
  employeeOptions
}: {
  periodId: string;
  initialData: PayrollPeriodDetail;
  employeeOptions: EmployeeOption[];
}) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [employeeId, setEmployeeId] = useState(employeeOptions[0]?.id ?? '');
  const [inputType, setInputType] = useState('bonus');
  const [amountOrValue, setAmountOrValue] = useState('');
  const [notes, setNotes] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const frozenAttendanceInputs = data.inputs.filter((input) => input.inputType === 'attendance_summary');
  const manualInputs = data.inputs.filter((input) => input.inputType !== 'attendance_summary');

  const load = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<PayrollPeriodDetail>(`/api/tenant/payroll/periods/${periodId}`);
        setData(response);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load payroll period');
      }
    });
  };

  const runAction = (path: string, successMessage: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(path, { method: 'POST' });
        setStatusMessage(successMessage);
        load();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to complete payroll action');
      }
    });
  };

  const saveInput = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/payroll/inputs', {
          method: 'POST',
          body: JSON.stringify({
            payrollPeriodId: periodId,
            employeeId,
            inputType,
            amountOrValue: Number(amountOrValue),
            notes: notes || null
          })
        });
        setStatusMessage('Payroll input saved.');
        setAmountOrValue('');
        setNotes('');
        load();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save payroll input');
      }
    });
  };

  const deletePeriod = () => {
    const confirmed = window.confirm(
      `Delete payroll period "${data.period.periodLabel}"? This permanently removes its inputs, runs, and related draft payroll data.`
    );

    if (!confirmed) {
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/periods/${periodId}`, {
          method: 'DELETE'
        });
        router.push('/app/payroll/periods');
        router.refresh();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete payroll period');
      }
    });
  };

  const parseFrozenAttendance = (notesValue: string | null): FrozenAttendanceSummary | null => {
    if (!notesValue) {
      return null;
    }

    try {
      return JSON.parse(notesValue) as FrozenAttendanceSummary;
    } catch {
      return null;
    }
  };

  const latestRunId = data.runs[0]?.id ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll period"
        title={data.period.periodLabel}
        subtitle="Follow the monthly payroll steps in order, from attendance confirmation to closure."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/app/payroll/periods" className="btn-secondary no-underline">
              Back to periods
            </Link>
            <button
              type="button"
              onClick={deletePeriod}
              disabled={pending || data.period.status === 'finalized'}
              className="btn-secondary"
            >
              Delete period
            </button>
          </div>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Current stage"
          value={getPayrollPeriodStatusLabel(data.period.status)}
          hint="Where this month is right now in the payroll cycle."
        />
        <StatCard
          label="Next action"
          value={getPayrollPeriodNextAction(data.period.status) ?? 'Payroll closed'}
          hint="The next business action for HR to complete."
          tone={data.period.status === 'finalized' ? 'success' : 'warning'}
        />
        <StatCard
          label="Progress"
          value={`${getPayrollPeriodProgress(data.period.status)} of 5`}
          hint="Monthly steps completed for this payroll period."
          tone={data.period.status === 'finalized' ? 'success' : 'brand'}
        />
      </div>

      <SectionCard title="Payroll journey" description="Complete these monthly steps in order.">
        <div className="grid gap-3 md:grid-cols-5">
          {getPayrollPeriodJourney(data.period.status).map((step) => (
            <div
              key={step.key}
              className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
            >
              <p
                className={`text-xs uppercase tracking-[0.18em] ${
                  step.state === 'complete'
                    ? 'text-emerald-600'
                    : step.state === 'current'
                      ? 'text-[color:var(--brand)]'
                      : 'text-[color:var(--text-soft)]'
                }`}
              >
                {step.state === 'complete'
                  ? 'Completed'
                  : step.state === 'current'
                    ? 'Current step'
                    : 'Pending'}
              </p>
              <p className="mt-2 font-semibold text-slate-900">{step.label}</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">{step.description}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {data.period.status === 'open' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                runAction(
                  `/api/tenant/payroll/periods/${periodId}/freeze-attendance`,
                  'Attendance confirmed for payroll.'
                );
              }}
            >
              Confirm attendance
            </button>
          ) : null}
          {data.period.status === 'attendance_frozen' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                runAction(
                  `/api/tenant/payroll/periods/${periodId}/freeze-inputs`,
                  'Payroll adjustments locked.'
                );
              }}
            >
              Lock adjustments
            </button>
          ) : null}
          {data.period.status === 'input_frozen' ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                runAction(
                  `/api/tenant/payroll/periods/${periodId}/run`,
                  'Payroll preview generated.'
                );
              }}
            >
              Generate payroll preview
            </button>
          ) : null}
          {data.period.status === 'draft_calculated' && latestRunId ? (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => {
                runAction(
                  `/api/tenant/payroll/runs/${latestRunId}/review`,
                  'Payroll approved for closure.'
                );
              }}
            >
              Approve payroll
            </button>
          ) : null}
          {data.period.status === 'reviewed' ? (
            <p className="text-sm text-[color:var(--text-muted)]">
              The payroll preview is approved. Open the latest run to close payroll and publish payslips.
            </p>
          ) : null}
          {data.period.status === 'finalized' ? (
            <p className="text-sm text-emerald-700">This payroll period is closed.</p>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="Additional payroll inputs" description="Capture bonuses, deductions, and other payroll inputs for this month.">
        <div className="grid gap-4 md:grid-cols-4">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee
            <select value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); }} className="control-input">
              {employeeOptions.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Input type
            <input value={inputType} onChange={(event) => { setInputType(event.target.value); }} className="control-input" />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Amount
            <input value={amountOrValue} onChange={(event) => { setAmountOrValue(event.target.value); }} className="control-input" />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Notes
            <input value={notes} onChange={(event) => { setNotes(event.target.value); }} className="control-input" />
          </label>
        </div>
        <div className="mt-4">
          <button type="button" onClick={saveInput} disabled={pending || !employeeId || !amountOrValue} className="btn-primary">
            Save input
          </button>
        </div>
      </SectionCard>

      <SectionCard
        title="Frozen attendance summary"
        description="Attendance, leave, holidays, and payable days are snapshotted when attendance is frozen. Unpaid absences are treated as LOP for payroll."
      >
        {frozenAttendanceInputs.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">
            Attendance has not been frozen yet for this payroll period.
          </p>
        ) : (
          <div className="space-y-3">
            {frozenAttendanceInputs.map((input) => {
              const summary = parseFrozenAttendance(input.notes);

              return (
                <div
                  key={input.id}
                  className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {summary?.employeeName ?? input.employeeName ?? input.employeeId}
                      </p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {summary?.employeeCode ?? input.employeeCode ?? 'No employee code'}
                      </p>
                    </div>
                    <span className="status-pill-brand">
                      Payable {summary?.payableDays ?? input.amountOrValue}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                    <p>Working days: {summary?.workingDays ?? '-'}</p>
                    <p>Present days: {summary?.presentDays ?? '-'}</p>
                    <p>Paid leave days: {summary?.paidLeaveDays ?? '-'}</p>
                    <p>LOP days: {summary?.lopDays ?? '-'}</p>
                    <p>Absent days: {summary?.absentDays ?? '-'}</p>
                    <p>Holiday days: {summary?.holidayDays ?? '-'}</p>
                  </div>
                  {summary?.notes ? (
                    <p className="mt-3 text-sm text-[color:var(--text-muted)]">{summary.notes}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Captured payroll inputs"
        description="Manual employee-period payroll inputs saved for this period, excluding the frozen attendance snapshot."
      >
        {manualInputs.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">
            No additional payroll inputs have been captured yet.
          </p>
        ) : (
          <div className="space-y-3">
            {manualInputs.map((input) => (
              <div
                key={input.id}
                className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {input.employeeName ?? input.employeeId}
                    </p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {input.employeeCode ?? 'No employee code'} | {input.inputType}
                    </p>
                  </div>
                  <span className="status-pill-brand">{input.amountOrValue.toFixed(2)}</span>
                </div>
                {input.notes ? (
                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">{input.notes}</p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Payroll preview" description="Open the month's calculated preview to review and approve payroll.">
        <div className="space-y-3">
          {data.runs.length === 0 ? (
            <p className="text-sm text-[color:var(--text-muted)]">No payroll preview has been generated yet.</p>
          ) : (
            data.runs.map((run) => (
              <div key={run.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">Payroll preview</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {run.status === 'draft'
                        ? 'Ready for approval'
                        : run.status === 'reviewed'
                          ? 'Approved for closure'
                          : run.status === 'finalized'
                            ? 'Payroll closed'
                            : run.status}{' '}
                      | {run.employeeCount} employees
                    </p>
                  </div>
                  <Link href={`/app/payroll/runs/${run.id}`} className="btn-secondary no-underline">
                    Review preview
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}
