'use client';

import Link from 'next/link';
import { Fragment, useState, useTransition } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  getPayrollRunNextAction,
  getPayrollRunStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type PayrollRunDetail = {
  id: string;
  status: string;
  payrollPeriodId: string;
  payrollPeriodLabel: string;
  payrollPeriodStartDate: string;
  payrollPeriodEndDate: string;
  employees: Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string | null;
    status: string;
    attendanceSummary: {
      employeeName?: string;
      employeeCode?: string | null;
      monthDays?: number;
      workingDays?: number;
      offDays?: number;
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
        plannedAmount: number;
        creditedAmount: number;
        amount: number;
      }>;
    } | null;
    earningsTotal: number;
    deductionsTotal: number;
    netPay: number;
  }>;
};

type RunEmployeeSortField =
  | 'employeeName'
  | 'employeeCode'
  | 'status'
  | 'presentDays'
  | 'lopDays'
  | 'earningsTotal'
  | 'deductionsTotal'
  | 'netPay';

const PAGE_SIZE = 10;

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

const compareText = (left: string, right: string) =>
  left.localeCompare(right, undefined, { sensitivity: 'base' });

const buildAttendanceHref = (employeeId: string, startDate: string, endDate: string) => {
  const query = new URLSearchParams({
    fromDate: startDate.slice(0, 10),
    toDate: endDate.slice(0, 10),
    employeeId
  });

  return `/app/attendance?${query.toString()}`;
};

export function PayrollRunDetailWorkspace({ initialRun }: { initialRun: PayrollRunDetail }) {
  const [run, setRun] = useState(initialRun);
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'approve' | 'close' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [lopFilter, setLopFilter] = useState<'all' | 'high_lop' | 'clear'>('all');
  const [sortField, setSortField] = useState<RunEmployeeSortField>('employeeName');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pending, startTransition] = useTransition();
  const lopWarningEmployees = run.employees.filter((employee) => (employee.attendanceSummary?.lopDays ?? 0) >= 0.5);
  const employeeStatusOptions = Array.from(new Set(run.employees.map((employee) => employee.status))).sort(compareText);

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

  const normalizedSearch = search.trim().toLowerCase();
  const sortedEmployees = [...run.employees]
    .filter((employee) => {
      const highLop = (employee.attendanceSummary?.lopDays ?? 0) >= 0.5;
      const matchesSearch =
        normalizedSearch.length === 0 ||
        [
          employee.employeeName,
          employee.employeeCode,
          employee.status,
          employee.calculationSummary?.assignment?.salaryStructureName
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedSearch));

      const matchesStatus = statusFilter === 'all' || employee.status === statusFilter;
      const matchesLop =
        lopFilter === 'all' ||
        (lopFilter === 'high_lop' ? highLop : !highLop);

      return matchesSearch && matchesStatus && matchesLop;
    })
    .sort((left, right) => {
      const direction = sortDirection === 'asc' ? 1 : -1;

      if (sortField === 'employeeName') {
        return compareText(left.employeeName, right.employeeName) * direction;
      }

      if (sortField === 'employeeCode') {
        return compareText(left.employeeCode ?? '', right.employeeCode ?? '') * direction;
      }

      if (sortField === 'status') {
        return compareText(left.status, right.status) * direction;
      }

      if (sortField === 'presentDays') {
        return ((left.attendanceSummary?.presentDays ?? 0) - (right.attendanceSummary?.presentDays ?? 0)) * direction;
      }

      if (sortField === 'lopDays') {
        return ((left.attendanceSummary?.lopDays ?? 0) - (right.attendanceSummary?.lopDays ?? 0)) * direction;
      }

      if (sortField === 'earningsTotal') {
        return (left.earningsTotal - right.earningsTotal) * direction;
      }

      if (sortField === 'deductionsTotal') {
        return (left.deductionsTotal - right.deductionsTotal) * direction;
      }

      return (left.netPay - right.netPay) * direction;
    });

  const totalPages = Math.max(1, Math.ceil(sortedEmployees.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleEmployees = sortedEmployees.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSort = (field: RunEmployeeSortField) => {
    setPage(1);
    if (sortField === field) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortField(field);
    setSortDirection(field === 'netPay' ? 'desc' : 'asc');
  };

  const getActionConfirmation = () => {
    const highlightedNames = lopWarningEmployees.slice(0, 6).map((employee) => employee.employeeName);

    if (pendingAction === 'approve') {
      return {
        title: 'Confirm payroll approval',
        confirmLabel: 'Approve payroll',
        message: (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-sm font-semibold text-emerald-900">
                Preview employees: {run.employees.length}
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                These names are shown because they are included in the payroll preview that will be approved.
              </p>
              {highlightedNames.length > 0 ? (
                <div className="mt-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-700">
                    LOP warning records
                  </p>
                  <p className="mt-1 text-sm text-rose-700">
                    These names are highlighted because their frozen attendance shows LOP greater than or equal to 0.5.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {highlightedNames.map((name) => (
                      <span key={name} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-800">
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <p>This approves the payroll preview and moves it to the closure stage.</p>
          </div>
        )
      };
    }

    return {
      title: 'Confirm payroll closure',
      confirmLabel: 'Close payroll',
      message: (
        <div className="space-y-4">
            <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3">
              <p className="text-sm font-semibold text-violet-900">
                Employees in run: {run.employees.length}
              </p>
              <p className="mt-1 text-sm text-violet-800">
                These names are shown because they are part of the payroll run that will be finalized.
              </p>
              {highlightedNames.length > 0 ? (
                <div className="mt-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-700">
                    LOP warning records
                  </p>
                  <p className="mt-1 text-sm text-rose-700">
                    These names are highlighted because their frozen attendance shows LOP greater than or equal to 0.5.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {highlightedNames.map((name) => (
                      <span key={name} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-800">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <p>This will finalize the payroll run and generate payslips.</p>
        </div>
      )
    };
  };

  const confirmPendingAction = () => {
    if (pendingAction === 'approve') {
      setPendingAction(null);
      runAction(`/api/tenant/payroll/runs/${run.id}/review`, 'Payroll approved for closure.');
      return;
    }

    if (pendingAction === 'close') {
      setPendingAction(null);
      runAction(`/api/tenant/payroll/runs/${run.id}/finalize`, 'Payroll closed and payslips generated.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Payroll run"
        title="Payroll preview"
        subtitle={`Review employee results for ${run.payrollPeriodLabel}, approve the payroll, and then close the month.`}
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
            <button type="button" className="btn-secondary" disabled={pending} onClick={() => { setPendingAction('approve'); }}>
              Approve payroll
            </button>
          ) : null}
          {run.status === 'reviewed' ? (
            <button type="button" className="btn-primary" disabled={pending} onClick={() => { setPendingAction('close'); }}>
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
        {lopWarningEmployees.length > 0 ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
            <p className="text-sm font-semibold text-rose-900">
              LOP warning records: {lopWarningEmployees.length}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {lopWarningEmployees.slice(0, 6).map((employee) => (
                <span
                  key={employee.id}
                  className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-800"
                >
                  {employee.employeeName}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mb-4 grid gap-3 md:grid-cols-5">
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            className="control-input"
            placeholder="Search employee, code, status, or structure"
          />
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="control-input"
          >
            <option value="all">All employee statuses</option>
            {employeeStatusOptions.map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            value={lopFilter}
            onChange={(event) => {
              setLopFilter(event.target.value as 'all' | 'high_lop' | 'clear');
              setPage(1);
            }}
            className="control-input"
          >
            <option value="all">All LOP states</option>
            <option value="high_lop">LOP warning only</option>
            <option value="clear">Clear records only</option>
          </select>
          <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
            Records: {sortedEmployees.length}
          </div>
          <div className="rounded-[var(--radius-md)] border border-[color:var(--border)] px-3 py-2 text-sm text-[color:var(--text-muted)]">
            Page {currentPage} of {totalPages}
          </div>
        </div>

        <div className="table-shell overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('employeeName'); }}>Employee</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('employeeCode'); }}>Code</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('status'); }}>Status</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('presentDays'); }}>Present</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('lopDays'); }}>LOP</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('earningsTotal'); }}>Earnings</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('deductionsTotal'); }}>Deductions</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('netPay'); }}>Net pay</button></th>
                <th className="px-4 py-3 font-semibold">Navigation</th>
                <th className="px-4 py-3 font-semibold">Salary slip</th>
              </tr>
            </thead>
            <tbody>
              {visibleEmployees.map((employee) => {
                const highLop = (employee.attendanceSummary?.lopDays ?? 0) >= 0.5;
                const expanded = expandedEmployeeId === employee.id;

                return (
                  <Fragment key={employee.id}>
                    <tr
                      className={
                        highLop
                          ? 'border-t border-rose-200 bg-rose-50/40'
                          : 'border-t border-[color:var(--border)]'
                      }
                    >
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{employee.employeeName}</span>
                          {highLop ? (
                            <span className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-700">
                              LOP alert
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.employeeCode ?? 'No employee code'}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.status.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.attendanceSummary?.presentDays ?? '-'}</td>
                      <td className="px-4 py-4">
                        <span className={highLop ? 'font-semibold text-rose-700' : 'text-[color:var(--text-muted)]'}>
                          {employee.attendanceSummary?.lopDays ?? '-'}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.earningsTotal.toFixed(2)}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.deductionsTotal.toFixed(2)}</td>
                      <td className="px-4 py-4 font-semibold text-emerald-700">{employee.netPay.toFixed(2)}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={buildAttendanceHref(employee.employeeId, run.payrollPeriodStartDate, run.payrollPeriodEndDate)}
                            className="btn-secondary no-underline"
                          >
                            Attendance
                          </Link>
                          <Link href={`/app/employees/${employee.employeeId}`} className="btn-secondary no-underline">
                            Profile
                          </Link>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setExpandedEmployeeId((current) => (current === employee.id ? null : employee.id));
                          }}
                        >
                          {expanded ? 'Hide' : 'View'}
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="border-t border-[color:var(--border)] bg-white">
                        <td colSpan={10} className="px-4 py-4">
                          <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white/80 p-4">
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
                              <div className="grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-4">
                                <p>Month days: {employee.attendanceSummary.monthDays ?? '-'}</p>
                                <p>Working days: {employee.attendanceSummary.workingDays ?? '-'}</p>
                                <p>Off days: {employee.attendanceSummary.offDays ?? '-'}</p>
                                <p>Present days: {employee.attendanceSummary.presentDays ?? '-'}</p>
                                <p>Paid leave: {employee.attendanceSummary.paidLeaveDays ?? '-'}</p>
                                <p className={(employee.attendanceSummary.lopDays ?? 0) >= 0.5 ? 'font-semibold text-rose-700' : ''}>
                                  LOP days: {employee.attendanceSummary.lopDays ?? '-'}
                                </p>
                                <p>Absent days: {employee.attendanceSummary.absentDays ?? '-'}</p>
                                <p>Holiday days: {employee.attendanceSummary.holidayDays ?? '-'}</p>
                              </div>
                            ) : null}

                            {employee.calculationSummary?.lines?.length ? (
                              <div>
                                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                                  Salary lines
                                </p>
                                <div className="mt-3 table-shell overflow-x-auto">
                                  <table className="min-w-full text-sm">
                                    <thead className="bg-slate-50 text-left text-slate-600">
                                      <tr>
                                        <th className="px-4 py-3 font-semibold">Component</th>
                                        <th className="px-4 py-3 font-semibold">Code</th>
                                        <th className="px-4 py-3 font-semibold">Type</th>
                                        <th className="px-4 py-3 font-semibold">Mode</th>
                                        <th className="px-4 py-3 font-semibold">Planned</th>
                                        <th className="px-4 py-3 font-semibold">Credited</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {employee.calculationSummary.lines.map((line) => (
                                        <tr key={`${line.componentCode}-${line.componentId ?? 'custom'}`} className="border-t border-[color:var(--border)]">
                                          <td className="px-4 py-4 font-medium text-slate-900">{line.componentName}</td>
                                          <td className="px-4 py-4 text-[color:var(--text-muted)]">{line.componentCode}</td>
                                          <td className="px-4 py-4">
                                            <span className={line.componentType === 'earning' ? 'status-pill-success' : 'status-pill-neutral'}>
                                              {line.componentType}
                                            </span>
                                          </td>
                                          <td className="px-4 py-4 text-[color:var(--text-muted)]">{line.calculationMode}</td>
                                          <td className="px-4 py-4 text-[color:var(--text-muted)]">{line.plannedAmount.toFixed(2)}</td>
                                          <td className="px-4 py-4 font-semibold text-slate-900">{line.creditedAmount.toFixed(2)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ) : null}

                            <div className="grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                              <p>Earnings total: {employee.earningsTotal.toFixed(2)}</p>
                              <p>Deductions total: {employee.deductionsTotal.toFixed(2)}</p>
                              <p>Net pay: {employee.netPay.toFixed(2)}</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Showing {visibleEmployees.length} of {sortedEmployees.length} payroll results.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={currentPage <= 1}
              onClick={() => {
                setPage((current) => Math.max(1, current - 1));
              }}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={currentPage >= totalPages}
              onClick={() => {
                setPage((current) => Math.min(totalPages, current + 1));
              }}
            >
              Next
            </button>
          </div>
        </div>
      </SectionCard>

      {pendingAction ? (
        <ConfirmModal
          open={Boolean(pendingAction)}
          title={getActionConfirmation().title}
          message={getActionConfirmation().message}
          confirmLabel={getActionConfirmation().confirmLabel}
          pending={pending}
          onConfirm={confirmPendingAction}
          onCancel={() => {
            setPendingAction(null);
          }}
        />
      ) : null}
    </div>
  );
}
