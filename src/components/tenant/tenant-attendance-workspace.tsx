'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getTenantAttendanceWorkspaceData } from '@/modules/attendance';

type TenantAttendanceWorkspaceProps = {
  data: Awaited<ReturnType<typeof getTenantAttendanceWorkspaceData>>;
};

type AttendanceReport = TenantAttendanceWorkspaceProps['data']['reports'][number];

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
        active: boolean;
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

const formatDurationLabel = (totalMinutes: number) => {
  const safeMinutes = Math.max(0, totalMinutes);
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
};

const getBreakDurationBadge = (edit: BreakEditState | undefined) => {
  if (!edit?.breakStartAt) {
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
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const getTimeZoneOffsetMs = (date: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const offsetLabel = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';

  if (offsetLabel === 'GMT') {
    return 0;
  }

  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(offsetLabel);

  if (!match) {
    return 0;
  }

  const sign = match[1] === '-' ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3] ?? '0');

  return sign * ((hours * 60) + minutes) * 60_000;
};

const toTimeZoneDateTimeValue = (value: string | null, timeZone: string) => {
  if (!value) {
    return '';
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = formatter.formatToParts(new Date(value));
  const readPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const year = readPart('year');
  const month = readPart('month');
  const day = readPart('day');
  const hours = readPart('hour');
  const minutes = readPart('minute');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const parseTimeZoneDateTimeValue = (value: string, timeZone: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    throw new Error('Date and time value is invalid');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const wallClockUtc = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wallClockUtc;

  for (let index = 0; index < 3; index += 1) {
    instant = wallClockUtc - getTimeZoneOffsetMs(new Date(instant), timeZone);
  }

  return new Date(instant).toISOString();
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

  return state.replaceAll('_', ' ');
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

export function TenantAttendanceWorkspace({ data }: TenantAttendanceWorkspaceProps) {
  const router = useRouter();
  const todayDateKey = formatDateKeyInTimeZone(new Date(), 'Asia/Kolkata');
  const todayMonthKey = todayDateKey.slice(0, 7);
  const [pending, startTransition] = useTransition();
  const [showHelp, setShowHelp] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>('month');
  const [exportMonth, setExportMonth] = useState(data.filters.toDateKey.slice(0, 7));
  const [exportFromDate, setExportFromDate] = useState(data.filters.fromDateKey);
  const [exportToDate, setExportToDate] = useState(data.filters.toDateKey);
  const [exportPending, setExportPending] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPending, setDetailPending] = useState(false);
  const [savePendingId, setSavePendingId] = useState<string | null>(null);
  const [breakSavePendingId, setBreakSavePendingId] = useState<string | null>(null);
  const [breakCreatePendingSessionId, setBreakCreatePendingSessionId] = useState<string | null>(null);
  const [createPendingDateKey, setCreatePendingDateKey] = useState<string | null>(null);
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

  const visibleReports = useMemo(() => {
    const searchTerm = appliedFilters.search.trim().toLowerCase();

    return data.reports.filter((report) => {
      const matchesSearch =
        !searchTerm ||
        (report.employeeCode ?? '').toLowerCase().includes(searchTerm) ||
        report.displayName.toLowerCase().includes(searchTerm) ||
        (report.phone ?? '').toLowerCase().includes(searchTerm) ||
        (report.email ?? '').toLowerCase().includes(searchTerm);

      const matchesDepartment =
        !appliedFilters.department || report.departmentName === appliedFilters.department;

      const matchesAttendanceState =
        !appliedFilters.attendanceState ||
        report.attendanceState === appliedFilters.attendanceState;

      return matchesSearch && matchesDepartment && matchesAttendanceState;
    });
  }, [appliedFilters, data.reports]);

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
      'Status'
    ];

    const rows = reports.map((report) =>
      [
        report.displayName,
        report.employeeCode,
        report.departmentName,
        report.businessDateKey,
        report.loginTimeLabel,
        report.logoutTimeLabel,
        report.attendanceLabel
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
    setExportModalOpen(true);
  };

  const runExport = async () => {
    if (exportRangeState.error) {
      setExportError(exportRangeState.error);
      return;
    }

    setExportPending(true);
    setExportError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', exportRangeState.fromDateKey);
      params.set('toDate', exportRangeState.toDateKey);

      if (appliedFilters.search.trim()) {
        params.set('search', appliedFilters.search.trim());
      }

      if (appliedFilters.department) {
        params.set('department', appliedFilters.department);
      }

      if (appliedFilters.attendanceState) {
        params.set('attendanceState', appliedFilters.attendanceState);
      }

      const response = await requestJson<{
        reports: AttendanceReport[];
      }>(`/api/tenant/attendance/export?${params.toString()}`);

      const fileName =
        exportRangeState.fromDateKey === exportRangeState.toDateKey
          ? `tenant-attendance-${exportRangeState.fromDateKey}.csv`
          : `tenant-attendance-${exportRangeState.fromDateKey}-to-${exportRangeState.toDateKey}.csv`;

      downloadCsv(response.reports, fileName);
      setExportModalOpen(false);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export attendance data');
    } finally {
      setExportPending(false);
    }
  };

  const hydrateDetailEditorState = (detail: AttendanceDetailResponse) => {
    setDetailData(detail);
    setSessionEdits(
      Object.fromEntries(
        detail.days.flatMap((day) =>
          day.sessions.map((session) => [
            session.id,
            {
              loginAt: toTimeZoneDateTimeValue(session.loginAt, day.timezone),
              logoutAt: toTimeZoneDateTimeValue(session.logoutAt, day.timezone)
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
            loginAt: '',
            logoutAt: ''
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
                breakStartAt: toTimeZoneDateTimeValue(
                  attendanceBreak.breakStartAt,
                  day.timezone
                ),
                breakEndAt: toTimeZoneDateTimeValue(attendanceBreak.breakEndAt, day.timezone)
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
  };

  const getDetailCacheKey = (employeeId: string, fromDate: string, toDate: string) =>
    `${employeeId}:${fromDate}:${toDate}`;

  const loadDetail = async (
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
      if (options?.cacheKey) {
        setDetailCache((current) => ({
          ...current,
          [options.cacheKey as string]: detail
        }));
      }
    } catch (error) {
      setDetailError(
        error instanceof Error ? error.message : 'Unable to load attendance detail'
      );
    } finally {
      setDetailPending(false);
    }
  };

  const openDetail = async (report: AttendanceReport) => {
    const cacheKey = getDetailCacheKey(
      report.employeeId,
      report.businessDateKey,
      report.businessDateKey
    );
    const cachedDetail = detailCache[cacheKey];

    setViewPendingReportId(report.reportId);
    setDetailOpen(true);
    setDetailError(null);

    if (cachedDetail) {
      hydrateDetailEditorState(cachedDetail);
      setDetailPending(false);
      setViewPendingReportId(null);
      return;
    }

    setDetailData(null);
    await loadDetail(report.employeeId, report.businessDateKey, report.businessDateKey, {
      cacheKey
    });
    setViewPendingReportId(null);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setDetailPending(false);
    setSavePendingId(null);
    setBreakSavePendingId(null);
    setBreakCreatePendingSessionId(null);
    setCreatePendingDateKey(null);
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

    if (!edit?.loginAt) {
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
            loginAt: parseTimeZoneDateTimeValue(edit.loginAt, timeZone),
            logoutAt: edit.logoutAt
              ? parseTimeZoneDateTimeValue(edit.logoutAt, timeZone)
              : null
          })
        }
      );

      if (detailData) {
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
      }
      router.refresh();
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Unable to save attendance correction');
    } finally {
      setSavePendingId(null);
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

    if (!edit?.breakStartAt) {
      setBreakEditErrors((current) => ({
        ...current,
        [breakId]: 'Break start time is required before saving break changes.'
      }));
      return;
    }

    setBreakSavePendingId(breakId);
    setBreakEditErrors((current) => {
      const next = { ...current };
      delete next[breakId];
      return next;
    });

    try {
      await requestJson<{ break: { breakId: string } }>(
        `/api/tenant/attendance/breaks/${breakId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            breakStartAt: parseTimeZoneDateTimeValue(edit.breakStartAt, timeZone),
            breakEndAt: edit.breakEndAt
              ? parseTimeZoneDateTimeValue(edit.breakEndAt, timeZone)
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

    if (!edit?.breakStartAt) {
      setBreakCreateErrors((current) => ({
        ...current,
        [sessionId]: 'Break start time is required before creating a break record.'
      }));
      return;
    }

    setBreakCreatePendingSessionId(sessionId);
    setBreakCreateErrors((current) => {
      const next = { ...current };
      delete next[sessionId];
      return next;
    });

    try {
      await requestJson<{ break: { breakId: string } }>(
        `/api/tenant/attendance/sessions/${sessionId}/breaks`,
        {
          method: 'POST',
          body: JSON.stringify({
            breakStartAt: parseTimeZoneDateTimeValue(edit.breakStartAt, timeZone),
            breakEndAt: edit.breakEndAt
              ? parseTimeZoneDateTimeValue(edit.breakEndAt, timeZone)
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

    if (!edit?.loginAt) {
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
            loginAt: parseTimeZoneDateTimeValue(edit.loginAt, day.timezone),
            logoutAt: edit.logoutAt
              ? parseTimeZoneDateTimeValue(edit.logoutAt, day.timezone)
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

    if (report.attendanceState === 'present') {
      return 'status-pill-success';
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
                onClick={() => setShowHelp((current) => !current)}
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

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(13rem,0.7fr)_minmax(13rem,0.7fr)_minmax(14rem,0.55fr)_minmax(14rem,0.55fr)]">
            <input
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  search: event.target.value
                }))
              }
              placeholder="Search employees"
              className="control-input"
            />
            <select
              value={filters.department}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  department: event.target.value
                }))
              }
              className="control-input"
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
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  attendanceState: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All statuses</option>
              {filterOptions.attendanceStates.map((state) => (
                <option key={state} value={state}>
                  {formatAttendanceStateLabel(state)}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filters.fromDate}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  fromDate: event.target.value
                }))
              }
              className="control-input min-w-[14rem]"
              aria-label="From date"
            />
            <input
              type="date"
              value={filters.toDate}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  toDate: event.target.value
                }))
              }
              className="control-input min-w-[14rem]"
              aria-label="To date"
            />
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={applyFilters} className="btn-primary">
              Apply filters
            </button>
            <button type="button" onClick={resetFilters} className="btn-secondary">
              Reset
            </button>
          </div>

          <div className="table-shell mt-6">
            <div className="table-grid-header lg:grid-cols-[1.4fr_0.9fr_0.9fr_0.8fr_0.8fr_0.9fr_0.55fr]">
              <span>Employee</span>
              <span>Department</span>
              <span>Date</span>
              <span>Login</span>
              <span>Logout</span>
              <span>Status</span>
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
                  className="table-grid-row lg:grid-cols-[1.4fr_0.9fr_0.9fr_0.8fr_0.8fr_0.9fr_0.55fr]"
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
                  <p className="text-sm text-slate-700">{report.businessDateKey}</p>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">{report.loginTimeLabel}</p>
                  </div>
                  <p className="text-sm text-slate-700">{report.logoutTimeLabel}</p>
                  <div>
                    <span className={getStatusPillClass(report)}>{report.attendanceLabel}</span>
                  </div>
                  <div>
                    {canOpenDetail(report) ? (
                      <button
                        type="button"
                        onClick={() => openDetail(report)}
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-xl rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-[0_24px_56px_rgba(15,23,42,0.16)]">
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
                      <input
                        type="date"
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
                      <input
                        type="date"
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
                  onClick={runExport}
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
                  {detailData?.employee.displayName ?? 'Loading attendance'}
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
                    <section key={day.businessDateKey ?? 'empty'} className="surface-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="section-label">{day.businessDateKey ?? 'Attendance day'}</p>
                          <h3 className="mt-2 text-lg font-semibold text-slate-900">{day.label}</h3>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            Worked {day.totalWorkedLabel} | Breaks {day.totalBreakLabel} | {day.timezone}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 space-y-4">
                        {day.sessions.length === 0 ? (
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
                                  value={createEdits[day.businessDateKey ?? '']?.loginAt ?? ''}
                                  onChange={(event) =>
                                    setCreateEdits((current) => ({
                                      ...current,
                                      [day.businessDateKey ?? '']: {
                                        loginAt: event.target.value,
                                        logoutAt: current[day.businessDateKey ?? '']?.logoutAt ?? ''
                                      }
                                    }))
                                  }
                                  className="control-input"
                                />
                              </label>
                              <label className="space-y-2 text-sm">
                                <span className="font-medium text-slate-700">Logout time (optional)</span>
                                <input
                                  type="datetime-local"
                                  value={createEdits[day.businessDateKey ?? '']?.logoutAt ?? ''}
                                  onChange={(event) =>
                                    setCreateEdits((current) => ({
                                      ...current,
                                      [day.businessDateKey ?? '']: {
                                        loginAt: current[day.businessDateKey ?? '']?.loginAt ?? '',
                                        logoutAt: event.target.value
                                      }
                                    }))
                                  }
                                  className="control-input"
                                />
                              </label>
                            </div>
                            <div className="mt-4">
                              <button
                                type="button"
                                onClick={() => createSession(day)}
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
                                  <p className="text-xs text-[color:var(--text-muted)]">
                                    Displayed in {day.timezone}
                                  </p>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdits[session.id]?.loginAt ?? ''}
                                    onChange={(event) =>
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: event.target.value,
                                          logoutAt: current[session.id]?.logoutAt ?? ''
                                        }
                                      }))
                                    }
                                    className="control-input"
                                  />
                                </label>
                                <label className="space-y-2 text-sm">
                                  <span className="font-medium text-slate-700">Logout time</span>
                                  <p className="text-xs text-[color:var(--text-muted)]">
                                    Displayed in {day.timezone}
                                  </p>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdits[session.id]?.logoutAt ?? ''}
                                    onChange={(event) =>
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: current[session.id]?.loginAt ?? '',
                                          logoutAt: event.target.value
                                        }
                                      }))
                                    }
                                    className="control-input"
                                  />
                                </label>
                              </div>

                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-sm text-[color:var(--text-muted)]">
                                  {session.breaks.length > 0
                                    ? `${session.breaks.length} break ${session.breaks.length === 1 ? 'entry' : 'entries'} recorded for this session.`
                                    : 'No breaks recorded for this session.'}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => saveSession(session.id, day.timezone)}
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
                                            value={breakEdits[attendanceBreak.id]?.breakStartAt ?? ''}
                                            onChange={(event) =>
                                              {
                                                setBreakEdits((current) => ({
                                                  ...current,
                                                  [attendanceBreak.id]: {
                                                    breakStartAt: event.target.value,
                                                    breakEndAt:
                                                      current[attendanceBreak.id]?.breakEndAt ?? ''
                                                  }
                                                }));
                                                setBreakEditErrors((current) => {
                                                  const next = { ...current };
                                                  delete next[attendanceBreak.id];
                                                  return next;
                                                });
                                              }
                                            }
                                            className="control-input"
                                          />
                                        </label>
                                        <label className="space-y-2 text-sm">
                                          <span className="font-medium text-slate-700">End</span>
                                          <input
                                            type="datetime-local"
                                            value={breakEdits[attendanceBreak.id]?.breakEndAt ?? ''}
                                            onChange={(event) =>
                                              {
                                                setBreakEdits((current) => ({
                                                  ...current,
                                                  [attendanceBreak.id]: {
                                                    breakStartAt:
                                                      current[attendanceBreak.id]?.breakStartAt ?? '',
                                                    breakEndAt: event.target.value
                                                  }
                                                }));
                                                setBreakEditErrors((current) => {
                                                  const next = { ...current };
                                                  delete next[attendanceBreak.id];
                                                  return next;
                                                });
                                              }
                                            }
                                            className="control-input"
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
                                            if (!detailData) {
                                              return;
                                            }

                                            saveBreak(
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

                              <div className="mt-4 rounded-[1rem] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                  Add break record
                                </p>
                                <div className="mt-3 grid gap-3 md:grid-cols-2">
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">Start</span>
                                    <input
                                      type="datetime-local"
                                      value={createBreakEdits[session.id]?.breakStartAt ?? ''}
                                      onChange={(event) =>
                                        {
                                          setCreateBreakEdits((current) => ({
                                            ...current,
                                            [session.id]: {
                                              breakStartAt: event.target.value,
                                              breakEndAt: current[session.id]?.breakEndAt ?? ''
                                            }
                                          }));
                                          setBreakCreateErrors((current) => {
                                            const next = { ...current };
                                            delete next[session.id];
                                            return next;
                                          });
                                        }
                                      }
                                      className="control-input"
                                    />
                                  </label>
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">End</span>
                                    <input
                                      type="datetime-local"
                                      value={createBreakEdits[session.id]?.breakEndAt ?? ''}
                                      onChange={(event) =>
                                        {
                                          setCreateBreakEdits((current) => ({
                                            ...current,
                                            [session.id]: {
                                              breakStartAt: current[session.id]?.breakStartAt ?? '',
                                              breakEndAt: event.target.value
                                            }
                                          }));
                                          setBreakCreateErrors((current) => {
                                            const next = { ...current };
                                            delete next[session.id];
                                            return next;
                                          });
                                        }
                                      }
                                      className="control-input"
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
                                      if (!detailData) {
                                        return;
                                      }

                                      createBreak(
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
    </>
  );
}
