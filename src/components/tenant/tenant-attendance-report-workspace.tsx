'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import {
  PageHeader,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getTenantMonthlyAttendanceReportData } from '@/modules/attendance';
import { LopReportSendButton } from '@/components/tenant/lop-report-send-button';

type TenantAttendanceReportWorkspaceProps = {
  data: Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>;
};

type AttendanceReportRow = TenantAttendanceReportWorkspaceProps['data']['rows'][number];
type PayrollAttendanceReportRow = NonNullable<TenantAttendanceReportWorkspaceProps['data']['payrollFreeze']>['rows'][number];
type ReportDisplayOption = 'attendance' | 'login' | 'logout' | 'break' | 'totalWork' | 'workMode';

const displayOptionMeta: Array<{ key: ReportDisplayOption; label: string }> = [
  { key: 'attendance', label: 'Attendance' },
  { key: 'login', label: 'Login' },
  { key: 'logout', label: 'Logout' },
  { key: 'break', label: 'Break' },
  { key: 'totalWork', label: 'Total work' },
  { key: 'workMode', label: 'Work mode' }
];

const toCsvValue = (value: string | number | null | undefined) =>
  `"${String(value ?? '').replaceAll('"', '""')}"`;

const formatNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

const formatMinutesAsHours = (minutes: number) => {
  const safeMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const remainingMinutes = safeMinutes % 60;
  return `${hours}h ${String(remainingMinutes).padStart(2, '0')}m`;
};

const formatWorkMode = (workMode: AttendanceReportRow['cells'][number]['workMode']) => {
  if (workMode === 'wfo') {
    return 'Office';
  }

  if (workMode === 'wfh') {
    return 'WFH';
  }

  return '--';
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

const getStatusClassName = (code: string, frozen = false) => {
  if (frozen) {
    return 'bg-slate-100 text-slate-500';
  }

  if (code.startsWith('HD/')) {
    return 'bg-transparent text-slate-700';
  }

  if (code === 'HD / LM') {
    return 'bg-orange-50 text-orange-700';
  }

  if (code === 'P / LM' || code === 'LOP' || code === 'A' || code.includes('/LOP')) {
    return 'bg-rose-50 text-rose-700';
  }

  switch (code) {
    case 'P':
      return 'bg-emerald-50 text-emerald-700';
    case 'PL':
    case 'SL':
    case 'CL':
      return 'bg-sky-50 text-sky-700';
    case 'HD':
      return 'bg-amber-50 text-amber-700';
    case 'WO':
    case 'NH':
      return 'bg-indigo-50 text-indigo-700';
    default:
      return 'bg-white text-slate-400';
  }
};

const getCombinedLeaveBackground = (code: string) =>
  code === 'LOP' || code === 'HLOP'
    ? 'linear-gradient(135deg, #fffbeb 0%, #fffbeb 50%, #fff1f2 50%, #fff1f2 100%)'
    : 'linear-gradient(135deg, #fffbeb 0%, #fffbeb 50%, #f0f9ff 50%, #f0f9ff 100%)';

const renderAttendanceCode = (code: string) => {
  if (code === 'P / LM') {
    return (
      <span
        className="absolute inset-0 block h-full w-full overflow-hidden text-xs font-bold"
        style={{
          background:
            'linear-gradient(135deg, #ecfdf5 0%, #ecfdf5 50%, #fff1f2 50%, #fff1f2 100%)'
        }}
        aria-label={code}
      >
        <span className="absolute left-2 top-1 text-emerald-700">P</span>
        <span className="absolute bottom-1 right-2 text-rose-700">LM</span>
      </span>
    );
  }

  if (!code.startsWith('HD/')) {
    return code;
  }

  const leaveCode = code.split('/')[1] ?? 'LEAVE';

  return (
    <span
      className="absolute inset-0 block h-full w-full overflow-hidden text-xs font-bold"
      style={{ background: getCombinedLeaveBackground(leaveCode) }}
      aria-label={code}
    >
      <span className="absolute left-2 top-1 text-amber-700">HD</span>
      <span
        className={`absolute bottom-1 right-2  ${
          leaveCode === 'LOP' || leaveCode === 'HLOP' ? 'text-rose-700' : 'text-sky-700'
        }`}
      >
        {leaveCode}
      </span>
    </span>
  );
};

const getCellHref = (
  employeeId: string,
  dateKey: string,
  code: string,
  isLateMarkPenalty: boolean
) => {
  if (!code || code === 'WO' || code === 'NH') {
    return null;
  }

  if (
    code.includes('PL') ||
    code.includes('SL') ||
    code.includes('CL') ||
    ((code === 'LOP' || code === 'HLOP') && !isLateMarkPenalty)
  ) {
    return `/app/employees/${employeeId}?tab=leave`;
  }

  const params = new URLSearchParams({
    employeeId,
    fromDate: dateKey,
    toDate: dateKey
  });

  return `/app/attendance?${params.toString()}`;
};

const getCellValue = (
  cell: AttendanceReportRow['cells'][number],
  option: ReportDisplayOption
) => {
  if (option === 'attendance') {
    return cell.code;
  }

  if (option === 'login') {
    return cell.loginTimeLabel;
  }

  if (option === 'logout') {
    return cell.logoutTimeLabel;
  }

  if (option === 'totalWork') {
    return cell.totalWorkedLabel;
  }

  if (option === 'workMode') {
    return formatWorkMode(cell.workMode);
  }

  return cell.breakTimeLabel;
};

const getDetailCellClassName = (
  cell: AttendanceReportRow['cells'][number],
  option: ReportDisplayOption,
  frozen = false
) => {
  if (option === 'attendance') {
    return getStatusClassName(cell.code, frozen);
  }

  if (option === 'login' && cell.isLateLogin) {
    return frozen ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-800';
  }

  if (option === 'totalWork' && cell.isTotalWorkExceeded) {
    return frozen ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-800';
  }

  if (option === 'break' && cell.isLongBreak) {
    return frozen ? 'bg-slate-100 text-slate-500' : 'bg-rose-50 text-rose-700';
  }

  return frozen ? 'bg-slate-50 text-slate-500' : 'bg-white text-slate-700';
};

const getRowDisplayName = (
  row: AttendanceReportRow | PayrollAttendanceReportRow
) => ('displayName' in row ? row.displayName : row.employeeName);

export function TenantAttendanceReportWorkspace({
  data
}: TenantAttendanceReportWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [month, setMonth] = useState(data.filters.month);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [legendOpen, setLegendOpen] = useState(false);
  const [readOnlyTooltipCell, setReadOnlyTooltipCell] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'approve-payroll' | 'absence-warning' | null>(null);
  const [absenceWarningText, setAbsenceWarningText] = useState('');
  const [displayOptions, setDisplayOptions] = useState<Record<ReportDisplayOption, boolean>>({
    attendance: true,
    login: false,
    logout: false,
    break: false,
    totalWork: false,
    workMode: true
  });
  const payrollPeriodsHref = '/app/payroll/periods';
  const payrollFreeze = data.payrollFreeze ?? null;
  const payrollFreezeRows = payrollFreeze?.rows ?? null;
  const hasPayrollWorkflow = Boolean(payrollFreeze);
  const isPayrollFinalized = payrollFreeze?.status === 'finalized';
  const isAttendanceReadOnly = payrollFreeze != null && payrollFreeze.status !== 'open';
  const payrollMonthHref = payrollFreeze ? `/app/payroll/periods/${payrollFreeze.payrollPeriodId}` : payrollPeriodsHref;
  const reportRows: Array<AttendanceReportRow> = data.rows;
  const rowsWithAbsence = reportRows.filter((row) => row.summary.absent > 0);
  const totalAbsentDays = rowsWithAbsence.reduce((total, row) => total + row.summary.absent, 0);

  const selectedDisplayOptions = useMemo(
    () => displayOptionMeta.filter((option) => displayOptions[option.key]),
    [displayOptions]
  );

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          reportRows
            .map((row) => row.departmentName?.trim())
            .filter((value): value is string => Boolean(value))
        )
      ).sort((left, right) => left.localeCompare(right)),
    [reportRows]
  );

  const visibleRows = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return reportRows.filter((row) => {
      const displayName = getRowDisplayName(row);
      const matchesSearch =
        !searchTerm ||
        displayName.toLowerCase().includes(searchTerm) ||
        (row.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
        (row.departmentName ?? '').toLowerCase().includes(searchTerm);
      const matchesDepartment = !department || row.departmentName === department;

      return matchesSearch && matchesDepartment;
    });
  }, [reportRows, department, search]);
  const liveVisibleRows = visibleRows;
  const frozenVisibleRows = useMemo(
    () =>
      payrollFreezeRows
        ? payrollFreezeRows.filter((row) => {
            const searchTerm = search.trim().toLowerCase();
            const displayName = getRowDisplayName(row);
            const matchesSearch =
              !searchTerm ||
              displayName.toLowerCase().includes(searchTerm) ||
              (row.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
              (row.departmentName ?? '').toLowerCase().includes(searchTerm);
            const matchesDepartment = !department || row.departmentName === department;

            return matchesSearch && matchesDepartment;
          })
        : [],
    [payrollFreezeRows, department, search]
  );

  const totals = useMemo(
    () =>
      visibleRows.reduce(
        (summary, row) => ({
          workingDays: summary.workingDays + row.summary.workingDays,
          presentAdjustedLeaves:
            summary.presentAdjustedLeaves + row.summary.presentAdjustedLeaves,
          absent: summary.absent + row.summary.absent,
          halfDay: summary.halfDay + row.summary.halfDay,
          lop: summary.lop + row.summary.lop
        }),
        {
          workingDays: 0,
          presentAdjustedLeaves: 0,
          absent: 0,
          halfDay: 0,
          lop: 0
        }
      ),
    [visibleRows]
  );

  const applyMonth = () => {
    const params = new URLSearchParams();

    if (month) {
      params.set('month', month);
    }

    startTransition(() => {
      router.push(`/app/attendance/report?${params.toString()}`);
    });
  };

  const openApproveForPayroll = () => {
    setStatusMessage(null);
    setError(null);
    setAbsenceWarningText('');
    setPendingAction(rowsWithAbsence.length > 0 ? 'absence-warning' : 'approve-payroll');
  };

  const approveForPayroll = (allowAbsenceOverride = false) => {
    if (rowsWithAbsence.length > 0 && !allowAbsenceOverride) {
      setAbsenceWarningText('');
      setPendingAction('absence-warning');
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson('/api/tenant/attendance/report/finalize', {
          method: 'POST',
          body: JSON.stringify({ month: data.filters.month })
        });
        setPendingAction(null);
        setStatusMessage('Attendance approved for payroll. The summary is ready in payroll for final confirmation.');
        router.refresh();
      } catch (approveError) {
        setError(approveError instanceof Error ? approveError.message : 'Unable to approve attendance for payroll');
      }
    });
  };

  const downloadCsv = () => {
    const csvRows: Array<Array<string | number | null | undefined>> = [
      [
        '',
        ...data.days.map((day) => day.weekday),
        'Workday count - WFH',
        'Workday count - WFO',
        'Working days',
        'Present + adjusted leaves',
        'Absent',
        'Half day count',
        'LOP',
        'Late marks',
        'Exceeded work hours'
      ],
      [
        'Employee Name',
        ...data.days.map((day) => day.dayNumber),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        ''
      ],
      ...liveVisibleRows.flatMap((row) =>
        (selectedDisplayOptions.length ? selectedDisplayOptions : [displayOptionMeta[0]]).map((option) => [
          `${getRowDisplayName(row)} - ${option.label}`,
          ...row.cells.map((cell) => getCellValue(cell, option.key)),
          option.key === 'attendance' ? row.summary.workingDays : '',
          option.key === 'attendance' ? row.summary.wfhWorkdays : '',
          option.key === 'attendance' ? row.summary.wfoWorkdays : '',
          option.key === 'attendance' ? formatNumber(row.summary.presentAdjustedLeaves) : '',
          option.key === 'attendance' ? formatNumber(row.summary.absent) : '',
          option.key === 'attendance' ? formatNumber(row.summary.halfDay) : '',
          option.key === 'attendance' ? row.summary.lop : '',
          option.key === 'attendance' ? row.summary.lateMarkCount : '',
          option.key === 'attendance'
            ? `${row.summary.exceededWorkDayCount} days / ${row.summary.totalExceededWorkLabel}`
            : ''
        ])
      ),
      [''],
      ['Leave type', 'Meaning', 'Explanation'],
      ...data.legend.map((item) => [item.code, item.meaning, item.explanation])
    ];

    const csv = csvRows.map((row) => row.map(toCsvValue).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `attendance-report-${data.filters.month}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        label="Attendance"
        title="Attendance Report"
        subtitle={
          isAttendanceReadOnly
            ? `Read-only attendance matrix and frozen summary for ${data.filters.monthLabel}.`
            : `Month-wise attendance matrix for ${data.filters.monthLabel}.`
        }
        actions={
          isAttendanceReadOnly ? (
            <div className="flex flex-wrap gap-3">
              <LopReportSendButton month={data.filters.month} />
              <Link href={payrollPeriodsHref} className="btn-secondary no-underline">
                Payroll months
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  downloadCsv();
                }}
              >
                Export
              </button>
              <LopReportSendButton month={data.filters.month} />
              <Link href={payrollPeriodsHref} className="btn-secondary no-underline">
                Payroll months
              </Link>
            </div>
          )
        }
      />

      {isAttendanceReadOnly ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {data.dailyDetailsAvailable
            ? 'Attendance and totals are shown from the saved payroll checkpoint.'
            : 'Totals are shown from the saved payroll checkpoint. Daily details are unavailable for this older checkpoint.'}
        </div>
      ) : null}

      {hasPayrollWorkflow && !isPayrollFinalized ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Payroll has already been generated for this month. If attendance needs to change, revert or recalculate
              it from the payroll month before finalizing.
            </p>
            <Link href={payrollMonthHref} className="btn-secondary no-underline">
              Open payroll month
            </Link>
          </div>
        </div>
      ) : null}

      <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Report codes</p>
              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                Hover codes in the report or open the full reference.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary !rounded-full !px-4 !py-2"
              title="View attendance code meanings"
              onClick={() => {
                setLegendOpen(true);
              }}
            >
              Codes
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Employees"
              value={visibleRows.length}
              hint="Employees visible after current filters."
              tone="brand"
            />
            <StatCard
              label="Working days"
              value={totals.workingDays}
              hint="Visible employee working-day cells excluding weekly offs and holidays."
              tone="neutral"
            />
            <StatCard
              label="Present + leaves"
              value={formatNumber(totals.presentAdjustedLeaves)}
              hint="Present attendance plus approved paid leave days. HD counts as 0.5."
              tone="success"
            />
            <StatCard
              label="LOP"
              value={totals.lop}
              hint="Working days minus payable attendance and approved paid leave."
              tone="warning"
            />
          </div>

          <SectionCard
            title="Monthly attendance matrix"
            description={
              payrollFreezeRows
              ? isAttendanceReadOnly
                ? 'The live attendance matrix is read-only. The frozen payroll snapshot appears below for review.'
                : 'The live attendance matrix stays here, and the frozen payroll snapshot appears below for review.'
                : hasPayrollWorkflow
                  ? 'This month already has a payroll snapshot, but the attendance report stays on the live matrix until payroll is finalized.'
                  : 'Daily attendance codes are shown exactly in the month-wise matrix format used for payroll review.'
            }
            actions={
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="month"
                  value={month}
                  onChange={(event) => {
                    setMonth(event.target.value);
                  }}
                  className="control-input w-44"
                />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={pending}
                  onClick={applyMonth}
                >
                  {pending ? 'Loading...' : 'Apply'}
                </button>
                {!hasPayrollWorkflow ? (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={pending}
                    onClick={openApproveForPayroll}
                  >
                    Approve for payroll
                  </button>
                ) : (
                  <Link href={payrollMonthHref} className="btn-secondary no-underline">
                    Open payroll month
                  </Link>
                )}
              </div>
            }
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                placeholder="Search employees"
                className="control-input min-w-0"
              />
              <select
                value={department}
                onChange={(event) => {
                  setDepartment(event.target.value);
                }}
                className="control-input min-w-0"
              >
                <option value="">All departments</option>
                {departments.map((departmentName) => (
                  <option key={departmentName} value={departmentName}>
                    {departmentName}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-3 xl:col-span-2">
                {displayOptionMeta.map((option) => (
                  <label
                    key={option.key}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm font-medium text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={displayOptions[option.key]}
                      onChange={(event) => {
                        setDisplayOptions((current) => ({
                          ...current,
                          [option.key]: event.target.checked
                        }));
                      }}
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs text-[color:var(--text-muted)]">
              <span className="status-pill-warning">
                {data.warningRules.lateMarkPolicyLabel}
              </span>
              <span className="status-pill-warning">
                Break warning above {data.warningRules.breakWarningMinutes} min
              </span>
            </div>

            <div className="mt-5 max-h-[calc(100vh-13rem)] overflow-auto rounded-2xl border border-[color:var(--border)] bg-white">
              <table className="min-w-max border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-40 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-semibold text-slate-900">
                      &nbsp;
                    </th>
                    {data.days.map((day) => (
                      <th
                        key={`weekday-${day.dateKey}`}
                        className="sticky top-0 z-30 border-b border-r border-[color:var(--border-soft)] bg-white px-3 py-2 text-center text-xs font-semibold text-[color:var(--text-muted)]"
                      >
                        {day.weekday}
                      </th>
                    ))}
                    <th
                      colSpan={2}
                      className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900"
                    >
                      Workday count
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Working days
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Present + adjusted leaves
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Absent
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Half day count
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      LOP
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Late marks
                    </th>
                    <th className="sticky top-0 z-30 border-b border-r border-[color:var(--border)] bg-white px-4 py-2 text-center text-xs font-semibold text-slate-900">
                      Exceeded work hours
                    </th>
                  </tr>
                  <tr>
                    <th className="sticky left-0 top-[2.375rem] z-40 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-semibold text-slate-900">
                      Employee Name
                    </th>
                    {data.days.map((day) => (
                      <th
                        key={`day-${day.dateKey}`}
                        className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border-soft)] bg-white px-3 py-2 text-center text-xs font-semibold text-slate-900"
                      >
                        {day.dayNumber}
                      </th>
                    ))}
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2 text-center text-[10px] font-semibold text-slate-700">
                      WFH
                    </th>
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2 text-center text-[10px] font-semibold text-slate-700">
                      WFO
                    </th>
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                    <th className="sticky top-[2.375rem] z-30 border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {liveVisibleRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={data.days.length + 10}
                        className="px-4 py-8 text-center text-[color:var(--text-muted)]"
                      >
                        No employees match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    liveVisibleRows.flatMap((row) => {
                      const activeOptions = selectedDisplayOptions.length
                        ? selectedDisplayOptions
                        : [displayOptionMeta[0]];

                      return activeOptions.map((option, optionIndex) => (
                        <tr key={`${row.employeeId}-${option.key}`}>
                          <th
                            className="sticky left-0 z-10 min-w-60 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-medium text-slate-900"
                          >
                            {optionIndex === 0 ? (
                              <>
                                <span className="block">{getRowDisplayName(row)}</span>
                                <span className="mt-1 block text-xs font-normal text-[color:var(--text-muted)]">
                                  {[row.employeeCode, row.departmentName]
                                    .filter((value): value is string => Boolean(value))
                                    .join(' / ') || 'No department'}
                                </span>
                              </>
                            ) : null}
                            <span
                              className={[
                                'block text-xs font-semibold uppercase text-[color:var(--text-soft)]',
                                optionIndex === 0 ? 'mt-2' : ''
                              ].join(' ')}
                            >
                              {option.label}
                            </span>
                          </th>
                          {row.cells.map((cell) => (
                            <td
                              key={`${row.employeeId}-${option.key}-${cell.dateKey}`}
                              className={[
                                'h-11 min-w-14 border-b border-r border-[color:var(--border-soft)] text-center text-xs font-semibold',
                                isAttendanceReadOnly ? 'relative cursor-not-allowed' : '',
                                (cell.code.startsWith('HD/') || cell.code === 'P / LM')
                                  ? isAttendanceReadOnly
                                    ? 'relative p-0'
                                    : 'relative overflow-hidden p-0'
                                  : 'px-2',
                                getDetailCellClassName(cell, option.key, false)
                              ].join(' ')}
                              onClick={isAttendanceReadOnly ? () => {
                                const tooltipKey = `${row.employeeId}-${option.key}-${cell.dateKey}`;
                                setReadOnlyTooltipCell((current) =>
                                  current === tooltipKey ? null : tooltipKey
                                );
                              } : undefined}
                              title={
                                isAttendanceReadOnly
                                  ? 'Attendance is frozen. No changes can be made.'
                                  : option.key === 'login' && cell.isLateLogin
                                  ? `${cell.isLateMarkPenalty ? 'Late mark limit crossed. ' : ''}Late by ${String(cell.loginLateMinutes ?? 0)} minutes. Grace ${String(cell.lateMarkGraceMinutes ?? 0)} minutes from scheduled start ${cell.scheduleStartTime ?? '--'}${cell.lateMarkSequenceNumber ? `. Late count ${String(cell.lateMarkSequenceNumber)}${cell.allowedLateMarksPerMonth ? ` of ${String(cell.allowedLateMarksPerMonth)}` : ''}.` : '.'}`
                                  : option.key === 'break' && cell.isLongBreak
                                    ? `Break exceeded ${String(data.warningRules.breakWarningMinutes)} minutes.`
                                    : option.key === 'totalWork' && cell.isTotalWorkExceeded
                                      ? `Worked ${cell.totalWorkedLabel} against scheduled ${formatMinutesAsHours(cell.scheduledWorkMinutes)}. Exceeded by ${formatMinutesAsHours(cell.exceededWorkMinutes)}.`
                                    : undefined
                              }
                            >
                              {isAttendanceReadOnly && readOnlyTooltipCell === `${row.employeeId}-${option.key}-${cell.dateKey}` ? (
                                <span
                                  role="status"
                                  className="absolute left-1/2 top-full z-50 w-56 -translate-x-1/2 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-left text-xs font-medium leading-5 text-white shadow-lg"
                                >
                                  Attendance is frozen. No changes can be made.
                                </span>
                              ) : null}
                              {option.key === 'attendance' ? (
                                (() => {
                                  const href = getCellHref(
                                    row.employeeId,
                                    cell.dateKey,
                                    cell.code,
                                    cell.isLateMarkPenalty
                                  );

                                  return href && !isAttendanceReadOnly ? (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noreferrer"
                                      className={[
                                        cell.code.startsWith('HD/')
                                          ? 'absolute inset-0 block text-inherit no-underline'
                                          : 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg text-inherit no-underline transition hover:bg-white/80 hover:shadow-sm'
                                      ].join(' ')}
                                      title={
                                        cell.code.includes('PL') ||
                                        cell.code.includes('SL') ||
                                        cell.code.includes('CL') ||
                                        ((cell.code === 'LOP' || cell.code === 'HLOP') &&
                                          !cell.isLateMarkPenalty)
                                          ? 'Open employee leave details'
                                          : 'Open employee attendance detail'
                                      }
                                    >
                                      {renderAttendanceCode(cell.code)}
                                    </a>
                                  ) : (
                                    renderAttendanceCode(cell.code)
                                  );
                                })()
                              ) : (
                                getCellValue(cell, option.key)
                              )}
                            </td>
                          ))}
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? row.summary.wfhWorkdays : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? row.summary.wfoWorkdays : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? row.summary.workingDays : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance'
                              ? formatNumber(row.summary.presentAdjustedLeaves)
                              : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? formatNumber(row.summary.absent) : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? formatNumber(row.summary.halfDay) : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? row.summary.lop : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? row.summary.lateMarkCount : ''}
                          </td>
                          <td className="border-b border-r border-[color:var(--border)] bg-slate-50 px-4 py-3 text-center font-semibold text-slate-900">
                            {option.key === 'attendance' ? (
                              <span className="block">
                                <span className="block">{row.summary.exceededWorkDayCount} days</span>
                                <span className="mt-1 block text-xs font-normal text-[color:var(--text-muted)]">
                                  {row.summary.totalExceededWorkLabel}
                                </span>
                              </span>
                            ) : ''}
                          </td>
                        </tr>
                      ));
                    })
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
      </>

      {payrollFreezeRows ? (
        <SectionCard
            label="Payroll snapshot"
            title={payrollFreeze?.status === 'open' ? 'Prepared attendance summary' : 'Frozen attendance summary'}
            description={
              isPayrollFinalized
                ? 'This frozen attendance snapshot is loaded from payroll because attendance has been finalized.'
                : 'This payroll snapshot is prepared from the finalized attendance report and can be reviewed before payroll is finalized.'
            }
            actions={
              <div className="flex flex-wrap items-center gap-3">
                <Link href={payrollMonthHref} className="btn-secondary no-underline">
                  Open payroll month
                </Link>
              </div>
            }
          >
            <div className="max-h-[calc(100vh-18rem)] overflow-auto rounded-2xl border border-[color:var(--border)] bg-white">
              <table className="min-w-max border-collapse text-sm">
                <thead>
                  <tr className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Month days</th>
                    <th className="px-4 py-3 font-semibold">Working</th>
                    <th className="px-4 py-3 font-semibold">Off day</th>
                    <th className="px-4 py-3 font-semibold">Present</th>
                    <th className="px-4 py-3 font-semibold">Half day count</th>
                    <th className="px-4 py-3 font-semibold">Paid leave</th>
                    <th className="px-4 py-3 font-semibold">LOP</th>
                    <th className="px-4 py-3 font-semibold">Absent</th>
                    <th className="px-4 py-3 font-semibold">Holiday</th>
                    <th className="px-4 py-3 font-semibold">Payable</th>
                    <th className="px-4 py-3 font-semibold">Late marks</th>
                    {/* <th className="px-4 py-3 font-semibold">Freeze note</th> */}
                  </tr>
                </thead>
                <tbody>
                  {frozenVisibleRows.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="px-4 py-8 text-center text-[color:var(--text-muted)]">
                        No frozen payroll summary is available for the selected month.
                      </td>
                    </tr>
                  ) : (
                    frozenVisibleRows.map((row) => {
                      const hasLopWarning = row.summary.lop >= 0.5;

                      return (
                        <tr
                          key={row.employeeId}
                          className={hasLopWarning ? 'bg-rose-50/60' : 'bg-white'}
                        >
                          <th className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-left font-medium text-slate-900">
                            <span className="block">{getRowDisplayName(row)}</span>
                          </th>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-slate-700">
                            {row.employeeCode ?? 'No code'}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.monthDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.workingDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.offDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.presentDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.halfDayCount}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.paidLeaveDays}
                          </td>
                          <td className={`border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center font-semibold ${hasLopWarning ? 'text-rose-700' : 'text-slate-900'}`}>
                            {row.summary.lopDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.absentDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.holidayDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center font-semibold text-emerald-700">
                            {row.summary.payableDays}
                          </td>
                          <td className="border-b border-r border-[color:var(--border-soft)] px-4 py-3 text-center text-slate-700">
                            {row.summary.lateMarkCount}
                          </td>
                          {/* <td className="border-b border-[color:var(--border-soft)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                            {row.summary.notes}
                          </td> */}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
        </SectionCard>
      ) : null}

      {pendingAction === 'approve-payroll' ? (
        <ConfirmModal
          open={Boolean(pendingAction)}
          title="Approve attendance for payroll"
          message={
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">Month: {data.filters.monthLabel}</p>
                <p className="mt-1 text-sm text-slate-700">
                  Approving this month prepares the attendance summary for payroll and links it to the payroll
                  workflow.
                </p>
              </div>
              <p>
                After approval, payroll will show this summary in the attendance stage and wait for final confirmation
                before moving to adjustments.
              </p>
            </div>
          }
          confirmLabel={pending ? 'Processing...' : 'Approve for payroll'}
          confirmButtonClassName="btn-primary"
          pending={pending}
          onConfirm={approveForPayroll}
          onCancel={() => {
            setPendingAction(null);
          }}
        />
      ) : null}
      {pendingAction === 'absence-warning' ? (
        <ConfirmModal
          open
          title="Attendance contains absences"
          message={
            <div className="space-y-4">
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
                <p className="text-sm font-semibold text-rose-900">
                  {formatNumber(totalAbsentDays)} absent day{totalAbsentDays === 1 ? '' : 's'} found across{' '}
                  {rowsWithAbsence.length} employee{rowsWithAbsence.length === 1 ? '' : 's'}.
                </p>
                <p className="mt-1 text-sm text-rose-800">
                  Continuing will approve this attendance summary for payroll with the absences shown below.
                </p>
              </div>
              <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 px-4 py-4 text-rose-900">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-700">
                  Payroll calculation impact
                </p>
                <p className="mt-2 text-base font-bold">
                  {formatNumber(totalAbsentDays)} absent day{totalAbsentDays === 1 ? '' : 's'} will be excluded from payable attendance.
                </p>
                <p className="mt-1 text-sm leading-6 text-rose-800">
                  These days are passed to payroll as loss of pay (LOP) and may reduce earnings according to the employee&apos;s salary-structure proration method.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {rowsWithAbsence.slice(0, 8).map((row) => (
                  <span
                    key={row.employeeId}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    {getRowDisplayName(row)}: {formatNumber(row.summary.absent)}
                  </span>
                ))}
                {rowsWithAbsence.length > 8 ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    +{rowsWithAbsence.length - 8} more
                  </span>
                ) : null}
              </div>
              <label className="block space-y-2 text-sm font-medium text-slate-800">
                <span>
                  Type <span className="font-bold">WARNING</span> to continue
                </span>
                <input
                  type="text"
                  value={absenceWarningText}
                  onChange={(event) => {
                    setAbsenceWarningText(event.target.value);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  className="control-input w-full"
                  placeholder="WARNING"
                  aria-label="Type WARNING to continue with attendance approval"
                />
              </label>
            </div>
          }
          confirmLabel={pending ? 'Processing...' : 'Continue with absences'}
          confirmButtonClassName="btn-primary"
          confirmDisabled={absenceWarningText !== 'WARNING'}
          pending={pending}
          onConfirm={() => {
            if (absenceWarningText === 'WARNING') {
              approveForPayroll(true);
            }
          }}
          onCancel={() => {
            setAbsenceWarningText('');
            setPendingAction(null);
          }}
        />
      ) : null}
      <ActionFeedbackModal
        open={Boolean(statusMessage || error)}
        kind={error ? 'error' : 'success'}
        title={error ? 'Attendance action failed' : 'Attendance action completed'}
        message={error ?? statusMessage ?? ''}
        onClose={() => {
          setStatusMessage(null);
          setError(null);
        }}
      />

      {legendOpen ? (
        <>
          <button
            type="button"
            aria-label="Close attendance code legend"
            className="app-drawer-backdrop"
            onClick={() => {
              setLegendOpen(false);
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] p-5">
              <div>
                <p className="section-label">Attendance report</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">
                  Attendance code legend
                </h2>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setLegendOpen(false);
                }}
              >
                Close
              </button>
            </div>
            <div className="space-y-3 overflow-y-auto p-5">
              {data.legend.map((item) => (
                <div
                  key={item.code}
                  className="rounded-2xl border border-[color:var(--border)] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex min-w-12 justify-center rounded-xl bg-[color:var(--surface-muted)] px-3 py-2 text-sm font-semibold text-slate-900">
                      {item.code}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{item.meaning}</p>
                      <p className="mt-1 text-sm leading-6 text-[color:var(--text-muted)]">
                        {item.explanation}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
