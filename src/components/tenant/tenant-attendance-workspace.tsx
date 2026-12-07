'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  SectionCard
} from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { TableLoading } from '@/components/ui/table-loading';
import { AttendanceViewDrawer } from '@/components/attendance/attendance-view-drawer';
import { AttendanceSummaryCards } from '@/components/attendance/attendance-summary-cards';
import { AttendancePagination } from '@/components/attendance/attendance-pagination';
import { AttendanceFilterBar } from '@/components/attendance/attendance-filter-bar';
import { AttendanceTabs } from '@/components/attendance/attendance-tabs';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import type { getTenantAttendanceWorkspaceData } from '@/modules/attendance';
import {
  parseTimeZoneDateTimeLocalValue,
  toTimeZoneDateTimeLocalValue
} from '@/shared/config/timezone-date-time';
import {
  formatDisplayDate,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type TenantAttendanceWorkspaceProps = {
  data: Awaited<ReturnType<typeof getTenantAttendanceWorkspaceData>>;
  focusEmployeeId?: string | null;
  initialAppliedFilters?: {
    search: string;
    department: string;
    attendanceState: string;
    workMode: string;
  };
  initialDateDisplaySettings?: DateDisplaySettings;
};

type AttendanceReport = TenantAttendanceWorkspaceProps['data']['reports'][number];

const getDetailCacheKey = (employeeId: string, fromDate: string, toDate: string) =>
  `${employeeId}:${fromDate}:${toDate}`;

type AttendanceDetailResponse = {
  employee: {
    id: string;
    displayName: string;
    designation: string | null;
    departmentName: string | null;
    office: string | null;
  };
  filters: {
    fromDateKey: string;
    toDateKey: string;
    isRange: boolean;
  };
  days: Array<{
    id: string | null;
    businessDateKey: string | null;
    timezone: string;
    label: string;
    totalWorkedLabel: string;
    totalBreakLabel: string;
    sessions: Array<{
      id: string;
      loginAt: string | null;
      lateLoginReason?: string | null;
      logoutAt: string | null;
      workedLabel: string;
      breakLabel: string;
      active: boolean;
      breaks: Array<{
        id: string;
        breakStartAt: string | null;
        breakEndAt: string | null;
        source: 'manual' | 'auto_logout' | 'manager' | 'correction';
        sourceLabel: string;
        active: boolean;
      }>;
      skippedBreaks: Array<{
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        reason: string;
        createdAt: string;
      }>;
    }>;
  }>;
};

type SessionEditState = {
  loginAt: string;
  logoutAt: string;
};

type SessionCreateState = {
  loginAt: string;
  logoutAt: string;
};

type BreakEditState = {
  breakStartAt: string;
  breakEndAt: string;
};

type BreakCreateState = {
  breakStartAt: string;
  breakEndAt: string;
};

type ExportMode = 'month' | 'range';

type ExportRangeState = {
  fromDateKey: string;
  toDateKey: string;
  totalDays: number;
  error: string | null;
};

type ExportEmployeeOption = {
  employeeId: string;
  displayName: string;
  employeeCode: string | null;
  departmentName: string | null;
};

const formatDurationLabel = (totalMinutes: number) => {
  const safeMinutes = Math.max(0, totalMinutes);
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${String(hours)}h ${minutes.toString().padStart(2, '0')}m`;
};

const getBreakDurationBadge = (edit: BreakEditState | undefined) => {
  if (!edit || !edit.breakStartAt) {
    return {
      label: 'Duration --',
      className: 'status-pill-neutral'
    };
  }

  if (!edit.breakEndAt) {
    return {
      label: 'Active',
      className: 'status-pill-brand'
    };
  }

  const startAt = new Date(edit.breakStartAt);
  const endAt = new Date(edit.breakEndAt);

  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
    return {
      label: 'Duration --',
      className: 'status-pill-warning'
    };
  }

  const totalMinutes = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);
  return {
    label: formatDurationLabel(totalMinutes),
    className: 'status-pill-success'
  };
};

const toCsvValue = (value: string | null | undefined) =>
  `"${(value ?? '').replaceAll('"', '""')}"`;

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const text = await response.text();
  const data: unknown = text ? JSON.parse(text) : null;

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const eyeIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
    <path
      d="M1.7 10c1.8-3 4.8-4.8 8.3-4.8S16.5 7 18.3 10c-1.8 3-4.8 4.8-8.3 4.8S3.5 13 1.7 10Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const spinnerIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4 animate-spin" aria-hidden="true">
    <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
    <path d="M10 3a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const formatWorkModeLabel = (workMode: AttendanceReport['workMode']) => {
  if (workMode === 'wfo') {
    return 'Office';
  }

  if (workMode === 'wfh') {
    return 'Work from home';
  }

  return 'Not selected';
};

const formatDateKeyInTimeZone = (value: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(value);

const isValidDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

const isValidMonthKey = (value: string) => /^\d{4}-\d{2}$/.test(value);

const getLastDateKeyOfMonth = (monthKey: string) => {
  if (!isValidMonthKey(monthKey)) {
    return null;
  }

  const [yearPart, monthPart] = monthKey.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${monthKey}-${lastDate.toString().padStart(2, '0')}`;
};

const getInclusiveDayCount = (fromDateKey: string, toDateKey: string) => {
  const start = new Date(`${fromDateKey}T00:00:00.000Z`);
  const end = new Date(`${toDateKey}T00:00:00.000Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }

  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
};

const buildAttendanceDateTimeLocalValue = (
  businessDateKey: string,
  time: string
) => `${businessDateKey}T${time}`;

export function TenantAttendanceWorkspace({
  data,
  focusEmployeeId = null,
  initialAppliedFilters = {
    search: '',
    department: '',
    attendanceState: '',
    workMode: ''
  },
  initialDateDisplaySettings
}: TenantAttendanceWorkspaceProps) {
  const router = useRouter();
  const { settings: tenantDateTimeSettings, dateHint } = useTenantDateTimeFormat();
  const dateDisplaySettings = initialDateDisplaySettings ?? tenantDateTimeSettings;
  const dateTimeHint = getDisplayDateTimeFormatLabel(dateDisplaySettings);
  const AttendanceDateCell = ({ value }: { value: string | null }) => (
    <div className="min-w-0">
      <p className="text-sm text-slate-700">{formatDisplayDate(value, '--', dateDisplaySettings)}</p>
      <p className="mt-1 text-xs text-[color:var(--text-muted)]">{dateHint}</p>
    </div>
  );
  const todayDateKey = formatDateKeyInTimeZone(new Date(), 'Asia/Kolkata');
  const todayMonthKey = todayDateKey.slice(0, 7);
  const [pending, startTransition] = useTransition();
  const [showHelp, setShowHelp] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>('month');
  const [exportMonth, setExportMonth] = useState(data.filters.toDateKey.slice(0, 7));
  const [exportFromDate, setExportFromDate] = useState(data.filters.fromDateKey);
  const [exportToDate, setExportToDate] = useState(data.filters.toDateKey);
  const [exportEmployeeIds, setExportEmployeeIds] = useState<string[]>([]);
  const [exportEmployeeSearch, setExportEmployeeSearch] = useState('');
  const [exportPending, setExportPending] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [viewDrawerOpen, setViewDrawerOpen] = useState(false);
  const [detailPending, setDetailPending] = useState(false);
  const [detailDirty, setDetailDirty] = useState(false);
  const detailDirtyRef = useRef(false);
  const [discardDetailConfirmationOpen, setDiscardDetailConfirmationOpen] = useState(false);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [savePendingId, setSavePendingId] = useState<string | null>(null);
  const [breakSavePendingId, setBreakSavePendingId] = useState<string | null>(null);
  const [breakCreatePendingSessionId, setBreakCreatePendingSessionId] = useState<string | null>(null);
  const [createPendingDateKey, setCreatePendingDateKey] = useState<string | null>(null);
  const [cancelPendingDateKey, setCancelPendingDateKey] = useState<string | null>(null);
  const [cancelConfirmationDateKey, setCancelConfirmationDateKey] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AttendanceDetailResponse | null>(null);
  const [selectedViewReport, setSelectedViewReport] = useState<AttendanceReport | null>(null);
  const [sessionEdits, setSessionEdits] = useState<Record<string, SessionEditState>>({});
  const [createEdits, setCreateEdits] = useState<Record<string, SessionCreateState>>({});
  const [breakEdits, setBreakEdits] = useState<Record<string, BreakEditState>>({});
  const [createBreakEdits, setCreateBreakEdits] = useState<Record<string, BreakCreateState>>({});
  const [breakEditErrors, setBreakEditErrors] = useState<Record<string, string>>({});
  const [breakCreateErrors, setBreakCreateErrors] = useState<Record<string, string>>({});
  const [viewPendingReportId, setViewPendingReportId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, AttendanceDetailResponse>>({});
  const detailRequestIdRef = useRef(0);
  const autoOpenedDetailKeyRef = useRef<string | null>(null);
  const [filters, setFilters] = useState({
    search: '',
    department: '',
    attendanceState: '',
    workMode: '',
    fromDate: data.filters.fromDateKey,
    toDate: data.filters.toDateKey
  });
  const [appliedFilters, setAppliedFilters] = useState({
    ...initialAppliedFilters
  });

  useEffect(() => {
    setFilters((current) => ({
      ...current,
      fromDate: data.filters.fromDateKey,
      toDate: data.filters.toDateKey
    }));
  }, [data.filters.fromDateKey, data.filters.toDateKey]);

  useEffect(() => {
    setAppliedFilters(initialAppliedFilters);
    setFilters((current) => ({
      ...current,
      ...initialAppliedFilters
    }));
    setFilterError(null);
  }, [
    initialAppliedFilters.attendanceState,
    initialAppliedFilters.workMode,
    initialAppliedFilters.department,
    initialAppliedFilters.search
  ]);

  useEffect(() => {
    setExportMonth(data.filters.toDateKey.slice(0, 7));
    setExportFromDate(data.filters.fromDateKey);
    setExportToDate(data.filters.toDateKey);
  }, [data.filters.fromDateKey, data.filters.toDateKey]);

  const stats = useMemo(
    () => [
      {
        label: 'Active employees',
        value: data.summary.employeeCount,
        hint: 'Current non-terminated employees in this tenant.',
        tone: 'brand' as const,
        filter: ''
      },
      {
        label: data.filters.isRange ? 'Present in range' : 'Present today',
        value: data.summary.presentCount,
        hint: data.filters.isRange
          ? 'Employees with a present attendance status in the selected date range.'
          : 'Employees with a present attendance status on the selected date.',
        tone: 'success' as const,
        filter: 'present,full_day,half_day,short_day,logged_in'
      },
      {
        label: data.filters.isRange ? 'Absent in range' : 'Absent today',
        value: data.summary.absentCount,
        hint: data.filters.isRange
          ? 'Employees missed or without attendance in the selected date range.'
          : 'Employees missed or without attendance on the selected date.',
        tone: 'warning' as const,
        filter: 'missed,attendance_not_marked'
      },
      {
        label: data.filters.isRange ? 'Leave / non-working' : 'Leave / non-working day',
        value: data.summary.nonWorkingCount,
        hint: data.filters.isRange
          ? 'Employees covered by leave, holiday, or weekly off in the selected date range.'
          : 'Employees covered by approved leave, holiday, or weekly off on the selected date.',
        tone: 'neutral' as const,
        filter: 'on_leave,holiday,off_day'
      }
    ],
    [data.filters.isRange, data.summary]
  );

  const filterOptions = useMemo(() => {
    return data.filterOptions;
  }, [data.filterOptions]);

  const exportEmployeeOptions = useMemo<ExportEmployeeOption[]>(() => {
    return data.filterOptions.employees;
  }, [data.filterOptions.employees]);

  const filteredExportEmployees = useMemo(() => {
    const searchTerm = exportEmployeeSearch.trim().toLowerCase();

    if (!searchTerm) {
      return exportEmployeeOptions;
    }

    return exportEmployeeOptions.filter((employee) => {
      return (
        employee.displayName.toLowerCase().includes(searchTerm) ||
        (employee.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
        (employee.departmentName ?? '').toLowerCase().includes(searchTerm)
      );
    });
  }, [exportEmployeeOptions, exportEmployeeSearch]);

  const selectedExportEmployeeCount = exportEmployeeIds.length;

  const applySummaryCardFilter = (attendanceState: string) => {
    const nextFilters = { ...appliedFilters, attendanceState };
    setAppliedFilters(nextFilters);
    setFilters((current) => ({ ...current, attendanceState }));

    const params = new URLSearchParams();
    const fromDate = filters.fromDate || filters.toDate;
    const toDate = filters.toDate || filters.fromDate;
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
    if (nextFilters.department) params.set('department', nextFilters.department);
    if (nextFilters.attendanceState) params.set('attendanceState', nextFilters.attendanceState);
    if (nextFilters.workMode) params.set('workMode', nextFilters.workMode);
    params.set('page', '1');
    params.set('pageSize', String(data.pagination.pageSize));
    startTransition(() => {
      router.push(`/app/attendance?${params.toString()}`);
    });
  };

  const visibleReports = useMemo(() => {
    const searchTerm = appliedFilters.search.trim().toLowerCase();

    return data.reports.filter((report) => {
      const matchesEmployeeFocus = !focusEmployeeId || report.employeeId === focusEmployeeId;
      const matchesSearch =
        !searchTerm ||
        (report.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
        report.displayName.toLowerCase().includes(searchTerm) ||
        (report.phone ?? '').toLowerCase().includes(searchTerm) ||
        report.email.toLowerCase().includes(searchTerm);

      const matchesDepartment =
        !appliedFilters.department || report.departmentName === appliedFilters.department;

      const attendanceStateFilters = appliedFilters.attendanceState
        .split(',')
        .map((state) => state.trim())
        .filter(Boolean);
      const matchesAttendanceState =
        attendanceStateFilters.length === 0 || attendanceStateFilters.includes(report.attendanceState);
      const matchesWorkMode =
        !appliedFilters.workMode || report.workMode === appliedFilters.workMode;

      return matchesEmployeeFocus && matchesSearch && matchesDepartment && matchesAttendanceState && matchesWorkMode;
    });
  }, [appliedFilters, data.reports, focusEmployeeId]);

  const exportRangeState = useMemo<ExportRangeState>(() => {
    if (exportMode === 'month') {
      if (!isValidMonthKey(exportMonth)) {
        return {
          fromDateKey: '',
          toDateKey: '',
          totalDays: 0,
          error: 'Select a valid month for export.'
        };
      }

      if (exportMonth > todayMonthKey) {
        return {
          fromDateKey: '',
          toDateKey: '',
          totalDays: 0,
          error: 'Future month export is not allowed.'
        };
      }

      const fromDateKey = `${exportMonth}-01`;
      const endOfMonthKey = getLastDateKeyOfMonth(exportMonth);

      if (!endOfMonthKey) {
        return {
          fromDateKey: '',
          toDateKey: '',
          totalDays: 0,
          error: 'Selected month is invalid.'
        };
      }

      const toDateKey = exportMonth === todayMonthKey ? todayDateKey : endOfMonthKey;
      return {
        fromDateKey,
        toDateKey,
        totalDays: getInclusiveDayCount(fromDateKey, toDateKey),
        error: null
      };
    }

    if (!exportFromDate || !exportToDate) {
      return {
        fromDateKey: '',
        toDateKey: '',
        totalDays: 0,
        error: 'Select both from and to dates.'
      };
    }

    if (!isValidDateKey(exportFromDate) || !isValidDateKey(exportToDate)) {
      return {
        fromDateKey: '',
        toDateKey: '',
        totalDays: 0,
        error: 'Selected date range is invalid.'
      };
    }

    if (exportFromDate > exportToDate) {
      return {
        fromDateKey: '',
        toDateKey: '',
        totalDays: 0,
        error: 'From date must be before or equal to to date.'
      };
    }

    if (exportFromDate > todayDateKey || exportToDate > todayDateKey) {
      return {
        fromDateKey: '',
        toDateKey: '',
        totalDays: 0,
        error: 'Future dates are not allowed in export range.'
      };
    }

    return {
      fromDateKey: exportFromDate,
      toDateKey: exportToDate,
      totalDays: getInclusiveDayCount(exportFromDate, exportToDate),
      error: null
    };
  }, [exportFromDate, exportMode, exportMonth, exportToDate, todayDateKey, todayMonthKey]);

  const refreshData = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const buildAttendanceUrl = (page: number, pageSize: number) => {
    const params = new URLSearchParams();
    const fromDate = filters.fromDate || filters.toDate;
    const toDate = filters.toDate || filters.fromDate;

    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (appliedFilters.search.trim()) params.set('search', appliedFilters.search.trim());
    if (appliedFilters.department) params.set('department', appliedFilters.department);
    if (appliedFilters.attendanceState) {
      params.set('attendanceState', appliedFilters.attendanceState);
    }
    if (appliedFilters.workMode) params.set('workMode', appliedFilters.workMode);
    params.set('page', String(page));
    params.set('pageSize', String(pageSize));

    return `/app/attendance?${params.toString()}`;
  };

  const applyFilters = () => {
    const fromDate = filters.fromDate || filters.toDate;
    const toDate = filters.toDate || filters.fromDate;

    if (fromDate && toDate && fromDate > toDate) {
      setFilterError('From date must be before or equal to the to date.');
      return;
    }

    setFilterError(null);
    setAppliedFilters({
      search: filters.search,
      department: filters.department,
      attendanceState: filters.attendanceState,
      workMode: filters.workMode
    });

    const params = new URLSearchParams();

    if (fromDate) {
      params.set('fromDate', fromDate);
    }

    if (toDate) {
      params.set('toDate', toDate);
    }

    if (filters.search.trim()) {
      params.set('search', filters.search.trim());
    }

    if (filters.department) {
      params.set('department', filters.department);
    }

    if (filters.attendanceState) {
      params.set('attendanceState', filters.attendanceState);
    }
    if (filters.workMode) params.set('workMode', filters.workMode);
    params.set('page', '1');
    params.set('pageSize', String(data.pagination.pageSize));

    startTransition(() => {
      router.push(params.size > 0 ? `/app/attendance?${params.toString()}` : '/app/attendance');
    });
  };

  const resetFilters = () => {
    setFilterError(null);
    setFilters({
      search: '',
      department: '',
      attendanceState: '',
      workMode: '',
      fromDate: '',
      toDate: ''
    });
    setAppliedFilters({
      search: '',
      department: '',
      attendanceState: '',
      workMode: ''
    });

    startTransition(() => {
      router.push('/app/attendance');
    });
  };

  const goToPage = (page: number) => {
    startTransition(() => {
      router.push(buildAttendanceUrl(page, data.pagination.pageSize));
    });
  };

  const changePageSize = (pageSize: number) => {
    startTransition(() => {
      router.push(buildAttendanceUrl(1, pageSize));
    });
  };

  const downloadCsv = (reports: AttendanceReport[], fileName: string) => {
    const header = [
      'Employee',
      'Employee code',
      'Department',
      'Date',
      'Login',
      'Logout',
      'Total working hours',
      'Total break hours',
      'Status'
    ];

    const rows = reports.map((report) =>
      [
        report.displayName,
        report.employeeCode,
        report.departmentName,
        report.businessDateKey
          ? formatDisplayDate(report.businessDateKey, '--', dateDisplaySettings)
          : '--',
        report.loginTimeLabel,
        report.logoutTimeLabel,
        report.totalWorkedLabel,
        report.totalBreakLabel,
        `${report.attendanceLabel} - ${report.liveActivity.label} (${report.liveActivity.detail})`
      ]
        .map((value) => toCsvValue(value))
        .join(',')
    );

    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openExportModal = () => {
    setExportMode('month');
    setExportError(null);
    setExportEmployeeSearch('');
    setExportEmployeeIds(exportEmployeeOptions.map((e) => e.employeeId));
    setExportModalOpen(true);
  };

  const runExport = async () => {
    if (exportRangeState.error) {
      setExportError(exportRangeState.error);
      return;
    }

    if (exportEmployeeIds.length === 0) {
      setExportError('Please select at least one employee to export.');
      return;
    }

    setExportPending(true);
    setExportError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', exportRangeState.fromDateKey);
      params.set('toDate', exportRangeState.toDateKey);

      for (const employeeId of exportEmployeeIds) {
        params.append('employeeId', employeeId);
      }

      const response = await requestJson<{
        reports: AttendanceReport[];
      }>(`/api/tenant/attendance/export?${params.toString()}`);

      const fileName =
        exportRangeState.fromDateKey === exportRangeState.toDateKey
          ? 'tenant-attendance-' + exportRangeState.fromDateKey + '.csv'
          : 'tenant-attendance-' +
            exportRangeState.fromDateKey +
            '-to-' +
            exportRangeState.toDateKey +
            '.csv';

      downloadCsv(response.reports, fileName);
      setExportModalOpen(false);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export attendance data');
    } finally {
      setExportPending(false);
    }
  };

  const toggleExportEmployee = (employeeId: string) => {
    setExportEmployeeIds((current) =>
      current.includes(employeeId)
        ? current.filter((currentEmployeeId) => currentEmployeeId !== employeeId)
        : [...current, employeeId]
    );
  };

  const hydrateDetailEditorState = useCallback((detail: AttendanceDetailResponse) => {
    setDetailData(detail);
    detailDirtyRef.current = false;
    setDetailDirty(false);
    setSessionEdits(
      Object.fromEntries(
        detail.days.flatMap((day) =>
          day.sessions.map((session) => [
            session.id,
            {
              loginAt: toTimeZoneDateTimeLocalValue(session.loginAt, day.timezone),
              logoutAt: toTimeZoneDateTimeLocalValue(session.logoutAt, day.timezone)
            }
          ])
        )
      )
    );
    setCreateEdits(
      Object.fromEntries(
        detail.days.map((day) => [
          day.businessDateKey ?? '',
          {
            loginAt: day.businessDateKey
              ? buildAttendanceDateTimeLocalValue(day.businessDateKey, '00:00')
              : '',
            logoutAt: day.businessDateKey
              ? buildAttendanceDateTimeLocalValue(day.businessDateKey, '00:00')
              : ''
          }
        ])
      )
    );
    setBreakEdits(
      Object.fromEntries(
        detail.days.flatMap((day) =>
          day.sessions.flatMap((session) =>
            session.breaks.map((attendanceBreak) => [
              attendanceBreak.id,
              {
                breakStartAt: toTimeZoneDateTimeLocalValue(
                  attendanceBreak.breakStartAt,
                  day.timezone
                ),
                breakEndAt: toTimeZoneDateTimeLocalValue(attendanceBreak.breakEndAt, day.timezone)
              }
            ])
          )
        )
      )
    );
    setCreateBreakEdits(
      Object.fromEntries(
        detail.days.flatMap((day) =>
          day.sessions.map((session) => [
            session.id,
            {
              breakStartAt: '',
              breakEndAt: ''
            }
          ])
        )
      )
    );
    setBreakEditErrors({});
    setBreakCreateErrors({});
  }, []);

  const loadDetail = useCallback(async (
    employeeId: string,
    fromDate: string,
    toDate: string,
    options?: {
      cacheKey?: string;
    }
  ) => {
    const requestId = detailRequestIdRef.current + 1;
    detailRequestIdRef.current = requestId;
    setDetailPending(true);
    setDetailError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', fromDate);
      params.set('toDate', toDate);

      const detail = await requestJson<AttendanceDetailResponse>(
        `/api/tenant/attendance/${employeeId}?${params.toString()}`
      );

      if (requestId !== detailRequestIdRef.current) {
        return;
      }

      hydrateDetailEditorState(detail);
      const cacheKey = options?.cacheKey;
      if (cacheKey) {
        setDetailCache((current) => ({
          ...current,
          [cacheKey]: detail
        }));
      }
    } catch (error) {
      if (requestId !== detailRequestIdRef.current) {
        return;
      }
      setDetailError(
        error instanceof Error ? error.message : 'Unable to load attendance detail'
      );
    } finally {
      if (requestId === detailRequestIdRef.current) {
        setDetailPending(false);
      }
    }
  }, [hydrateDetailEditorState]);

  const openDetail = useCallback(async (report: AttendanceReport) => {
    const cacheKey = getDetailCacheKey(
      report.employeeId,
      report.businessDateKey,
      report.businessDateKey
    );
    const cachedDetail = detailCache[cacheKey] as AttendanceDetailResponse | undefined;

    setViewPendingReportId(report.reportId);
    setSelectedViewReport(report);
    setViewDrawerOpen(true);
    setDetailError(null);

    if (cachedDetail !== undefined) {
      hydrateDetailEditorState(cachedDetail);
    }
    setViewPendingReportId(null);
    if (cachedDetail === undefined) {
      setDetailData(null);
    }
    await loadDetail(report.employeeId, report.businessDateKey, report.businessDateKey, {
      cacheKey
    });
    setViewPendingReportId(null);
  }, [detailCache, hydrateDetailEditorState, loadDetail]);

  const openEditDetail = () => {
    if (!detailData) {
      return;
    }

    setViewDrawerOpen(false);
    setDetailOpen(true);
  };

  const openEditDetailFromReport = async (report: AttendanceReport) => {
    await openDetail(report);
    setViewDrawerOpen(false);
    setDetailOpen(true);
  };

  useEffect(() => {
    if (
      !focusEmployeeId ||
      data.filters.fromDateKey !== data.filters.toDateKey ||
      detailOpen
    ) {
      return;
    }

    const autoOpenKey = `${focusEmployeeId}:${data.filters.fromDateKey}`;

    if (autoOpenedDetailKeyRef.current === autoOpenKey) {
      return;
    }

    const focusedReport = visibleReports.find(
      (report) =>
        report.employeeId === focusEmployeeId &&
        report.businessDateKey === data.filters.fromDateKey
    );

    if (!focusedReport) {
      return;
    }

    autoOpenedDetailKeyRef.current = autoOpenKey;
    void openDetail(focusedReport);
  }, [
    data.filters.fromDateKey,
    data.filters.toDateKey,
    detailOpen,
    focusEmployeeId,
    openDetail,
    visibleReports
  ]);

  const closeDetail = () => {
    setDiscardDetailConfirmationOpen(false);
    setDetailOpen(false);
    setDetailPending(false);
    setSavePendingId(null);
    setBreakSavePendingId(null);
    setBreakCreatePendingSessionId(null);
    setCreatePendingDateKey(null);
    setCancelPendingDateKey(null);
    setCancelConfirmationDateKey(null);
    setViewPendingReportId(null);
    setDetailError(null);
    setDetailData(null);
    setSelectedViewReport(null);
    setSessionEdits({});
    setCreateEdits({});
    setBreakEdits({});
    setCreateBreakEdits({});
    setBreakEditErrors({});
    setBreakCreateErrors({});
    detailDirtyRef.current = false;
    setDetailDirty(false);
  };

  const detailActionPending = Boolean(
    detailPending ||
      savePendingId ||
      breakSavePendingId ||
      breakCreatePendingSessionId ||
      createPendingDateKey ||
      cancelPendingDateKey
  );

  const requestCloseDetail = () => {
    if (detailActionPending) {
      return;
    }

    if (detailData) {
      setDiscardDetailConfirmationOpen(true);
      return;
    }

    closeDetail();
  };

  useEffect(() => {
    if (!detailOpen || detailActionPending) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        requestCloseDetail();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [detailActionPending, detailDirty, detailOpen]);

  const saveSession = async (sessionId: string, timeZone: string) => {
    const edit = sessionEdits[sessionId];

    if (!edit.loginAt) {
      setDetailError('Login time is required before saving a correction.');
      return;
    }

    setSavePendingId(sessionId);
    setDetailError(null);

    try {
      await requestJson<{ session: { sessionId: string } }>(
        `/api/tenant/attendance/sessions/${sessionId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            loginAt: parseTimeZoneDateTimeLocalValue(edit.loginAt, timeZone),
            logoutAt: edit.logoutAt
              ? parseTimeZoneDateTimeLocalValue(edit.logoutAt, timeZone)
              : null
          })
        }
      );

      const currentDetail = detailData;
      if (currentDetail === null) {
        router.refresh();
        return;
      }

      await loadDetail(
        currentDetail.employee.id,
        currentDetail.filters.fromDateKey,
        currentDetail.filters.toDateKey,
        {
          cacheKey: getDetailCacheKey(
            currentDetail.employee.id,
            currentDetail.filters.fromDateKey,
            currentDetail.filters.toDateKey
          )
        }
      );
      router.refresh();
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Unable to save attendance correction');
    } finally {
      setSavePendingId(null);
    }
  };

  const cancelAttendanceDay = async () => {
    const day = detailData?.days.find(
      (candidate) => candidate.businessDateKey === cancelConfirmationDateKey
    );

    if (!detailData || !day?.businessDateKey || day.sessions.length === 0) {
      return;
    }

    setCancelPendingDateKey(day.businessDateKey);
    setDetailError(null);

    try {
      await requestJson<{ attendance: { cancelledSessionCount: number } }>(
        `/api/tenant/attendance/${detailData.employee.id}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ businessDateKey: day.businessDateKey })
        }
      );

      const currentDetail = detailData;
      await loadDetail(
        currentDetail.employee.id,
        currentDetail.filters.fromDateKey,
        currentDetail.filters.toDateKey,
        {
          cacheKey: getDetailCacheKey(
            currentDetail.employee.id,
            currentDetail.filters.fromDateKey,
            currentDetail.filters.toDateKey
          )
        }
      );
      router.refresh();
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Unable to cancel attendance');
    } finally {
      setCancelPendingDateKey(null);
      setCancelConfirmationDateKey(null);
    }
  };

  const saveBreak = async (
    breakId: string,
    timeZone: string,
    employeeId: string,
    fromDateKey: string,
    toDateKey: string
  ) => {
    const edit = breakEdits[breakId];

    if (!edit.breakStartAt) {
      setBreakEditErrors((current) => ({
        ...current,
        [breakId]: 'Break start time is required before saving break changes.'
      }));
      return;
    }

    setBreakSavePendingId(breakId);
    setBreakEditErrors((current) => {
      const { [breakId]: removed, ...next } = current;
      void removed;
      return next;
    });

    try {
      await requestJson<{ break: { breakId: string } }>(
        `/api/tenant/attendance/breaks/${breakId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            breakStartAt: parseTimeZoneDateTimeLocalValue(edit.breakStartAt, timeZone),
            breakEndAt: edit.breakEndAt
              ? parseTimeZoneDateTimeLocalValue(edit.breakEndAt, timeZone)
              : null
          })
        }
      );

      await loadDetail(employeeId, fromDateKey, toDateKey, {
        cacheKey: getDetailCacheKey(employeeId, fromDateKey, toDateKey)
      });
      router.refresh();
    } catch (error) {
      setBreakEditErrors((current) => ({
        ...current,
        [breakId]:
          error instanceof Error ? error.message : 'Unable to save break changes'
      }));
    } finally {
      setBreakSavePendingId(null);
    }
  };

  const createBreak = async (
    sessionId: string,
    timeZone: string,
    employeeId: string,
    fromDateKey: string,
    toDateKey: string
  ) => {
    const edit = createBreakEdits[sessionId];

    if (!edit.breakStartAt) {
      setBreakCreateErrors((current) => ({
        ...current,
        [sessionId]: 'Break start time is required before creating a break record.'
      }));
      return;
    }

    setBreakCreatePendingSessionId(sessionId);
    setBreakCreateErrors((current) => {
      const { [sessionId]: removed, ...next } = current;
      void removed;
      return next;
    });

    try {
      await requestJson<{ break: { breakId: string } }>(
        `/api/tenant/attendance/sessions/${sessionId}/breaks`,
        {
          method: 'POST',
          body: JSON.stringify({
            breakStartAt: parseTimeZoneDateTimeLocalValue(edit.breakStartAt, timeZone),
            breakEndAt: edit.breakEndAt
              ? parseTimeZoneDateTimeLocalValue(edit.breakEndAt, timeZone)
              : null
          })
        }
      );

      await loadDetail(employeeId, fromDateKey, toDateKey, {
        cacheKey: getDetailCacheKey(employeeId, fromDateKey, toDateKey)
      });
      router.refresh();
    } catch (error) {
      setBreakCreateErrors((current) => ({
        ...current,
        [sessionId]:
          error instanceof Error ? error.message : 'Unable to create break record'
      }));
    } finally {
      setBreakCreatePendingSessionId(null);
    }
  };

  const createSession = async (day: AttendanceDetailResponse['days'][number]) => {
    if (!detailData || !day.businessDateKey) {
      return;
    }

    const edit = createEdits[day.businessDateKey];

    if (!edit.loginAt) {
      setDetailError('Login time is required before creating a record.');
      return;
    }

    setCreatePendingDateKey(day.businessDateKey);
    setDetailError(null);

    try {
      await requestJson<{ session: { sessionId: string } }>(
        `/api/tenant/attendance/${detailData.employee.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            businessDateKey: day.businessDateKey,
            loginAt: parseTimeZoneDateTimeLocalValue(edit.loginAt, day.timezone),
            logoutAt: edit.logoutAt
              ? parseTimeZoneDateTimeLocalValue(edit.logoutAt, day.timezone)
              : null
          })
        }
      );

      await loadDetail(
        detailData.employee.id,
        detailData.filters.fromDateKey,
        detailData.filters.toDateKey,
        {
          cacheKey: getDetailCacheKey(
            detailData.employee.id,
            detailData.filters.fromDateKey,
            detailData.filters.toDateKey
          )
        }
      );
      router.refresh();
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Unable to create attendance record');
    } finally {
      setCreatePendingDateKey(null);
    }
  };

  const getStatusPillClass = (report: AttendanceReport) => {
    if (report.attendanceState === 'logged_in') {
      return 'status-pill-brand';
    }

    if (report.attendanceState === 'present' || report.attendanceState === 'full_day') {
      return 'status-pill-success';
    }

    if (report.attendanceState === 'half_day') {
      return 'status-pill-brand';
    }

    if (report.attendanceState === 'short_day') {
      return 'status-pill-warning';
    }

    if (
      report.attendanceState === 'missed' ||
      report.attendanceState === 'attendance_not_marked'
    ) {
      return 'status-pill-warning';
    }

    if (report.attendanceState === 'holiday' || report.attendanceState === 'off_day') {
      return 'status-pill-neutral';
    }

    return 'status-pill-brand';
  };

  const canOpenDetail = (report: AttendanceReport) =>
    report.attendanceState === 'missed' ||
    report.attendanceState === 'present' ||
    report.attendanceState === 'full_day' ||
    report.attendanceState === 'half_day' ||
    report.attendanceState === 'short_day' ||
    report.attendanceState === 'attendance_not_marked' ||
    report.attendanceState === 'logged_in';

  const paginationStart =
    data.pagination.total === 0 ? 0 : (data.pagination.page - 1) * data.pagination.pageSize + 1;
  const paginationEnd = Math.min(
    data.pagination.page * data.pagination.pageSize,
    data.pagination.total
  );

  return (
    <>
      <div className="space-y-6">
        <AttendanceTabs active="attendance" />
        <AttendanceSummaryCards
          cards={stats}
          selectedFilter={appliedFilters.attendanceState}
          onSelect={applySummaryCardFilter}
        />

        <SectionCard
          title="Attendance"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={refreshData}
                disabled={pending}
              >
                {pending ? 'Refreshing...' : 'Refresh'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={openExportModal}
              >
                Export
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-subtle)] bg-white text-lg font-semibold text-[color:var(--text-muted)] transition hover:border-[color:var(--brand-primary)] hover:text-[color:var(--brand-primary)]"
                onClick={() => {
                  setShowHelp((current) => !current);
                }}
                aria-label="Toggle attendance help"
                aria-expanded={showHelp}
              >
                i
              </button>
            </div>
          }
        >
          {showHelp ? (
            <div className="surface-muted mb-6 rounded-[var(--radius-xl)] p-5 text-sm leading-7 text-[color:var(--text-muted)]">
              Attendance is calculated using each employee&apos;s active work schedule,
              timezone, and business date. Open a record to review the day&apos;s details
              and correct login or logout times when needed.
            </div>
          ) : null}

          <AttendanceFilterBar
            values={filters}
            options={filterOptions}
            pending={pending}
            error={filterError}
            dateDisplaySettings={dateDisplaySettings}
            onChange={(field, value) => {
              setFilters((current) => ({ ...current, [field]: value }));
            }}
            onApply={applyFilters}
            onReset={resetFilters}
          />
          {/*
          <div className="grid gap-3 lg:grid-cols-3">
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              Search
              <input
              aria-label="Search employees"
              disabled={pending}
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  search: event.target.value
                }));
              }}
              placeholder="Search employees"
              className="control-input min-w-0"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              Department
              <select
              aria-label="Department"
              disabled={pending}
              value={filters.department}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  department: event.target.value
                }));
              }}
              className="control-input min-w-0"
            >
              <option value="">All departments</option>
              {filterOptions.departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              Status
              <select
              aria-label="Attendance status"
              disabled={pending}
              value={filters.attendanceState}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  attendanceState: event.target.value
                }));
              }}
              className="control-input min-w-0"
            >
              <option value="">All statuses</option>
              {filterOptions.attendanceStates.map((state) => (
                <option key={state} value={state}>
                  {formatAttendanceStateLabel(state)}
                </option>
              ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              Work mode
              <select
                aria-label="Work mode"
                disabled={pending}
                value={filters.workMode}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    workMode: event.target.value
                  }));
                }}
                className="control-input min-w-0"
              >
                <option value="">All work modes</option>
                {filterOptions.workModes.map((workMode) => (
                  <option key={workMode} value={workMode}>
                    {formatWorkModeLabel(workMode)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              From date
              <FormattedDateInput
                value={filters.fromDate}
                disabled={pending}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    fromDate: event.target.value
                  }));
                }}
                className="control-input min-w-0"
                aria-label="From date"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
              To date
              <FormattedDateInput
                value={filters.toDate}
                disabled={pending}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    toDate: event.target.value
                  }));
                }}
                className="control-input min-w-0"
                aria-label="To date"
              />
            </label>
            <div className="flex items-end justify-start gap-2 lg:justify-end">
              <button
                type="button"
                onClick={applyFilters}
                disabled={pending}
                className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? 'Applying filters...' : 'Apply filters'}
              </button>
              <button
                type="button"
                onClick={resetFilters}
                disabled={pending}
                className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? 'Resetting...' : 'Reset'}
              </button>
            </div>
          </div>

          {filterError ? <div className="feedback-error mt-4">{filterError}</div> : null} */}

          <div className={`relative mt-6 transition-opacity ${pending ? 'opacity-50' : ''}`}>
            <div className="table-shell overflow-x-auto">
              <table className="w-full min-w-0 table-fixed text-sm">
                <colgroup>
                  <col className="w-[26%]" /><col className="w-[14%]" /><col className="w-[12%]" />
                  <col className="w-[12%]" /><col className="w-[14%]" /><col className="w-[12%]" /><col className="w-[10%]" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                  <tr>
                    {['Employee', 'Date', 'Login', 'Logout', 'Total working', 'Total break', 'Actions'].map((heading) => (
                      <th key={heading} className="whitespace-nowrap px-5 py-3.5">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--border)]">
                  {visibleReports.length === 0 ? (
                    <tr><td colSpan={7} className="px-5 py-12 text-center text-[color:var(--text-muted)]">No attendance records match your current filters.</td></tr>
                  ) : visibleReports.map((report) => (
                    <tr key={report.reportId} className="align-middle">
                      <td className="px-5 py-4"><div className="flex flex-col items-start gap-1.5"><p className="flex items-center gap-2 font-semibold text-slate-900"><Link href={`/app/employees/${report.employeeId}`} className="truncate hover:underline">{report.displayName}</Link><span className="text-xs text-[color:var(--text-muted)]" aria-hidden="true">↗</span></p><span className="text-xs text-[color:var(--text-muted)]">{report.employeeCode ?? 'Code not set'}</span><span className="text-xs text-[color:var(--text-muted)]">{report.departmentName ?? 'Not linked'}</span><span className={getStatusPillClass(report)} title={`Day status: ${report.reportCode}`} aria-label={`Day status: ${report.reportCode}`}>{report.attendanceLabel}</span>{report.liveActivity.state === 'on_break' ? <span className="status-pill-warning" title={report.liveActivity.detail} aria-label={`Live activity: ${report.liveActivity.label}. ${report.liveActivity.detail}`}>{report.liveActivity.label}</span> : null}<span className={report.workMode ? 'status-pill-neutral' : 'text-xs text-[color:var(--text-soft)]'} title={`Work mode: ${formatWorkModeLabel(report.workMode)}`}>{formatWorkModeLabel(report.workMode)}</span></div></td>
                      <td className="px-5 py-4"><AttendanceDateCell value={report.businessDateKey} /></td>
                      <td className="px-5 py-4 text-slate-700">{report.loginTimeLabel}</td>
                      <td className="px-5 py-4 text-slate-700">{report.logoutTimeLabel}</td>
                      <td className="px-5 py-4 text-slate-700">{report.totalWorkedLabel}</td>
                      <td className="px-5 py-4 text-slate-700">{report.totalBreakLabel}</td>
                      <td className="px-5 py-4">
                        {canOpenDetail(report) ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void openDetail(report);
                              }}
                              disabled={viewPendingReportId === report.reportId}
                              className="btn-secondary !rounded-full !px-3 !py-2"
                              aria-label={`View attendance detail for ${report.displayName}`}
                            >
                              {viewPendingReportId === report.reportId ? spinnerIcon : eyeIcon}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void openEditDetailFromReport(report);
                              }}
                              disabled={viewPendingReportId === report.reportId}
                              className="btn-primary !rounded-full !px-3 !py-2"
                            >
                              Edit
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm text-[color:var(--text-muted)]">--</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TableLoading pending={pending} />
          </div>

          <AttendancePagination
            start={paginationStart}
            end={paginationEnd}
            total={data.pagination.total}
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            pageSize={data.pagination.pageSize}
            pending={pending}
            onPageChange={goToPage}
            onPageSizeChange={changePageSize}
          />
        </SectionCard>
      </div>

      {exportModalOpen ? (
        <>
          <button
            type="button"
            aria-label="Close export attendance dialog"
            className="app-drawer-backdrop"
            onClick={() => {
              if (exportPending) {
                return;
              }
              setExportModalOpen(false);
              setExportError(null);
            }}
          />
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center">
            <div className="my-4 w-full max-w-xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-[0_24px_56px_rgba(15,23,42,0.16)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Export attendance</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Choose export range
                  </h3>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Export keeps the same flat table format shown in attendance list.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={exportPending}
                  onClick={() => {
                    setExportModalOpen(false);
                    setExportError(null);
                  }}
                >
                  Close
                </button>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={
                    exportMode === 'month'
                      ? 'btn-primary !rounded-full !px-4 !py-2'
                      : 'btn-secondary !rounded-full !px-4 !py-2'
                  }
                  onClick={() => {
                    setExportMode('month');
                    setExportError(null);
                  }}
                >
                  Month-wise
                </button>
                <button
                  type="button"
                  className={
                    exportMode === 'range'
                      ? 'btn-primary !rounded-full !px-4 !py-2'
                      : 'btn-secondary !rounded-full !px-4 !py-2'
                  }
                  onClick={() => {
                    setExportMode('range');
                    setExportError(null);
                  }}
                >
                  Date range
                </button>
              </div>

              <div className="mt-5">
                {exportMode === 'month' ? (
                  <label className="space-y-2 text-sm">
                    <span className="font-medium text-slate-700">Select month</span>
                    <input
                      type="month"
                      value={exportMonth}
                      max={todayMonthKey}
                      onChange={(event) => {
                        setExportMonth(event.target.value);
                        setExportError(null);
                      }}
                      className="control-input"
                    />
                  </label>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-2 text-sm">
                      <span className="font-medium text-slate-700">From date</span>
                      <FormattedDateInput
                                                value={exportFromDate}
                        max={todayDateKey}
                        onChange={(event) => {
                          setExportFromDate(event.target.value);
                          setExportError(null);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium text-slate-700">To date</span>
                      <FormattedDateInput
                                                value={exportToDate}
                        max={todayDateKey}
                        onChange={(event) => {
                          setExportToDate(event.target.value);
                          setExportError(null);
                        }}
                        className="control-input"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-3 rounded-[1rem] border border-[color:var(--border)] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Employees</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Select which employees to include in the export.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn-secondary !rounded-full !px-4 !py-2"
                      onClick={() => {
                        setExportEmployeeIds(exportEmployeeOptions.map((employee) => employee.employeeId));
                      }}
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      className="btn-secondary !rounded-full !px-4 !py-2"
                      onClick={() => {
                        setExportEmployeeIds([]);
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <label className="space-y-2 text-sm">
                  <span className="font-medium text-slate-700">Search employees</span>
                  <input
                    type="search"
                    value={exportEmployeeSearch}
                    onChange={(event) => {
                      setExportEmployeeSearch(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Search by name, code, or department"
                  />
                </label>

                <div className="max-h-56 overflow-y-auto rounded-[0.9rem] border border-[color:var(--border-soft)]">
                  {filteredExportEmployees.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-[color:var(--text-muted)]">
                      No employees match your search.
                    </p>
                  ) : (
                    filteredExportEmployees.map((employee) => {
                      const isSelected = exportEmployeeIds.includes(employee.employeeId);

                      return (
                        <label
                          key={employee.employeeId}
                          className="flex cursor-pointer items-start gap-3 border-b border-[color:var(--border-soft)] px-4 py-3 last:border-b-0"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              toggleExportEmployee(employee.employeeId);
                            }}
                            className="mt-1 h-4 w-4 rounded border-[color:var(--border-strong)]"
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-slate-900">
                              {employee.displayName}
                            </span>
                            <span className="block text-xs text-[color:var(--text-muted)]">
                              {[employee.employeeCode, employee.departmentName]
                                .filter((value): value is string => Boolean(value))
                                .join(' · ') || 'All departments'}
                            </span>
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>

                <p className="text-xs text-[color:var(--text-muted)]">
                  {selectedExportEmployeeCount === 0
                    ? 'All employees will be included.'
                    : `${String(selectedExportEmployeeCount)} employee${
                        selectedExportEmployeeCount === 1 ? '' : 's'
                      } selected.`}
                </p>
              </div>

              <div className="surface-muted mt-5 rounded-[1rem] p-4 text-sm">
                {exportRangeState.error ? (
                  <p className="text-rose-600">{exportRangeState.error}</p>
                ) : (
                  <>
                    <p className="text-[color:var(--text-muted)]">
                      Date range: {exportRangeState.fromDateKey} to {exportRangeState.toDateKey}
                    </p>
                    <p className="mt-1 font-medium text-slate-900">
                      Total days: {exportRangeState.totalDays}
                    </p>
                    <p className="mt-1 text-[color:var(--text-muted)]">
                      Employees:{' '}
                      {selectedExportEmployeeCount === 0
                        ? 'All'
                        : `${String(selectedExportEmployeeCount)} selected`}
                    </p>
                  </>
                )}
              </div>

              {exportError ? <div className="feedback-error mt-4">{exportError}</div> : null}

              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={exportPending}
                  onClick={() => {
                    setExportModalOpen(false);
                    setExportError(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={exportPending || Boolean(exportRangeState.error)}
                  onClick={() => {
                    void runExport();
                  }}
                >
                  {exportPending ? 'Preparing export...' : 'Download CSV'}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {detailOpen ? (
        <>
          <button
            type="button"
            aria-label="Close attendance detail drawer"
            className="app-drawer-backdrop"
            onMouseDown={requestCloseDetail}
            onClick={requestCloseDetail}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Attendance detail</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {detailData ? detailData.employee.displayName : 'Loading attendance'}
                </h2>
                {detailData ? (
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    {detailData.employee.designation ?? 'Designation not set'} |{' '}
                    {detailData.employee.departmentName ?? 'Department not linked'} |{' '}
                    {detailData.employee.office ?? 'Office not linked'}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={requestCloseDetail}
                className="btn-secondary"
                disabled={detailActionPending}
              >
                {detailActionPending ? 'Working...' : 'Close'}
              </button>
            </div>

            {detailError ? <div className="feedback-error mt-6">{detailError}</div> : null}

            {detailPending ? (
              <div className="mt-6 text-sm text-[color:var(--text-muted)]">Loading attendance details...</div>
            ) : detailData ? (
              <div className="mt-6 space-y-6">
                {detailData.days.length === 0 ? (
                  <div className="surface-muted rounded-[var(--radius-xl)] p-5 text-sm text-[color:var(--text-muted)]">
                    No attendance sessions were found for the selected period.
                  </div>
                ) : (
                  detailData.days.map((day) => (
                    <section key={day.businessDateKey} className="surface-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="section-label">
                            {day.businessDateKey
                              ? formatDisplayDate(day.businessDateKey, 'Attendance day', dateDisplaySettings)
                              : 'Attendance day'}
                          </p>
                          <h3 className="mt-2 text-lg font-semibold text-slate-900">{day.label}</h3>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            Worked {day.totalWorkedLabel} | Breaks {day.totalBreakLabel} | {day.timezone}
                          </p>
                        </div>
                        {day.sessions.length > 0 && day.businessDateKey ? (
                          <button
                            type="button"
                            className="btn-secondary !border-rose-200 !text-rose-700 hover:!border-rose-300"
                            onClick={() => {
                              setCancelConfirmationDateKey(day.businessDateKey);
                            }}
                            disabled={cancelPendingDateKey === day.businessDateKey}
                          >
                            {cancelPendingDateKey === day.businessDateKey
                              ? 'Cancelling...'
                              : 'Cancel attendance'}
                          </button>
                        ) : null}
                      </div>

                      <div className="mt-5 space-y-4">
                        {day.sessions.length === 0 ? (
                          (() => {
                            const dayKey = day.businessDateKey ?? '';

                            return (
                          <div className="rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                            <p className="text-sm text-[color:var(--text-muted)]">
                              No sessions recorded for this attendance day. Create one using local time in{' '}
                              {day.timezone}.
                            </p>
                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                              <label className="space-y-2 text-sm">
                                <span className="font-medium text-slate-700">Login time</span>
                                <input
                                  type="datetime-local"
                                  value={createEdits[dayKey].loginAt}
                                  onChange={(event) => {
                                    detailDirtyRef.current = true;
                                    setDetailDirty(true);
                                    setCreateEdits((current) => ({
                                      ...current,
                                      [dayKey]: {
                                        loginAt: event.target.value,
                                        logoutAt: current[dayKey].logoutAt
                                      }
                                    }));
                                  }}
                                  className="control-input"
                                  placeholder={dateTimeHint}
                                />
                                <DateInputAssist
                                  mode="datetime"
                                  value={createEdits[dayKey].loginAt}
                                  settings={dateDisplaySettings}
                                  timezone={day.timezone}
                                />
                              </label>
                              <label className="space-y-2 text-sm">
                                <span className="font-medium text-slate-700">Logout time (optional)</span>
                                <input
                                  type="datetime-local"
                                  value={createEdits[dayKey].logoutAt}
                                  onChange={(event) => {
                                    detailDirtyRef.current = true;
                                    setDetailDirty(true);
                                    setCreateEdits((current) => ({
                                      ...current,
                                      [dayKey]: {
                                        loginAt: current[dayKey].loginAt,
                                        logoutAt: event.target.value
                                      }
                                    }));
                                  }}
                                  className="control-input"
                                  placeholder={dateTimeHint}
                                />
                                <DateInputAssist
                                  mode="datetime"
                                  value={createEdits[dayKey].logoutAt}
                                  settings={dateDisplaySettings}
                                  timezone={day.timezone}
                                />
                              </label>
                            </div>
                            <div className="mt-4">
                              <button
                                type="button"
                                onClick={() => {
                                  void createSession(day);
                                }}
                                disabled={
                                  !day.businessDateKey ||
                                  createPendingDateKey === day.businessDateKey
                                }
                                className="btn-primary"
                              >
                                  {createPendingDateKey === day.businessDateKey
                                  ? 'Creating session record...'
                                  : 'Create session record'}
                              </button>
                            </div>
                          </div>
                            );
                          })()
                        ) : (
                          day.sessions.map((session) => (
                            <div key={session.id} className="rounded-[1.25rem] border border-[color:var(--border)] p-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-slate-900">Session</p>
                                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                    Worked {session.workedLabel} | Breaks {session.breakLabel}
                                  </p>
                                </div>
                                <span className={session.active ? 'status-pill-brand' : 'status-pill-success'}>
                                  {session.active ? 'Active' : 'Closed'}
                                </span>
                              </div>

                              <div className="mt-4 grid gap-4 md:grid-cols-2">
                                <label className="space-y-2 text-sm">
                                  <span className="font-medium text-slate-700">Login time</span>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdits[session.id].loginAt}
                                    onChange={(event) => {
                                      detailDirtyRef.current = true;
                                      setDetailDirty(true);
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: event.target.value,
                                          logoutAt: current[session.id].logoutAt
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={sessionEdits[session.id].loginAt}
                                    settings={dateDisplaySettings}
                                    timezone={day.timezone}
                                  />
                                </label>
                                <label className="space-y-2 text-sm">
                                  <span className="font-medium text-slate-700">Logout time</span>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdits[session.id].logoutAt}
                                    onChange={(event) => {
                                      detailDirtyRef.current = true;
                                      setDetailDirty(true);
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: current[session.id].loginAt,
                                          logoutAt: event.target.value
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={sessionEdits[session.id].logoutAt}
                                    settings={dateDisplaySettings}
                                    timezone={day.timezone}
                                  />
                                </label>
                              </div>

                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-sm text-[color:var(--text-muted)]">
                                  {session.breaks.length > 0 || session.skippedBreaks.length > 0
                                    ? [
                                        session.breaks.length
                                          ? String(session.breaks.length) +
                                            ' break ' +
                                            (session.breaks.length === 1 ? 'entry' : 'entries') +
                                            ' recorded'
                                          : null,
                                        session.skippedBreaks.length
                                          ? String(session.skippedBreaks.length) +
                                            ' scheduled ' +
                                            (session.skippedBreaks.length === 1 ? 'break' : 'breaks') +
                                            ' skipped'
                                          : null
                                      ].filter(Boolean).join(' · ') + '.'
                                    : 'No breaks recorded for this session.'}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void saveSession(session.id, day.timezone);
                                  }}
                                  disabled={savePendingId === session.id}
                                  className="btn-primary"
                                >
                                  {savePendingId === session.id ? 'Saving...' : 'Save session changes'}
                                </button>
                              </div>

                              {session.breaks.length > 0 ? (
                                <div className="mt-4 space-y-2 rounded-[1rem] bg-[color:var(--surface-muted)] p-4">
                                  {session.breaks.map((attendanceBreak, index) => {
                                    const durationBadge = getBreakDurationBadge(
                                      breakEdits[attendanceBreak.id]
                                    );

                                    return (
                                      <div
                                        key={attendanceBreak.id}
                                        className="rounded-[0.9rem] border border-[color:var(--border)] bg-white p-3"
                                      >
                                        <div className="flex items-center justify-between gap-3">
                                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                            Break {index + 1}
                                            {attendanceBreak.source === 'auto_logout' ? (
                                              <span className="ml-2 status-pill-neutral">Auto-applied</span>
                                            ) : null}
                                          </p>
                                          <span className={durationBadge.className}>
                                            {durationBadge.label}
                                          </span>
                                        </div>
                                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                                        <label className="space-y-2 text-sm">
                                          <span className="font-medium text-slate-700">Start</span>
                                          <input
                                            type="datetime-local"
                                            value={breakEdits[attendanceBreak.id].breakStartAt}
                                            onChange={(event) => {
                                              detailDirtyRef.current = true;
                                              setDetailDirty(true);
                                              setBreakEdits((current) => ({
                                                ...current,
                                                [attendanceBreak.id]: {
                                                  breakStartAt: event.target.value,
                                                  breakEndAt: current[attendanceBreak.id].breakEndAt
                                                }
                                              }));
                                              setBreakEditErrors((current) => {
                                                const { [attendanceBreak.id]: removed, ...next } = current;
                                                void removed;
                                                return next;
                                              });
                                            }}
                                            className="control-input"
                                            placeholder={dateTimeHint}
                                          />
                                          <DateInputAssist
                                            mode="datetime"
                                            value={breakEdits[attendanceBreak.id].breakStartAt}
                                            settings={dateDisplaySettings}
                                            timezone={day.timezone}
                                          />
                                        </label>
                                        <label className="space-y-2 text-sm">
                                          <span className="font-medium text-slate-700">End</span>
                                          <input
                                            type="datetime-local"
                                            value={breakEdits[attendanceBreak.id].breakEndAt}
                                            onChange={(event) => {
                                              detailDirtyRef.current = true;
                                              setDetailDirty(true);
                                              setBreakEdits((current) => ({
                                                ...current,
                                                [attendanceBreak.id]: {
                                                  breakStartAt: current[attendanceBreak.id].breakStartAt,
                                                  breakEndAt: event.target.value
                                                }
                                              }));
                                              setBreakEditErrors((current) => {
                                                const { [attendanceBreak.id]: removed, ...next } = current;
                                                void removed;
                                                return next;
                                              });
                                            }}
                                            className="control-input"
                                            placeholder={dateTimeHint}
                                          />
                                          <DateInputAssist
                                            mode="datetime"
                                            value={breakEdits[attendanceBreak.id].breakEndAt}
                                            settings={dateDisplaySettings}
                                            timezone={day.timezone}
                                          />
                                        </label>
                                      </div>
                                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-xs text-[color:var(--text-muted)]">
                                          Local timezone: {day.timezone}
                                        </p>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void saveBreak(
                                              attendanceBreak.id,
                                              day.timezone,
                                              detailData.employee.id,
                                              detailData.filters.fromDateKey,
                                              detailData.filters.toDateKey
                                            );
                                          }}
                                          disabled={breakSavePendingId === attendanceBreak.id}
                                          className="btn-secondary !rounded-full !px-4 !py-2"
                                        >
                                          {breakSavePendingId === attendanceBreak.id
                                            ? 'Saving break changes...'
                                            : 'Save break changes'}
                                        </button>
                                      </div>
                                      {breakEditErrors[attendanceBreak.id] ? (
                                        <p className="mt-2 text-xs text-rose-600">
                                          {breakEditErrors[attendanceBreak.id]}
                                        </p>
                                      ) : null}
                                    </div>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {session.skippedBreaks.length > 0 ? (
                                <div className="mt-4 space-y-2 rounded-[1rem] border border-amber-200 bg-amber-50 p-4">
                                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
                                    Skipped scheduled breaks
                                  </p>
                                  {session.skippedBreaks.map((skippedBreak) => (
                                    <div
                                      key={skippedBreak.id}
                                      className="rounded-[0.9rem] border border-amber-200 bg-white p-3 text-sm"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="font-semibold text-slate-900">
                                          {skippedBreak.name}{' '}
                                          <span className="font-normal text-[color:var(--text-muted)]">
                                            {skippedBreak.startTime} - {skippedBreak.endTime}
                                          </span>
                                        </p>
                                        <span className="status-pill-warning">Skipped by employee</span>
                                      </div>
                                      <p className="mt-2 text-[color:var(--text-muted)]">
                                        <strong className="text-slate-800">Reason:</strong>{' '}
                                        {skippedBreak.reason}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              ) : null}

                              <div className="mt-4 rounded-[1rem] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                  Add break record
                                </p>
                                <div className="mt-3 grid gap-3 md:grid-cols-2">
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">Start</span>
                                    <input
                                      type="datetime-local"
                                        value={createBreakEdits[session.id].breakStartAt}
                                        onChange={(event) => {
                                          detailDirtyRef.current = true;
                                          setDetailDirty(true);
                                          setCreateBreakEdits((current) => ({
                                            ...current,
                                            [session.id]: {
                                              breakStartAt: event.target.value,
                                              breakEndAt: current[session.id].breakEndAt
                                            }
                                          }));
                                          setBreakCreateErrors((current) => {
                                            const { [session.id]: removed, ...next } = current;
                                            void removed;
                                            return next;
                                          });
                                        }}
                                        className="control-input"
                                        placeholder={dateTimeHint}
                                      />
                                      <DateInputAssist
                                        mode="datetime"
                                        value={createBreakEdits[session.id].breakStartAt}
                                        settings={dateDisplaySettings}
                                        timezone={day.timezone}
                                      />
                                  </label>
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">End</span>
                                    <input
                                      type="datetime-local"
                                        value={createBreakEdits[session.id].breakEndAt}
                                        onChange={(event) => {
                                          detailDirtyRef.current = true;
                                          setDetailDirty(true);
                                          setCreateBreakEdits((current) => ({
                                            ...current,
                                            [session.id]: {
                                              breakStartAt: current[session.id].breakStartAt,
                                              breakEndAt: event.target.value
                                            }
                                          }));
                                          setBreakCreateErrors((current) => {
                                            const { [session.id]: removed, ...next } = current;
                                            void removed;
                                            return next;
                                          });
                                        }}
                                        className="control-input"
                                        placeholder={dateTimeHint}
                                      />
                                      <DateInputAssist
                                        mode="datetime"
                                        value={createBreakEdits[session.id].breakEndAt}
                                        settings={dateDisplaySettings}
                                        timezone={day.timezone}
                                      />
                                  </label>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                  <p className="text-xs text-[color:var(--text-muted)]">
                                    Local timezone: {day.timezone}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void createBreak(
                                        session.id,
                                        day.timezone,
                                        detailData.employee.id,
                                        detailData.filters.fromDateKey,
                                        detailData.filters.toDateKey
                                      );
                                    }}
                                    disabled={breakCreatePendingSessionId === session.id}
                                    className="btn-secondary !rounded-full !px-4 !py-2"
                                  >
                                    {breakCreatePendingSessionId === session.id
                                      ? 'Creating break record...'
                                      : 'Create break record'}
                                  </button>
                                </div>
                                {breakCreateErrors[session.id] ? (
                                  <p className="mt-2 text-xs text-rose-600">
                                    {breakCreateErrors[session.id]}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </section>
                  ))
                )}
              </div>
            ) : null}
          </aside>
        </>
      ) : null}
      <AttendanceViewDrawer
        open={viewDrawerOpen}
        pending={detailPending}
        error={detailError}
        detailData={detailData}
        report={selectedViewReport}
        dateDisplaySettings={dateDisplaySettings}
        onClose={() => {
          if (!detailPending) {
            setViewDrawerOpen(false);
          }
        }}
        onEdit={openEditDetail}
      />
      <ConfirmModal
        open={Boolean(cancelConfirmationDateKey)}
        title="Cancel attendance for this day?"
        message={
          <p>
            This will cancel all attendance sessions for {cancelConfirmationDateKey}. The day will return to
            Absent/Missed if no other attendance remains.
          </p>
        }
        confirmLabel={cancelPendingDateKey ? 'Cancelling...' : 'Cancel attendance'}
        confirmButtonClassName="btn-secondary !border-rose-200 !text-rose-700"
        pending={Boolean(cancelPendingDateKey)}
        onConfirm={() => {
          void cancelAttendanceDay();
        }}
        onCancel={() => {
          if (!cancelPendingDateKey) {
            setCancelConfirmationDateKey(null);
          }
        }}
      />
      <ConfirmModal
        open={discardDetailConfirmationOpen}
        title={detailDirty ? 'Discard attendance changes?' : 'Close attendance editor?'}
        message={
          <p>
            {detailDirty
              ? 'Your unsaved attendance or break changes will be lost.'
              : 'Close the attendance editor without saving any changes?'}
          </p>
        }
        confirmLabel={detailDirty ? 'Discard changes' : 'Close editor'}
        confirmButtonClassName="btn-secondary !border-rose-200 !text-rose-700"
        onConfirm={closeDetail}
        onCancel={() => {
          if (!detailActionPending) {
            setDiscardDetailConfirmationOpen(false);
          }
        }}
      />
    </>
  );
}
