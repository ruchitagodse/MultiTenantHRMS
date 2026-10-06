'use client';

import Link from 'next/link';
import { Fragment, useState, useTransition } from 'react';
import { InfoPopover, PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { getPayrollRunKpis } from '@/components/tenant/payroll-run-kpis';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import {
  GeneratedPayslipDocument,
  type GeneratedPayslipProfile
} from '@/components/shared/generated-payslip-document';
import {
  getPayrollRunNextAction,
  getPayrollRunStatusLabel
} from '@/components/tenant/payroll-workflow-utils';

type PayrollRunDetail = {
  id: string;
  status: string;
  payrollPeriodId: string;
  payrollPeriodLabel: string;
  payrollPeriodMonth: number;
  payrollPeriodYear: number;
  payrollPeriodStartDate: string;
  payrollPeriodEndDate: string;
  employees: Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string | null;
    payslipProfile: GeneratedPayslipProfile;
    status: string;
    attendanceSummary: {
      employeeName?: string;
      employeeCode?: string | null;
      monthDays?: number;
      calendarDays?: number;
      scheduledWorkingDays?: number;
      fullPeriodScheduledWorkingDays?: number;
      workingDays?: number;
      offDays?: number;
      weeklyOffDays?: number;
      payableDays?: number;
      lopDays?: number;
      workingDayPayableDays?: number;
      workingDayLopDays?: number;
      calendarDayPayableDays?: number;
      calendarDayLopDays?: number;
      employmentWindowStart?: string;
      employmentWindowEnd?: string;
      employmentWindowCalendarDays?: number;
      preJoiningNonServiceDays?: number;
      salaryEligibleCalendarDays?: number;
      salaryEligibleWorkingDays?: number;
      joiningAdjustmentDays?: number;
      exitAdjustmentDays?: number;
      halfDayDays?: number;
      paidLeaveDays?: number;
      presentDays?: number;
      absentDays?: number;
      holidayDays?: number;
      lateMarkCount?: number;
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
        prorationMethod?: 'calendar_days' | 'working_days' | 'fixed_30_days';
        monthlyAmount?: number;
        lopDays?: number;
        divisor?: number;
        lopDeduction?: number;
        salaryEligibleDays?: number;
        joiningProrationApplied?: boolean;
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

type PayrollRunEmployee = PayrollRunDetail['employees'][number];
type PayrollCalculationSummary = NonNullable<PayrollRunEmployee['calculationSummary']>;
type PayrollCalculationLine = NonNullable<PayrollCalculationSummary['lines']>[number];

type DeductionFormulaDetail = {
  label: string;
  value: string;
};

type DeductionFormulaModalState = {
  title: string;
  formula: string;
  details: DeductionFormulaDetail[];
  example: string;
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

const formatNetPay = (value: number) => value.toFixed(0);
const formatKpiMoney = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(value);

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
  const [attendanceGuideModalOpen, setAttendanceGuideModalOpen] = useState(false);
  const [deductionFormulaModal, setDeductionFormulaModal] = useState<DeductionFormulaModalState | null>(null);
  const [sortField, setSortField] = useState<RunEmployeeSortField>('employeeName');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pending, startTransition] = useTransition();
  const lopWarningEmployees = run.employees.filter((employee) => (employee.attendanceSummary?.lopDays ?? 0) >= 0.5);
  const employeeStatusOptions = Array.from(new Set(run.employees.map((employee) => employee.status))).sort(compareText);
  const kpis = getPayrollRunKpis(run.employees);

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
  const formatMoney = (value: number) => value.toFixed(2);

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

      <dl aria-label="Payroll run totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {[
          { label: 'Employees', value: kpis.employees, hint: 'Included in this run', meaning: 'Number of employees included in this payroll run. All KPI totals include the complete run and do not change with search, filters or pagination.' },
          { label: 'Total gross salary', value: kpis.gross == null ? '--' : formatKpiMoney(kpis.gross), hint: 'Before LOP and deductions', meaning: 'Total earning component amounts, including earning inputs, before LOP, joining or exit adjustments and other deductions. Uses the original amounts saved in this run. Shows -- when an older run does not contain those amounts.' },
          { label: 'Total earnings', value: formatKpiMoney(kpis.earnings), hint: 'After LOP, before other deductions', meaning: 'Total calculated earnings after applicable LOP and joining or exit adjustments, before deduction components such as PT, PF, TDS or recoveries. LOP has already reduced these earnings and is not subtracted again.' },
          { label: 'Total deductions', value: formatKpiMoney(kpis.deductions), hint: 'Includes professional tax', meaning: 'Total calculated deduction components, including PT and any configured PF, TDS or recoveries. Excludes LOP and other attendance adjustments, which are already applied to earnings.' },
          { label: 'Total PT', value: formatKpiMoney(kpis.professionalTax), hint: 'Included in deductions', meaning: 'Total professional tax deducted in this payroll run. This is part of Total deductions, not an additional deduction from payable salary.' },
          { label: 'Total payable salary', value: formatKpiMoney(kpis.payable), hint: 'Calculated net pay', primary: true, meaning: 'Total saved employee net pay: Total earnings minus Total deductions. LOP and PT are not subtracted again. This is the calculated payable amount, not confirmation that payment has been made.' }
        ].map(kpi => (
          <div key={kpi.label} className="kpi-card min-w-0">
            <dt className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">{kpi.label}</span>
              <InfoPopover content={kpi.meaning} label={`Meaning of ${kpi.label}`} align="right" />
            </dt>
            <dd className={`mt-4 break-words text-lg font-semibold tabular-nums tracking-tight ${kpi.primary ? 'text-emerald-700' : 'text-slate-900'}`}>
              {kpi.value}
            </dd>
            <dd className="mt-2 text-xs text-[color:var(--text-muted)]">{kpi.hint}</dd>
          </div>
        ))}
      </dl>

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
        description="Calculated employee-level earnings, deductions, and net pay for this run. Open the help modal to understand how attendance values affect the calculation."
      >
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Attendance totals are shown inside employee details and deduction breakdowns rather than as a summary card.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setAttendanceGuideModalOpen(true);
            }}
          >
            How attendance is used
          </button>
        </div>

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

        <div className="table-shell">
          <table className="min-w-full text-sm">
            <thead className="">
              <tr>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('employeeName'); }}>Employee</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('employeeCode'); }}>Code</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('status'); }}>Status</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('presentDays'); }}>Present</button></th>
                <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => { toggleSort('lopDays'); }}>LOP</button></th>
                <th className="px-4 py-3 font-semibold">Late marks</th>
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
                const canPreviewSalarySlip =
                  employee.status !== 'missing_assignment' && Boolean(employee.calculationSummary?.lines?.length);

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
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.attendanceSummary?.lateMarkCount ?? '-'}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.earningsTotal.toFixed(2)}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{employee.deductionsTotal.toFixed(2)}</td>
                      <td className="px-4 py-4 font-semibold text-emerald-700">{formatNetPay(employee.netPay)}</td>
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
                          disabled={!canPreviewSalarySlip}
                          title={canPreviewSalarySlip ? 'Preview the employee-facing salary slip' : 'No salary slip is available for this employee'}
                          onClick={() => {
                            setExpandedEmployeeId((current) => (current === employee.id ? null : employee.id));
                          }}
                        >
                          {canPreviewSalarySlip ? (expanded ? 'Hide slip' : 'Preview slip') : 'No slip'}
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="border-t border-[color:var(--border)] bg-white">
                        <td colSpan={11} className="px-4 py-4">
                          {(() => {
                            const attendanceSummary = employee.attendanceSummary;
                            const calculationLines: PayrollCalculationLine[] =
                              employee.calculationSummary?.lines ?? [];

                            const formatProrationMethod = (
                              method: NonNullable<PayrollCalculationLine['prorationMethod']>
                            ) => {
                              if (method === 'calendar_days') {
                                return 'Calendar days';
                              }

                              if (method === 'fixed_30_days') {
                                return 'Fixed 30 days';
                              }

                              return 'Working days';
                            };

                            const getLineBasisText = (line: PayrollCalculationLine) => {
                              if (line.componentType === 'earning' && (line.divisor ?? 0) > 0) {
                                if (line.joiningProrationApplied) {
                                  return [
                                    `Monthly amount: ${formatMoney(line.monthlyAmount ?? line.plannedAmount)}`,
                                    `Proration method: ${formatProrationMethod(line.prorationMethod ?? 'working_days')}`,
                                    `Salary-eligible days: ${formatMoney(line.salaryEligibleDays ?? 0)}`,
                                    `Divisor: ${formatMoney(line.divisor ?? 0)}`,
                                    `Proration reduction: ${formatMoney(line.lopDeduction ?? 0)}`,
                                    `Final credited amount: ${formatMoney(line.creditedAmount)}`
                                  ].join(' | ');
                                }

                                return [
                                  `Monthly amount: ${formatMoney(line.monthlyAmount ?? line.plannedAmount)}`,
                                  `Proration method: ${formatProrationMethod(line.prorationMethod ?? 'working_days')}`,
                                  `LOP days: ${formatMoney(line.lopDays ?? 0)}`,
                                  `Divisor: ${formatMoney(line.divisor ?? 0)}`,
                                  `LOP deduction: ${formatMoney(line.lopDeduction ?? 0)}`,
                                  `Final credited amount: ${formatMoney(line.creditedAmount)}`
                                ].join(' | ');
                              }

                              if (line.calculationMode === 'fixed') {
                                return `Fixed amount used before calculation: ${formatMoney(
                                  line.monthlyAmount ?? line.plannedAmount
                                )}`;
                              }

                              if (line.calculationMode === 'input_based') {
                                return `Input value used before calculation: ${formatMoney(
                                  line.monthlyAmount ?? line.creditedAmount
                                )}`;
                              }

                              return `Formula-derived amount based on the salary structure: ${formatMoney(
                                line.monthlyAmount ?? line.plannedAmount
                              )}`;
                            };

                            const getLineMethodLabel = (line: PayrollCalculationLine) => {
                              const baseLabel =
                                line.calculationMode === 'fixed'
                                  ? 'Fixed'
                                  : line.calculationMode === 'input_based'
                                    ? 'Input based'
                                    : 'Formula';

                              if (line.componentType === 'earning' && (line.divisor ?? 0) > 0) {
                                return `${baseLabel} / ${formatProrationMethod(line.prorationMethod ?? 'working_days')}`;
                              }

                              return baseLabel;
                            };

                            return (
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

                            <div className="rounded-[var(--radius-lg)] border border-slate-300 bg-slate-50 p-2">
                              <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                                Employee-facing document preview
                              </p>
                              <GeneratedPayslipDocument
                                profile={employee.payslipProfile}
                                periodLabel={run.payrollPeriodLabel}
                                payMonth={run.payrollPeriodMonth}
                                payYear={run.payrollPeriodYear}
                                lines={calculationLines}
                                grossEarnings={employee.earningsTotal}
                                totalDeductions={employee.deductionsTotal}
                                netPay={employee.netPay}
                                attendance={attendanceSummary}
                              />
                            </div>

                            <div className="border-t border-[color:var(--border)] pt-4">
                              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                                Payroll calculation audit
                              </p>
                              <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                Internal calculation details for HR review. These details are not part of the employee-facing slip above.
                              </p>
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
                                <p>Calendar days: {employee.attendanceSummary.calendarDays ?? employee.attendanceSummary.monthDays ?? '-'}</p>
                                <p>Full-period working-day divisor: {employee.attendanceSummary.fullPeriodScheduledWorkingDays ?? employee.attendanceSummary.scheduledWorkingDays ?? '-'}</p>
                                <p>Employment-window working days: {employee.attendanceSummary.workingDays ?? '-'}</p>
                                <p>Weekly off days: {employee.attendanceSummary.weeklyOffDays ?? employee.attendanceSummary.offDays ?? '-'}</p>
                                <p>Present days (full-day only): {employee.attendanceSummary.presentDays ?? '-'}</p>
                                <p>Half day days: {employee.attendanceSummary.halfDayDays ?? '-'}</p>
                                <p>Paid leave: {employee.attendanceSummary.paidLeaveDays ?? '-'}</p>
                                <p className={(employee.attendanceSummary.workingDayLopDays ?? employee.attendanceSummary.lopDays ?? 0) >= 0.5 ? 'font-semibold text-rose-700' : ''}>
                                  Working-day LOP: {employee.attendanceSummary.workingDayLopDays ?? employee.attendanceSummary.lopDays ?? '-'}
                                </p>
                                <p>Working-day payable: {employee.attendanceSummary.workingDayPayableDays ?? employee.attendanceSummary.payableDays ?? '-'}</p>
                                <p>Calendar-day payable: {employee.attendanceSummary.calendarDayPayableDays ?? '-'}</p>
                                <p>Calendar-day LOP: {employee.attendanceSummary.calendarDayLopDays ?? '-'}</p>
                                <p>Late marks: {employee.attendanceSummary.lateMarkCount ?? '-'}</p>
                                <p>Absent days: {employee.attendanceSummary.absentDays ?? '-'}</p>
                                <p>Holiday days: {employee.attendanceSummary.holidayDays ?? '-'}</p>
                                <p>Pre-joining non-service days: {employee.attendanceSummary.preJoiningNonServiceDays ?? employee.attendanceSummary.joiningAdjustmentDays ?? 0}</p>
                                <p>Salary-eligible calendar days: {employee.attendanceSummary.salaryEligibleCalendarDays ?? employee.attendanceSummary.calendarDayPayableDays ?? '-'}</p>
                                <p>Salary-eligible working days: {employee.attendanceSummary.salaryEligibleWorkingDays ?? employee.attendanceSummary.workingDayPayableDays ?? '-'}</p>
                                <p>Exit adjustment: {employee.attendanceSummary.exitAdjustmentDays ?? 0}</p>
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
                                        <th className="px-4 py-3 font-semibold">Calculation label</th>
                                        <th className="px-4 py-3 font-semibold">Code</th>
                                        <th className="px-4 py-3 font-semibold">Type</th>
                                        <th className="px-4 py-3 font-semibold">Method</th>
                                        <th className="px-4 py-3 font-semibold">Formula / basis</th>
                                        <th className="px-4 py-3 font-semibold">Planned</th>
                                        <th className="px-4 py-3 font-semibold">Actual value</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {employee.calculationSummary.lines.map((line) => (
                                        (() => {
                                          const isProratedEarning =
                                            line.componentType === 'earning' && (line.divisor ?? 0) > 0;

                                          return (
                                            <tr
                                              key={`${line.componentCode}-${line.componentId ?? 'custom'}`}
                                              className="border-t border-[color:var(--border)]"
                                            >
                                              <td className="px-4 py-4">
                                                <div className="flex flex-col">
                                                  <span className="font-medium text-slate-900">{line.componentName}</span>
                                                  <span className="text-xs text-[color:var(--text-muted)]">
                                                    This is the label used in the payroll calculation.
                                                  </span>
                                                </div>
                                              </td>
                                              <td className="px-4 py-4 text-[color:var(--text-muted)]">{line.componentCode}</td>
                                              <td className="px-4 py-4">
                                                <span
                                                  className={line.componentType === 'earning' ? 'status-pill-success' : 'status-pill-neutral'}
                                                >
                                                  {line.componentType}
                                                </span>
                                              </td>
                                              <td className="px-4 py-4 text-[color:var(--text-muted)]">{getLineMethodLabel(line)}</td>
                                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                                <div className="flex flex-col gap-1">
                                                  <span>{getLineBasisText(line)}</span>
                                                  <span className="text-xs">
                                                    Value used before calculation:{' '}
                                                    {formatMoney(
                                                      line.monthlyAmount ??
                                                        (line.calculationMode === 'input_based'
                                                          ? line.creditedAmount
                                                          : line.plannedAmount)
                                                    )}
                                                  </span>
                                                  {line.componentType === 'earning' || line.componentType === 'deduction' ? (
                                                    <button
                                                      type="button"
                                                      className="mt-1 w-fit text-left text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--brand)]"
                                                      onClick={() => {
                                                        const monthlyAmount = line.monthlyAmount ?? line.plannedAmount;
                                                        const formula = isProratedEarning
                                                          ? line.joiningProrationApplied
                                                            ? 'Joining-period amount = Monthly amount x (salary-eligible days / divisor)'
                                                            : 'LOP deduction = Monthly amount x (LOP days / divisor); final credited amount = Monthly amount - LOP deduction'
                                                          : line.componentType === 'deduction'
                                                            ? line.calculationMode === 'fixed'
                                                              ? 'Deduction value = Fixed deduction amount'
                                                              : line.calculationMode === 'input_based'
                                                                ? 'Deduction value = Entered input amount'
                                                                : 'Deduction value = Formula-derived deduction amount'
                                                            : line.calculationMode === 'input_based'
                                                              ? 'Credited amount = Entered input value'
                                                              : line.calculationMode === 'fixed'
                                                                ? 'Credited amount = Fixed monthly amount'
                                                                : 'Credited amount = Formula-derived monthly amount';

                                                    const details = isProratedEarning
                                                      ? [
                                                          { label: 'Monthly amount', value: formatMoney(monthlyAmount) },
                                                          {
                                                            label: 'Proration method',
                                                            value: formatProrationMethod(line.prorationMethod ?? 'working_days')
                                                          },
                                                          { label: 'LOP days', value: formatMoney(line.lopDays ?? 0) },
                                                          ...(line.joiningProrationApplied
                                                            ? [{ label: 'Salary-eligible days', value: formatMoney(line.salaryEligibleDays ?? 0) }]
                                                            : []),
                                                          { label: 'Divisor', value: formatMoney(line.divisor ?? 0) },
                                                          {
                                                            label: line.joiningProrationApplied ? 'Proration reduction' : 'LOP deduction',
                                                            value: formatMoney(line.lopDeduction ?? 0)
                                                          },
                                                          { label: 'Final credited amount', value: formatMoney(line.creditedAmount) }
                                                        ]
                                                      : line.componentType === 'deduction'
                                                        ? [
                                                            {
                                                              label: 'Value used before calculation',
                                                              value: formatMoney(monthlyAmount)
                                                            },
                                                            { label: 'Deduction amount', value: formatMoney(line.creditedAmount) }
                                                          ]
                                                        : [
                                                            {
                                                              label: 'Value used before calculation',
                                                              value: formatMoney(monthlyAmount)
                                                            },
                                                            { label: 'Final credited amount', value: formatMoney(line.creditedAmount) }
                                                          ];

                                                    const example = isProratedEarning
                                                      ? line.joiningProrationApplied
                                                        ? `Example: ${formatMoney(monthlyAmount)} x (${formatMoney(
                                                            line.salaryEligibleDays ?? 0
                                                          )} / ${formatMoney(line.divisor ?? 0)}) = ${formatMoney(
                                                            line.creditedAmount
                                                          )}`
                                                        : `Example: ${formatMoney(monthlyAmount)} x (${formatMoney(
                                                            line.lopDays ?? 0
                                                          )} / ${formatMoney(line.divisor ?? 0)}) = ${formatMoney(
                                                            line.lopDeduction ?? 0
                                                          )}; credited amount = ${formatMoney(line.creditedAmount)}`
                                                      : line.componentType === 'deduction'
                                                        ? line.calculationMode === 'fixed'
                                                          ? `Example: a fixed deduction amount of ${formatMoney(
                                                              line.creditedAmount
                                                            )} stays the same.`
                                                          : line.calculationMode === 'input_based'
                                                            ? `Example: the entered deduction value ${formatMoney(
                                                                line.creditedAmount
                                                              )} is used directly.`
                                                            : `Example: the salary structure formula resolves to ${formatMoney(
                                                                line.creditedAmount
                                                              )}.`
                                                        : line.calculationMode === 'fixed'
                                                          ? `Example: the fixed monthly amount of ${formatMoney(
                                                              monthlyAmount
                                                            )} is credited in full.`
                                                          : line.calculationMode === 'input_based'
                                                            ? `Example: the entered input value of ${formatMoney(
                                                                monthlyAmount
                                                              )} is credited in full.`
                                                            : `Example: the formula-derived monthly amount of ${formatMoney(
                                                                monthlyAmount
                                                              )} is credited in full.`;

                                                        setDeductionFormulaModal({
                                                          title: isProratedEarning
                                                            ? `${line.componentName} proration formula`
                                                            : line.componentType === 'deduction'
                                                              ? `${line.componentName} deduction formula`
                                                              : `${line.componentName} calculation formula`,
                                                          formula,
                                                          details,
                                                          example
                                                        });
                                                      }}
                                                    >
                                                      {isProratedEarning
                                                        ? 'View proration formula'
                                                        : line.componentType === 'deduction'
                                                          ? 'View deduction formula'
                                                          : 'View calculation formula'}
                                                    </button>
                                                  ) : null}
                                                </div>
                                              </td>
                                              <td className="px-4 py-4 text-[color:var(--text-muted)]">
                                                {formatMoney(line.monthlyAmount ?? line.plannedAmount)}
                                              </td>
                                              <td className="px-4 py-4 font-semibold text-slate-900">
                                                <div className="flex flex-col">
                                                  <span>{formatMoney(line.creditedAmount)}</span>
                                                  <span className="text-xs text-[color:var(--text-muted)]">Actual value</span>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })()
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ) : null}

                            <div className="grid gap-3 text-sm text-[color:var(--text-muted)] md:grid-cols-3">
                              <p>Earnings total: {formatMoney(employee.earningsTotal)}</p>
                              <p>Deductions total: {formatMoney(employee.deductionsTotal)}</p>
                              <p>Net pay: {formatNetPay(employee.netPay)}</p>
                            </div>
                          </div>
                            );
                          })()}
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

      {attendanceGuideModalOpen ? (
        <ConfirmModal
          open={attendanceGuideModalOpen}
          title="How attendance is used in payroll"
          message={
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-700">Attendance guide</p>
                <p className="mt-1 text-sm text-sky-900">
                  This page no longer shows a summary block at the top. Instead, the payroll details explain the
                  calculation where it matters: inside the employee breakdown and the deduction formula modal.
                </p>
              </div>
              <div className="rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4 text-sm text-[color:var(--text-muted)]">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">Formula</p>
                <p className="mt-1 font-semibold text-slate-900">
                  Component LOP deduction = Monthly amount x (LOP days / component divisor)
                </p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                  How frozen attendance feeds proration
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  Working-day LOP days = Scheduled working days - Present days - (Half day days x 0.5) - Paid leave days
                </p>
              </div>
              <div className="grid gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                    Present days
                  </p>
                  <p className="font-semibold text-slate-900">Full-day attendance only.</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                    Half day days
                  </p>
                  <p className="font-semibold text-slate-900">Counted as 0.5 and shown separately.</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                    Calendar-day LOP
                  </p>
                  <p className="font-semibold text-slate-900">
                    Actual unpaid absence inside the employment window. Pre-joining days are shown separately and are not LOP.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                    Example
                  </p>
                  <p className="font-semibold text-slate-900">24 working days, 18 present, 1 half day, 0 paid leave = 5.5 working-day LOP.</p>
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Worked example</p>
                <p className="mt-1">
                  If monthly amount is 75,000, LOP days are 5.5, and the divisor is 24, then:
                </p>
                <p className="mt-2 font-semibold">
                  75,000 x (5.5 / 24) = 17,187.50
                </p>
              </div>
              <p className="text-sm text-[color:var(--text-muted)]">
                Tip: open <span className="font-semibold text-slate-900">View proration formula</span> on an earning row
                to inspect the exact labels and values before payroll is finalized.
              </p>
            </div>
          }
          confirmLabel="Close"
          hideCancelButton
          confirmButtonClassName="btn-secondary"
          onConfirm={() => {
            setAttendanceGuideModalOpen(false);
          }}
          onCancel={() => {
            setAttendanceGuideModalOpen(false);
          }}
        />
      ) : null}

      {deductionFormulaModal ? (
        <ConfirmModal
          open={Boolean(deductionFormulaModal)}
          title={deductionFormulaModal.title}
          message={
            <div className="space-y-4">
              <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700">Formula</p>
                <p className="mt-1 text-sm font-semibold text-violet-900">{deductionFormulaModal.formula}</p>
              </div>
              <div className="grid gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-4 text-sm text-[color:var(--text-muted)] md:grid-cols-2">
                {deductionFormulaModal.details.map((detail) => (
                  <div key={`${deductionFormulaModal.title}-${detail.label}`} className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      {detail.label}
                    </p>
                    <p className="font-semibold text-slate-900">{detail.value}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Example</p>
                <p className="mt-1 font-semibold">{deductionFormulaModal.example}</p>
              </div>
              <p className="text-sm text-[color:var(--text-muted)]">
                The formula appears before finalization so you can verify the deduction basis, labels, and values first.
              </p>
            </div>
          }
          confirmLabel="Close"
          hideCancelButton
          confirmButtonClassName="btn-secondary"
          onConfirm={() => {
            setDeductionFormulaModal(null);
          }}
          onCancel={() => {
            setDeductionFormulaModal(null);
          }}
        />
      ) : null}

      {pendingAction ? (
        <ConfirmModal
          open={Boolean(pendingAction)}
          title={getActionConfirmation().title}
          message={getActionConfirmation().message}
          confirmLabel={pending ? 'Processing...' : getActionConfirmation().confirmLabel}
          pending={pending}
          onConfirm={confirmPendingAction}
          onCancel={() => {
            setPendingAction(null);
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
