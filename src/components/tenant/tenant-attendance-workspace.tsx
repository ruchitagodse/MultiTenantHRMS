'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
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

const formatAttendanceStateLabel = (state: AttendanceReport['attendanceState']) => {
  if (state === 'attendance_not_marked') {
    return 'Attendance not marked';
  }

  if (state === 'logged_in') {
    return 'Loggedin';
  }

  if (state === 'full_day') {
    return 'Full day';
  }

  if (state === 'half_day') {
    return 'Half day';
  }

  if (state === 'short_day') {
    return 'Short day';
  }

  return state.replaceAll('_', ' ');
};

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
  initialDateDisplaySettings
}: TenantAttendanceWorkspaceProps) {
  const router = useRouter();
  const { settings: tenantDateTimeSettings, dateHint } = useTenantDateTimeFormat();
  const dateDisplaySettings = initialDateDisplaySettings ?? tenantDateTimeSettings;
  const dateTimeHint = getDisplayDateTimeFormatLabel(dateDisplaySettings);
  const AttendanceDateCell = ({ value }: { value: string | null }) => (
    <div className="min-w-0">
      <p className="text-sm text-slate-700">{formatDisplayDate(value, '--', dateDisplaySettings)}</p>
      <p className="mt-1 text-xs text-[color:var(--text-muted)]">Format: {dateHint}</p>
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
  const [detailPending, setDetailPending] = useState(false);
  const [savePendingId, setSavePendingId] = useState<string | null>(null);
  const [breakSavePendingId, setBreakSavePendingId] = useState<string | null>(null);
  const [breakCreatePendingSessionId, setBreakCreatePendingSessionId] = useState<string | null>(null);
  const [createPendingDateKey, setCreatePendingDateKey] = useState<string | null>(null);
  const [cancelPendingDateKey, setCancelPendingDateKey] = useState<string | null>(null);
  const [cancelConfirmationDateKey, setCancelConfirmationDateKey] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AttendanceDetailResponse | null>(null);
  const [sessionEdits, setSessionEdits] = useState<Record<string, SessionEditState>>({});
  const [createEdits, setCreateEdits] = useState<Record<string, SessionCreateState>>({});
  const [breakEdits, setBreakEdits] = useState<Record<string, BreakEditState>>({});
  const [createBreakEdits, setCreateBreakEdits] = useState<Record<string, BreakCreateState>>({});
  const [breakEditErrors, setBreakEditErrors] = useState<Record<string, string>>({});
  const [breakCreateErrors, setBreakCreateErrors] = useState<Record<string, string>>({});
  const [viewPendingReportId, setViewPendingReportId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, AttendanceDetailResponse>>({});
  const autoOpenedDetailKeyRef = useRef<string | null>(null);
  const [filters, setFilters] = useState({
    search: '',
    department: '',
    attendanceState: '',
    fromDate: data.filters.fromDateKey,
    toDate: data.filters.toDateKey
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    department: '',
    attendanceState: ''
  });

  useEffect(() => {
    setFilters((current) => ({
      ...current,
      fromDate: data.filters.fromDateKey,
      toDate: data.filters.toDateKey
    }));
  }, [data.filters.fromDateKey, data.filters.toDateKey]);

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
        tone: 'brand' as const
      },
      {
        label: data.filters.isRange ? 'Marked in range' : 'Marked on date',
        value: data.summary.markedCount,
        hint: data.filters.isRange
          ? 'Employees with attendance marked in the selected date range.'
          : 'Employees with attendance marked on the selected date.',
        tone: 'success' as const
      },
      {
        label: data.filters.isRange ? 'Active on end date' : 'Active now',
        value: data.summary.activeCount,
        hint: data.filters.isRange
          ? 'Employees still active on the selected range end date.'
          : 'Employees currently checked in or on an active break.',
        tone: 'brand' as const
      },
      {
        label: data.filters.isRange ? 'Pending in range' : 'Pending',
        value: data.summary.pendingCount,
        hint: data.filters.isRange
          ? 'Employees without attendance in the selected date range.'
          : 'Employees without attendance marked for the selected date.',
        tone: 'warning' as const
      }
    ],
    [data.filters.isRange, data.summary]
  );

  const filterOptions = useMemo(() => {
    const departments = Array.from(
      new Set(
        data.reports
          .map((report) => report.departmentName?.trim())
          .filter((department): department is string => Boolean(department))
      )
    ).sort((left, right) => left.localeCompare(right));

    const attendanceStates = Array.from(
      new Set(data.reports.map((report) => report.attendanceState))
    );

    return { departments, attendanceStates };
  }, [data.reports]);

  const exportEmployeeOptions = useMemo<ExportEmployeeOption[]>(() => {
    const uniqueEmployees = new Map<string, ExportEmployeeOption>();

    for (const report of data.reports) {
      if (!uniqueEmployees.has(report.employeeId)) {
        uniqueEmployees.set(report.employeeId, {
          employeeId: report.employeeId,
          displayName: report.displayName,
          employeeCode: report.employeeCode,
          departmentName: report.departmentName
        });
      }
    }

    return Array.from(uniqueEmployees.values()).sort((left, right) =>
      left.displayName.localeCompare(right.displayName)
    );
  }, [data.reports]);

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

      const matchesAttendanceState =
        !appliedFilters.attendanceState ||
        report.attendanceState === appliedFilters.attendanceState;

      return matchesEmployeeFocus && matchesSearch && matchesDepartment && matchesAttendanceState;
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

  const applyFilters = () => {
    setAppliedFilters({
      search: filters.search,
      department: filters.department,
      attendanceState: filters.attendanceState
    });

    const fromDate = filters.fromDate || filters.toDate;
    const toDate = filters.toDate || filters.fromDate;
    const params = new URLSearchParams();

    if (fromDate) {
      params.set('fromDate', fromDate);
    }

    if (toDate) {
      params.set('toDate', toDate);
    }

    startTransition(() => {
      router.push(params.size > 0 ? `/app/attendance?${params.toString()}` : '/app/attendance');
    });
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      department: '',
      attendanceState: '',
      fromDate: '',
      toDate: ''
    });
    setAppliedFilters({
      search: '',
      department: '',
      attendanceState: ''
    });

    startTransition(() => {
      router.push('/app/attendance');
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
    setDetailPending(true);
    setDetailError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', fromDate);
      params.set('toDate', toDate);

      const detail = await requestJson<AttendanceDetailResponse>(
        `/api/tenant/attendance/${employeeId}?${params.toString()}`
      );

      hydrateDetailEditorState(detail);
      const cacheKey = options?.cacheKey;
      if (cacheKey) {
        setDetailCache((current) => ({
          ...current,
          [cacheKey]: detail
        }));
      }
    } catch (error) {
      setDetailError(
        error instanceof Error ? error.message : 'Unable to load attendance detail'
      );
    } finally {
      setDetailPending(false);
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
    setDetailOpen(true);
    setDetailError(null);

    if (cachedDetail !== undefined) {
      hydrateDetailEditorState(cachedDetail);
    }
    setDetailPending(false);
    setViewPendingReportId(null);
    setDetailData(null);
    await loadDetail(report.employeeId, report.businessDateKey, report.businessDateKey, {
      cacheKey
    });
    setViewPendingReportId(null);
  }, [detailCache, hydrateDetailEditorState, loadDetail]);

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
    setSessionEdits({});
    setCreateEdits({});
    setBreakEdits({});
    setCreateBreakEdits({});
    setBreakEditErrors({});
    setBreakCreateErrors({});
  };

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

  const getLiveActivityClass = (report: AttendanceReport) => {
    switch (report.liveActivity.state) {
      case 'working':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
      case 'on_break':
        return 'border-amber-200 bg-amber-50 text-amber-800';
      case 'logged_out':
        return 'border-slate-200 bg-slate-50 text-slate-700';
      case 'not_started':
        return 'border-slate-200 bg-white text-slate-600';
      case 'on_leave':
        return 'border-sky-200 bg-sky-50 text-sky-800';
      case 'holiday':
      case 'off_day':
        return 'border-indigo-100 bg-indigo-50 text-indigo-800';
      case 'missed':
        return 'border-red-200 bg-red-50 text-red-700';
      default:
        return 'border-slate-200 bg-white text-slate-700';
    }
  };

  const canOpenDetail = (report: AttendanceReport) =>
    report.attendanceState === 'missed' ||
    report.attendanceState === 'present' ||
    report.attendanceState === 'full_day' ||
    report.attendanceState === 'half_day' ||
    report.attendanceState === 'short_day' ||
    report.attendanceState === 'attendance_not_marked' ||
    report.attendanceState === 'logged_in';

  return (
    <>
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              hint={stat.hint}
              tone={stat.tone}
            />
          ))}
        </div>

        <SectionCard
          title="Attendance"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/app/attendance/audit"
                className="btn-secondary"
              >
                Audit logs
              </Link>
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

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <input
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
            <select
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
            <select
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
            <div className="min-w-0">
              <FormattedDateInput
                                value={filters.fromDate}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    fromDate: event.target.value
                  }));
                }}
                className="control-input min-w-0"
                aria-label="From date"
              />
              <DateInputAssist
                mode="date"
                value={filters.fromDate}
                settings={dateDisplaySettings}
                showValue={false}
              />
            </div>
            <div className="min-w-0">
              <FormattedDateInput
                                value={filters.toDate}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    toDate: event.target.value
                  }));
                }}
                className="control-input min-w-0"
                aria-label="To date"
              />
              <DateInputAssist
                mode="date"
                value={filters.toDate}
                settings={dateDisplaySettings}
                showValue={false}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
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

          <div className="table-shell mt-6">
            <div className="max-h-[68vh] overflow-y-auto">
              <div className="table-grid-header sticky top-0 z-10 bg-white lg:grid-cols-[1.3fr_0.85fr_0.8fr_0.8fr_0.8fr_0.8fr_0.8fr_1.15fr_0.9fr_0.55fr]">
                <span>Employee</span>
                <span>Department</span>
                <span>Date</span>
                <span>Login</span>
                <span>Logout</span>
                <span>Total working</span>
                <span>Total break</span>
                <span>Status</span>
                <span>Work mode</span>
                <span>View</span>
              </div>

              {visibleReports.length === 0 ? (
                <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No attendance records match your current filters.
                </div>
              ) : (
                visibleReports.map((report) => (
                  <div
                    key={report.reportId}
                    className="table-grid-row lg:grid-cols-[1.3fr_0.85fr_0.8fr_0.8fr_0.8fr_0.8fr_0.8fr_1.15fr_0.9fr_0.55fr]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{report.displayName}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {report.employeeCode ?? 'Code not set'}
                      </p>
                    </div>
                    <p className="text-sm text-slate-700">
                      {report.departmentName ?? 'Not linked'}
                    </p>
                  <AttendanceDateCell value={report.businessDateKey} />
                    <div className="min-w-0">
                      <p className="text-sm text-slate-700">{report.loginTimeLabel}</p>
                    </div>
                    <p className="text-sm text-slate-700">{report.logoutTimeLabel}</p>
                    <p className="text-sm text-slate-700">{report.totalWorkedLabel}</p>
                    <p className="text-sm text-slate-700">{report.totalBreakLabel}</p>
                    <div className="min-w-0 space-y-2">
                      <span className={getStatusPillClass(report)}>{report.attendanceLabel}</span>
                      <div
                        className={[
                          'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold',
                          getLiveActivityClass(report)
                        ].join(' ')}
                      >
                        <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
                        {report.liveActivity.label}
                      </div>
                      <p className="text-xs text-[color:var(--text-soft)]">
                        {report.liveActivity.detail}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <span
                        className={
                          report.workMode
                            ? 'status-pill-neutral'
                            : 'text-sm text-[color:var(--text-soft)]'
                        }
                      >
                        {formatWorkModeLabel(report.workMode)}
                      </span>
                    </div>
                    <div>
                      {canOpenDetail(report) ? (
                        <button
                          type="button"
                          onClick={() => {
                            void openDetail(report);
                          }}
                          disabled={viewPendingReportId === report.reportId}
                          className="btn-secondary !rounded-full !px-3 !py-2"
                          aria-label={`Open attendance detail for ${report.displayName}`}
                        >
                          {viewPendingReportId === report.reportId ? spinnerIcon : eyeIcon}
                        </button>
                      ) : (
                        <span className="text-sm text-[color:var(--text-muted)]">--</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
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
            onClick={closeDetail}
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
              <button type="button" onClick={closeDetail} className="btn-secondary">
                Close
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
    </>
  );
}
