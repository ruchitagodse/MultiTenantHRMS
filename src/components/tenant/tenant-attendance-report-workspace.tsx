'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';
import {
  PageHeader,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getTenantMonthlyAttendanceReportData } from '@/modules/attendance';
import type { AttendanceReportPageMeta } from '@/modules/attendance/attendance-report-store.service';
import { getAvailableAdjustments } from '@/modules/attendance/attendance-report-store.logic';
import { LopReportTabPanel } from '@/components/tenant/lop-report-tab-panel';
import { AttendanceReportTabs, type AttendanceReportTab } from '@/components/tenant/attendance-report-tabs';
import { AttendanceReportSyncSettingsPanel } from '@/components/tenant/attendance-report-sync-settings-panel';
import {
  DEFAULT_REPORT_PAGE_SIZE,
  REPORT_PAGE_SIZES
} from '@/modules/attendance/attendance-report-paging';
import { AttendanceReportAdjustDialog } from '@/components/tenant/attendance-report-adjust-dialog';
import { AttendanceReportHistoryDrawer } from '@/components/tenant/attendance-report-history-drawer';
import { AttendanceReportSyncModal } from '@/components/tenant/attendance-report-include-today-modal';
import { AttendanceReportStaleModal } from '@/components/tenant/attendance-report-stale-modal';
import { describeAttendanceCode } from '@/components/tenant/attendance-report-wording';
import type {
  AttendanceReportAdjustTarget,
  AttendanceReportHistoryTarget
} from '@/components/tenant/attendance-report-api';

type TenantAttendanceReportWorkspaceProps = {
  data: Awaited<ReturnType<typeof getTenantMonthlyAttendanceReportData>>;
  meta: AttendanceReportPageMeta;
  initialTab?: AttendanceReportTab;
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

  if (option === 'logout' && (cell.logoutLateMinutes ?? 0) > (cell.logoutGraceMinutes ?? 0)) {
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

/** The adjustments that fit a day: half day to full day, or waive a late mark. */
const getCellAdjustOptions = (cell: AttendanceReportRow['cells'][number]) =>
  getAvailableAdjustments({
    isServiceDay: !cell.isBeforeJoinDate,
    isScheduledWorkingDay: cell.isScheduledWorkingDay,
    isHoliday: cell.isHoliday,
    calculatedCode: cell.calculatedCode ?? cell.code,
    finalCode: cell.code,
    isLateMark: cell.isLateLogin,
    isLateMarkPenalty: cell.isLateMarkPenalty,
    loginLateMinutes: cell.loginLateMinutes,
    lateMarkGraceMinutes: cell.lateMarkGraceMinutes,
    hasActiveSession: cell.hasActiveSession,
    paidLeaveFraction: cell.paidLeaveFraction,
    lopLeaveFraction: cell.lopLeaveFraction,
    activeAdjustmentType: cell.adjustmentType
  });

const getRowDisplayName = (
  row: AttendanceReportRow | PayrollAttendanceReportRow
) => ('displayName' in row ? row.displayName : row.employeeName);

const PAGE_SIZE_OPTIONS = REPORT_PAGE_SIZES;

/** Page numbers to show: first, last, and the current page with its neighbours. */
const buildPageList = (current: number, total: number): Array<number | 'gap'> => {
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = Array.from(pages)
    .filter((value) => value >= 1 && value <= total)
    .sort((left, right) => left - right);
  const list: Array<number | 'gap'> = [];

  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) {
      list.push('gap');
    }
    list.push(value);
  });

  return list;
};

type EmployeePaginationProps = {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

function EmployeePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange
}: EmployeePaginationProps) {
  if (total <= PAGE_SIZE_OPTIONS[0]) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav
      aria-label="Employee pages"
      className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-700"
    >
      <p>
        Showing {from}-{to} of {total} employees
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-2">
          <span>Rows per page</span>
          <select
            className="control-input !w-20"
            value={pageSize}
            onChange={(event) => {
              onPageSizeChange(Number(event.target.value));
            }}
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary !px-3 !py-1.5"
          disabled={page <= 1}
          onClick={() => {
            onPageChange(page - 1);
          }}
        >
          Previous
        </button>
        {buildPageList(page, totalPages).map((entry, index) =>
          entry === 'gap' ? (
            <span key={`gap-${String(index)}`} className="px-1 text-slate-400" aria-hidden="true">
              ...
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              aria-label={`Page ${String(entry)}`}
              aria-current={entry === page ? 'page' : undefined}
              className={`${entry === page ? 'btn-primary' : 'btn-secondary'} !px-3 !py-1.5`}
              onClick={() => {
                onPageChange(entry);
              }}
            >
              {entry}
            </button>
          )
        )}
        <button
          type="button"
          className="btn-secondary !px-3 !py-1.5"
          disabled={page >= totalPages}
          onClick={() => {
            onPageChange(page + 1);
          }}
        >
          Next
        </button>
      </div>
    </nav>
  );
}

export function TenantAttendanceReportWorkspace({
  data: initialData,
  meta: initialMeta,
  initialTab
}: TenantAttendanceReportWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reportPayload, setReportPayload] = useState({ data: initialData, meta: initialMeta });
  const [activeTab, setActiveTab] = useState<AttendanceReportTab>(initialTab ?? (initialMeta.source === 'live' ? 'live' : 'report'));
  const [loadingTab, setLoadingTab] = useState<AttendanceReportTab | null>(null);

  const reportCache = useRef(new Map<string, TenantAttendanceReportWorkspaceProps>());
  const { data, meta } = reportPayload;
  const [adjustTarget, setAdjustTarget] = useState<AttendanceReportAdjustTarget | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AttendanceReportHistoryTarget | null>(null);
  const [staleDismissed, setStaleDismissed] = useState(false);
  const [includeTodayOpen, setIncludeTodayOpen] = useState(false);
  const paging = meta.paging;
  const searchTimer = useRef<number | null>(null);
  const [month, setMonth] = useState(data.filters.month);
  const [search, setSearch] = useState(paging.q);
  const [department, setDepartment] = useState(paging.department);

  useEffect(() => {
    setReportPayload({ data: initialData, meta: initialMeta });
    if (initialTab) setActiveTab(initialTab);
    setMonth(initialData.filters.month);
    setSearch(initialMeta.paging.q);
    setDepartment(initialMeta.paging.department);
  }, [initialData, initialMeta, initialTab]);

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
  const absentEmployeeCount = paging.absence.employeeCount;
  const totalAbsentDays = paging.absence.totalDays;
  const isSavedReport = meta.source === 'saved';
  const isUnsavedMonth = isSavedReport && !meta.hasSavedReport;
  // Once payroll has frozen attendance the report is locked: changes after that are only noted.
  const isOutOfDate = isSavedReport && meta.hasSavedReport && meta.outOfDate && !isAttendanceReadOnly;
  const changedAfterFreeze = isSavedReport && meta.hasSavedReport && meta.outOfDate && isAttendanceReadOnly;
  // Done once the sync has saved a newer "last synced" time (or the automatic attempt failed).
  const adjustedDayCount = paging.adjustedDayCount;
  const adjustmentNotice =
    adjustedDayCount > 0 ? (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        This month has {adjustedDayCount} adjusted day{adjustedDayCount === 1 ? '' : 's'}. They are shown in this
        report, but payroll does not use adjustments yet: it recalculates attendance from the original data, so
        adjusted days will not change payroll.
      </div>
    ) : null;

  const selectedDisplayOptions = useMemo(
    () => displayOptionMeta.filter((option) => displayOptions[option.key]),
    [displayOptions]
  );

  // Filtering, paging and totals are worked out on the server; this page only receives one page of rows.
  const departments = paging.departments;
  const totals = paging.totals;

  const reportHref = (overrides: {
    month?: string;
    page?: number;
    pageSize?: number;
    q?: string;
    department?: string;
    live?: boolean;
  }) => {
    const params = new URLSearchParams();
    params.set('month', overrides.month ?? data.filters.month);

    if ((overrides.live ?? meta.source === 'live') && !meta.fallbackReason) {
      params.set('live', '1');
    }

    const searchText = (overrides.q ?? paging.q).trim();
    if (searchText) {
      params.set('q', searchText);
    }

    const departmentName = overrides.department ?? paging.department;
    if (departmentName) {
      params.set('department', departmentName);
    }

    const size = overrides.pageSize ?? paging.pageSize;
    if (size !== DEFAULT_REPORT_PAGE_SIZE) {
      params.set('pageSize', String(size));
    }

    const pageNumber = overrides.page ?? paging.page;
    if (pageNumber > 1) {
      params.set('page', String(pageNumber));
    }

    return `/app/attendance/report?${params.toString()}`;
  };

  const navigateReport = (overrides: Parameters<typeof reportHref>[0]) => {
    const href = reportHref(overrides);
    const query = new URL(href, window.location.origin).searchParams;
    const source = query.get('live') === '1' ? 'live' : 'report';
    const cacheKey = `${source}:${query.toString()}`;
    const cached = reportCache.current.get(cacheKey);

    if (cached) {
      setReportPayload(cached);
      setActiveTab(source);
      window.history.replaceState(null, '', href);
      return;
    }

    setActiveTab(source);
    setLoadingTab(source);
    startTransition(async () => {
      try {
        const result = await requestJson<TenantAttendanceReportWorkspaceProps>(`/api/tenant/attendance/report/workspace?${query.toString()}`);
        reportCache.current.set(cacheKey, result);
        setReportPayload(result);
        setActiveTab(source);
        window.history.replaceState(null, '', href);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load the attendance report');
      } finally {
        setLoadingTab(null);
      }
    });
  };

  const changeTab = (tab: AttendanceReportTab) => {
    if (tab === activeTab) return;
    if (tab === 'live' || tab === 'report') {
      navigateReport({ page: 1, live: tab === 'live' });
      return;
    }
    setActiveTab(tab);
    const params = new URLSearchParams({ month: data.filters.month, tab });
    window.history.replaceState(null, '', `/app/attendance/report?${params.toString()}`);
  };

  const applyMonth = () => {
    navigateReport({ month: month || data.filters.month, page: 1 });
  };

  const runSync = (includeToday: boolean) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const result = await requestJson<{
          employees: number;
          days: number;
          created: number;
          updated: number;
          unchanged: number;
          removed: number;
        }>('/api/tenant/attendance/report/sync', {
          method: 'POST',
          body: JSON.stringify({ month: data.filters.month, includeToday })
        });
        setIncludeTodayOpen(false);
        setStatusMessage(
          `Report saved for ${data.filters.monthLabel} ${includeToday ? 'including today' : 'up to yesterday'}: ${String(result.employees)} employees, ${String(result.days)} days (${String(result.created)} new, ${String(result.updated)} changed, ${String(result.unchanged)} unchanged).`
        );
        router.refresh();
      } catch (syncError) {
        setError(syncError instanceof Error ? syncError.message : 'Unable to sync the attendance report');
      }
    });
  };

  // The default sync stops at yesterday. Including today is a separate, explained choice.
  const syncReport = () => {
    runSync(false);
  };

  const openApproveForPayroll = () => {
    setStatusMessage(null);
    setError(null);
    setAbsenceWarningText('');
    setPendingAction(absentEmployeeCount > 0 ? 'absence-warning' : 'approve-payroll');
  };

  const approveForPayroll = (allowAbsenceOverride = false) => {
    if (absentEmployeeCount > 0 && !allowAbsenceOverride) {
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

  // The export is built on the server from every employee matching the filters, not just this page.
  const downloadCsv = () => {
    const params = new URLSearchParams({
      month: data.filters.month,
      fields: selectedDisplayOptions.map((option) => option.key).join(',')
    });

    if (meta.source === 'live' && !meta.fallbackReason) {
      params.set('live', '1');
    }
    if (paging.q) {
      params.set('q', paging.q);
    }
    if (paging.department) {
      params.set('department', paging.department);
    }

    window.location.assign(`/api/tenant/attendance/report/export?${params.toString()}`);
  };

  if (activeTab === 'lop' || activeTab === 'settings') {
    return (
      <div className="space-y-4">
        {activeTab === 'settings' ? <PageHeader label="Attendance" title="Attendance settings" subtitle="Configure LOP delivery and attendance report synchronization." /> : null}
        <AttendanceReportTabs activeTab={activeTab} onTabChange={changeTab} />
        {activeTab === 'lop' ? (
          <LopReportTabPanel
            month={data.filters.month}
            monthLabel={data.filters.monthLabel}
            hasSavedReport={meta.hasSavedReport}
            outOfDate={meta.outOfDate}
            lastSyncedAt={meta.lastSyncedAt}
          />
        ) : (
          <section id="attendance-settings-panel" role="tabpanel">
            <AttendanceReportSyncSettingsPanel />
          </section>
        )}
      </div>
    );
  }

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
          <div className="flex flex-wrap gap-3">
            {activeTab === 'report' && isSavedReport && !isAttendanceReadOnly ? (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={pending}
                  onClick={() => {
                    setIncludeTodayOpen(true);
                  }}
                >
                  {pending ? 'Working...' : meta.hasSavedReport ? 'Sync report' : 'Generate report'}
                </button>
            ) : null}
            <button
                type="button"
                className={activeTab === 'report' && isSavedReport ? 'btn-secondary' : 'btn-primary'}
                disabled={isUnsavedMonth}
                onClick={() => {
                  downloadCsv();
                }}
              >
                Export
              </button>
            {activeTab === 'report' ? (
              <Link href={payrollPeriodsHref} className="btn-secondary no-underline">
                Payroll months
              </Link>
            ) : null}
          </div>
        }
      />

      <AttendanceReportTabs activeTab={activeTab} onTabChange={changeTab} />

      {loadingTab ? (
        <section className="surface-card p-6 text-sm text-[color:var(--text-muted)]" aria-live="polite">
          Loading {loadingTab === 'live' ? 'live calculation' : 'saved report'}…
        </section>
      ) : null}

      {!loadingTab && isAttendanceReadOnly ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {data.dailyDetailsAvailable
            ? 'Attendance and totals are shown from the saved payroll checkpoint.'
            : 'Totals are shown from the saved payroll checkpoint. Daily details are unavailable for this older checkpoint.'}
        </div>
      ) : null}

      {isSavedReport && meta.hasSavedReport ? (
        <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <p>
            Saved report. By default attendance is saved up to yesterday; you can choose to include today when
            you sync. Last synced{' '}
            <span suppressHydrationWarning>
              {meta.lastSyncedAt ? new Date(meta.lastSyncedAt).toLocaleString() : 'never'}
            </span>
            {meta.lastSyncedBy ? ` by ${meta.lastSyncedBy}` : ''}. Changes to attendance, leave, holidays or
            schedules made after that appear after the next sync.
          </p>
        </div>
      ) : null}

      {changedAfterFreeze ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">Attendance changed after it was frozen for payroll.</span> This
          report is locked, so those changes are not included. Restore the payroll checkpoint in payroll to
          include them.
        </div>
      ) : null}

      {isOutOfDate ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            <span className="font-semibold">This report is out of date.</span> Attendance, leave, holiday or
            schedule data changed after the last sync.
          </p>
          <button type="button" className="btn-primary" disabled={pending} onClick={syncReport}>
            {pending ? 'Syncing...' : 'Sync report'}
          </button>
        </div>
      ) : null}

      {isUnsavedMonth ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            The report for {data.filters.monthLabel} has not been generated yet. Generate it to calculate and
            save attendance for every employee. Nothing is calculated until you do.
          </p>
          <button
            type="button"
            className="btn-primary"
            disabled={pending}
            onClick={() => {
              setIncludeTodayOpen(true);
            }}
          >
            {pending ? 'Generating...' : 'Generate report'}
          </button>
        </div>
      ) : null}

      {meta.source === 'live' && meta.fallbackReason ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {meta.fallbackReason}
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
              value={totals.employees}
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
              hint="Present attendance plus approved paid leave days. HD counts as 0.5; SD counts as 0."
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
                    disabled={pending || isUnsavedMonth}
                    title={isUnsavedMonth ? 'Generate the report first' : undefined}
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
                  const value = event.target.value;
                  setSearch(value);

                  if (searchTimer.current !== null) {
                    window.clearTimeout(searchTimer.current);
                  }

                  searchTimer.current = window.setTimeout(() => {
                    navigateReport({ q: value, page: 1 });
                  }, 400);
                }}
                placeholder="Search employees"
                className="control-input min-w-0"
              />
              <select
                value={department}
                onChange={(event) => {
                  setDepartment(event.target.value);
                  navigateReport({ department: event.target.value, page: 1 });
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
              <label className="inline-flex items-center gap-2 rounded-2xl border border-[color:var(--border)] bg-white px-3 py-2 font-medium text-slate-700">
                Logout grace
                <input type="number" min={0} max={1440} value={data.rows[0]?.cells[0]?.logoutGraceMinutes ?? 15} readOnly aria-label="Logout grace minutes" className="control-input !w-16 !py-1 text-center" />
                min <span className="font-normal text-slate-500">(frontend draft)</span>
              </label>
            </div>

            <div className={`mt-5 max-h-[calc(100vh-13rem)] overflow-auto rounded-2xl border border-[color:var(--border)] bg-white transition-opacity ${pending ? 'opacity-60' : ''}`}>
              <table className="min-w-max border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-40 border-b border-r border-[color:var(--border)] bg-white px-4 py-3 text-left font-semibold text-slate-900">
                      {/* Where the numbers below come from: a live calculation, or the saved report. */}
                      {meta.source === 'live' ? (
                        <span className="flex items-center gap-2 text-xs font-semibold text-red-600">
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                          </span>
                          Live
                          <span className="font-normal text-slate-500">not saved</span>
                        </span>
                      ) : meta.source === 'snapshot' ? (
                        <span className="text-xs font-semibold text-slate-700">
                          Payroll copy
                          <span className="ml-1 font-normal text-slate-500">· Locked</span>
                        </span>
                      ) : meta.hasSavedReport ? (
                        <span className="flex flex-col gap-0.5 text-xs font-semibold text-slate-700">
                          <span>
                            Report
                            {isAttendanceReadOnly ? (
                              <span className="ml-1 font-normal text-slate-500">· Locked</span>
                            ) : null}
                          </span>
                          {/* Red when something changed after the last sync, so the report is behind. */}
                          <span
                            className={meta.outOfDate ? 'font-semibold text-red-600' : 'font-normal text-slate-500'}
                            suppressHydrationWarning
                          >
                            Last synced{' '}
                            {meta.lastSyncedAt
                              ? new Date(meta.lastSyncedAt).toLocaleString(undefined, {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit'
                                })
                              : 'never'}
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs font-normal text-slate-500">Not generated</span>
                      )}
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
                  {reportRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={data.days.length + 10}
                        className="px-4 py-8 text-center text-[color:var(--text-muted)]"
                      >
                        {isUnsavedMonth
                          ? 'This month has not been generated yet.'
                          : 'No employees match the selected filters.'}
                      </td>
                    </tr>
                  ) : (
                    reportRows.flatMap((row) => {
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
                                isSavedReport ? 'group relative' : '',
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
                                  : option.key === 'logout' && (cell.logoutLateMinutes ?? 0) > (cell.logoutGraceMinutes ?? 0)
                                  ? `Logout was ${String(cell.logoutLateMinutes ?? 0)} minutes after scheduled end ${cell.scheduleEndTime ?? '--'}. Grace ${String(cell.logoutGraceMinutes ?? 0)} minutes.`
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
                              {isSavedReport && option.key === 'attendance' && (cell.isAdjusted || cell.hasHistory) ? (
                                <button
                                  type="button"
                                  aria-label="View change history"
                                  title={
                                    cell.isAdjusted
                                      ? `Shown as ${describeAttendanceCode(cell.code)}; the system calculated ${describeAttendanceCode(cell.calculatedCode)}. View history`
                                      : 'This day has changed since it was first saved. View history'
                                  }
                                  className={`absolute right-0.5 top-0.5 z-20 h-2.5 w-2.5 rounded-full ${
                                    cell.isAdjusted ? 'bg-amber-500' : 'bg-slate-400'
                                  }`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setHistoryTarget({
                                      employeeId: row.employeeId,
                                      employeeName: getRowDisplayName(row),
                                      dateKey: cell.dateKey
                                    });
                                  }}
                                />
                              ) : null}
                              {meta.canAdjust &&
                              option.key === 'attendance' &&
                              !isAttendanceReadOnly &&
                              getCellAdjustOptions(cell).length > 0 ? (
                                <button
                                  type="button"
                                  aria-label="Adjust attendance status"
                                  title="Adjust status"
                                  className="absolute left-0.5 top-0.5 z-20 hidden h-4 w-4 items-center justify-center rounded bg-white/90 text-[10px] leading-none text-slate-600 shadow group-hover:flex"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setAdjustTarget({
                                      employeeId: row.employeeId,
                                      employeeName: getRowDisplayName(row),
                                      dateKey: cell.dateKey,
                                      currentCode: cell.code,
                                      calculatedCode: cell.isAdjusted ? (cell.calculatedCode ?? cell.code) : cell.code,
                                      options: getCellAdjustOptions(cell),
                                      times: {
                                        login: cell.loginTimeLabel,
                                        logout: cell.logoutTimeLabel,
                                        worked: cell.totalWorkedLabel
                                      }
                                    });
                                  }}
                                >
                                  &#9998;
                                </button>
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
            <EmployeePagination
              total={paging.totalEmployees}
              page={paging.page}
              pageSize={paging.pageSize}
              onPageChange={(next) => {
                navigateReport({ page: next });
              }}
              onPageSizeChange={(size) => {
                navigateReport({ pageSize: size, page: 1 });
              }}
            />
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
                  {payrollFreezeRows.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="px-4 py-8 text-center text-[color:var(--text-muted)]">
                        No frozen payroll summary is available for the selected month.
                      </td>
                    </tr>
                  ) : (
                    payrollFreezeRows.map((row) => {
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
            <EmployeePagination
              total={paging.frozenTotal}
              page={paging.page}
              pageSize={paging.pageSize}
              onPageChange={(next) => {
                navigateReport({ page: next });
              }}
              onPageSizeChange={(size) => {
                navigateReport({ pageSize: size, page: 1 });
              }}
            />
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
              {adjustmentNotice}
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
                  {absentEmployeeCount} employee{absentEmployeeCount === 1 ? '' : 's'}.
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
              {adjustmentNotice}
              <div className="flex flex-wrap gap-2">
                {paging.absence.top.map((entry) => (
                  <span
                    key={entry.employeeId}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    {entry.displayName}: {formatNumber(entry.days)}
                  </span>
                ))}
                {absentEmployeeCount > paging.absence.top.length ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    +{absentEmployeeCount - paging.absence.top.length} more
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

      <AttendanceReportSyncModal
        open={includeTodayOpen}
        busy={pending}
        actionLabel={meta.hasSavedReport ? 'Sync report' : 'Generate report'}
        onConfirm={(includeToday) => {
          runSync(includeToday);
        }}
        onCancel={() => {
          setIncludeTodayOpen(false);
        }}
      />
      <AttendanceReportStaleModal
        open={isOutOfDate && !staleDismissed}
        lastSyncedAt={meta.lastSyncedAt}
        changedAt={meta.changedAt}
        busy={pending}
        onSync={syncReport}
        onDismiss={() => {
          setStaleDismissed(true);
        }}
      />
      <AttendanceReportAdjustDialog
        target={adjustTarget}
        onClose={() => {
          setAdjustTarget(null);
        }}
        onDone={(message) => {
          setAdjustTarget(null);
          setHistoryTarget(null);
          setStatusMessage(message);
          router.refresh();
        }}
      />
      <AttendanceReportHistoryDrawer
        target={historyTarget}
        canAdjust={meta.canAdjust}
        onClose={() => {
          setHistoryTarget(null);
        }}
        onAdjust={(target) => {
          const dayCell = reportRows
            .find((row) => row.employeeId === target.employeeId)
            ?.cells.find((current) => current.dateKey === target.dateKey);

          setHistoryTarget(null);
          setAdjustTarget({
            ...target,
            times: dayCell
              ? {
                  login: dayCell.loginTimeLabel,
                  logout: dayCell.logoutTimeLabel,
                  worked: dayCell.totalWorkedLabel
                }
              : null
          });
        }}
        onChanged={(message) => {
          setHistoryTarget(null);
          setStatusMessage(message);
          router.refresh();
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
