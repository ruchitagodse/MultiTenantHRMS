'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import type { getManagerTeamAttendanceSummary } from '@/modules/attendance';
import {
  parseTimeZoneDateTimeLocalValue,
  toTimeZoneDateTimeLocalValue
} from '@/shared/config/timezone-date-time';
import {
  formatDisplayDate,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type TeamAttendanceBoardProps = {
  data: NonNullable<Awaited<ReturnType<typeof getManagerTeamAttendanceSummary>>>;
};

type TeamAttendanceData = TeamAttendanceBoardProps['data'];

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

type TeamAttendanceExportRecord = {
  employeeId: string;
  displayName: string;
  designation: string | null;
  office: string | null;
  businessDateKey: string;
  scheduleName: string;
  timezone: string;
  totalWorkedLabel: string;
  attendanceState: string;
  attendanceLabel: string;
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
  const parseJson = (text: string): unknown => {
    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };

  const data = parseJson(await response.text());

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

const formatDurationLabel = (totalMinutes: number) => {
  const safeMinutes = Math.max(0, totalMinutes);
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return String(hours) + 'h ' + minutes.toString().padStart(2, '0') + 'm';
};

const getBreakDurationBadge = (edit: BreakEditState | undefined) => {
  const breakStartAt = edit?.breakStartAt;
  const breakEndAt = edit?.breakEndAt;

  if (!breakStartAt) {
    return {
      label: 'Duration --',
      className: 'status-pill-neutral'
    };
  }

  if (!breakEndAt) {
    return {
      label: 'Active',
      className: 'status-pill-brand'
    };
  }

  const startAt = new Date(breakStartAt);
  const endAt = new Date(breakEndAt);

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

const formatAttendanceStateLabel = (state: string) => {
  if (state === 'not_marked') {
    return 'Attendance not marked';
  }

  if (state === 'active_session') {
    return 'Loggedin';
  }

  if (state === 'on_break') {
    return 'On break';
  }

  if (state === 'completed') {
    return 'Present';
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

export function TeamAttendanceBoard({ data }: TeamAttendanceBoardProps) {
  const router = useRouter();
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const dateTimeHint = getDisplayDateTimeFormatLabel(dateDisplaySettings);
  const todayDateKey = formatDateKeyInTimeZone(
    new Date(),
    data.reports[0]?.timezone ?? 'Asia/Kolkata'
  );
  const todayMonthKey = todayDateKey.slice(0, 7);
  const [pending, startTransition] = useTransition();
  const [boardData, setBoardData] = useState<TeamAttendanceData>(data);
  const [dataPending, setDataPending] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>('month');
  const [exportMonth, setExportMonth] = useState((data.reports[0]?.businessDateKey ?? todayDateKey).slice(0, 7));
  const [exportFromDate, setExportFromDate] = useState(data.reports[0]?.businessDateKey ?? todayDateKey);
  const [exportToDate, setExportToDate] = useState(data.reports[0]?.businessDateKey ?? todayDateKey);
  const [exportPending, setExportPending] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    search: '',
    attendanceState: '',
    fromDate: data.filters.fromDateKey,
    toDate: data.filters.toDateKey
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    attendanceState: '',
    fromDate: data.filters.fromDateKey,
    toDate: data.filters.toDateKey
  });
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPending, setDetailPending] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AttendanceDetailResponse | null>(null);
  const [sessionEdits, setSessionEdits] = useState<Record<string, SessionEditState>>({});
  const [createEdits, setCreateEdits] = useState<Record<string, SessionCreateState>>({});
  const [breakEdits, setBreakEdits] = useState<Record<string, BreakEditState>>({});
  const [createBreakEdits, setCreateBreakEdits] = useState<Record<string, BreakCreateState>>({});
  const [savePendingId, setSavePendingId] = useState<string | null>(null);
  const [breakSavePendingId, setBreakSavePendingId] = useState<string | null>(null);
  const [breakCreatePendingSessionId, setBreakCreatePendingSessionId] = useState<string | null>(null);
  const [createPendingDateKey, setCreatePendingDateKey] = useState<string | null>(null);
  const [breakEditErrors, setBreakEditErrors] = useState<Record<string, string>>({});
  const [breakCreateErrors, setBreakCreateErrors] = useState<Record<string, string>>({});
  const [viewPendingKey, setViewPendingKey] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, AttendanceDetailResponse>>({});

  const loadBoardData = async (
    nextFilters: typeof appliedFilters,
    page: number
  ) => {
    setDataPending(true);
    setDataError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', nextFilters.fromDate);
      params.set('toDate', nextFilters.toDate);
      params.set('page', String(page));
      params.set('pageSize', String(boardData.pagination.pageSize));

      if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
      if (nextFilters.attendanceState) params.set('attendanceState', nextFilters.attendanceState);

      const response = await requestJson<TeamAttendanceData>(
        `/api/ess/team-attendance?${params.toString()}`
      );
      setBoardData(response);
      setAppliedFilters(nextFilters);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Unable to load team attendance');
    } finally {
      setDataPending(false);
    }
  };

  const getStatusPillClass = (
    state: TeamAttendanceBoardProps['data']['reports'][number]['attendanceState']
  ) => {
    if (state === 'present' || state === 'full_day') {
      return 'status-pill-success';
    }

    if (
      state === 'short_day' ||
      state === 'missed' ||
      state === 'attendance_not_marked'
    ) {
      return 'status-pill-warning';
    }

    if (state === 'holiday' || state === 'off_day') {
      return 'status-pill-neutral';
    }

    return 'status-pill-brand';
  };

  const attendanceStates = useMemo(
    () => Array.from(new Set(boardData.reports.map((report) => report.attendanceState))),
    [boardData.reports]
  );

  const visibleReports = boardData.reports;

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

  const applyFilters = () => {
    const nextFilters = {
      search: filters.search,
      attendanceState: filters.attendanceState,
      fromDate: filters.fromDate,
      toDate: filters.toDate
    };
    void loadBoardData(nextFilters, 1);
  };

  const resetFilters = () => {
    const nextFilters = {
      search: '',
      attendanceState: '',
      fromDate: todayDateKey,
      toDate: todayDateKey
    };
    setFilters({
      ...nextFilters
    });
    void loadBoardData(nextFilters, 1);
  };

  const downloadCsv = (reports: TeamAttendanceExportRecord[], fileName: string) => {
    const header = [
      'Employee',
      'Designation',
      'Office',
      'Business date',
      'Schedule',
      'Timezone',
      'Worked',
      'Attendance'
    ];

    const rows = reports.map((report) =>
      [
        report.displayName,
        report.designation,
        report.office,
        formatDisplayDate(report.businessDateKey, '--', dateDisplaySettings),
        report.scheduleName,
        report.timezone,
        report.totalWorkedLabel,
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

      if (appliedFilters.attendanceState) {
        params.set('attendanceState', appliedFilters.attendanceState);
      }

      const response = await requestJson<{
        reports: TeamAttendanceExportRecord[];
      }>(`/api/ess/team-attendance/export?${params.toString()}`);

      const fileName =
        exportRangeState.fromDateKey === exportRangeState.toDateKey
          ? `team-attendance-${exportRangeState.fromDateKey}.csv`
          : `team-attendance-${exportRangeState.fromDateKey}-to-${exportRangeState.toDateKey}.csv`;

      downloadCsv(response.reports, fileName);
      setExportModalOpen(false);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export attendance data');
    } finally {
      setExportPending(false);
    }
  };

  const refreshData = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const hydrateDetailEditorState = (detail: AttendanceDetailResponse) => {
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

  const openDetail = async (
    report: TeamAttendanceBoardProps['data']['reports'][number]
  ) => {
    const cacheKey = getDetailCacheKey(report.employeeId, report.businessDateKey, report.businessDateKey);
    const hasCachedDetail = Object.hasOwn(detailCache, cacheKey);

    setViewPendingKey(cacheKey);
    setDetailOpen(true);
    setDetailError(null);

    if (hasCachedDetail) {
      hydrateDetailEditorState(detailCache[cacheKey]);
      setDetailPending(false);
      setViewPendingKey(null);
      return;
    }

    setDetailData(null);
    await loadDetail(report.employeeId, report.businessDateKey, report.businessDateKey, {
      cacheKey
    });
    setViewPendingKey(null);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setDetailPending(false);
    setDetailError(null);
    setDetailData(null);
    setSessionEdits({});
    setCreateEdits({});
    setBreakEdits({});
    setCreateBreakEdits({});
    setSavePendingId(null);
    setBreakSavePendingId(null);
    setBreakCreatePendingSessionId(null);
    setCreatePendingDateKey(null);
    setViewPendingKey(null);
    setBreakEditErrors({});
    setBreakCreateErrors({});
  };

  const saveSession = async (sessionId: string, timeZone: string) => {
    const edit = sessionEdits[sessionId];

    if (!edit.loginAt) {
      setDetailError('Login time is required before saving session changes.');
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
      setDetailError(error instanceof Error ? error.message : 'Unable to save session changes');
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

    if (!edit.breakStartAt) {
      setBreakEditErrors((current) => ({
        ...current,
        [breakId]: 'Break start time is required before saving break changes.'
      }));
      return;
    }

    setBreakSavePendingId(breakId);
    setBreakEditErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== breakId))
    );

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
    setBreakCreateErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== sessionId))
    );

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
      setDetailError('Login time is required before creating a session record.');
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
      setDetailError(error instanceof Error ? error.message : 'Unable to create session record');
    } finally {
      setCreatePendingDateKey(null);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="Attendance records"
            value={boardData.summary.attendanceRecords}
            hint="Employee-date records matching the applied filters."
            tone="brand"
          />
          <StatCard
            label="Present"
            value={boardData.summary.presentCount}
            hint="Full-day, half-day, and short-day attendance records."
            tone="success"
          />
          <StatCard
            label="Not marked"
            value={boardData.summary.notMarkedCount}
            hint="Attendance records that are missed or not marked."
            tone="warning"
          />
          <StatCard
            label="Active sessions"
            value={boardData.summary.activeSessionCount}
            hint="Records for employees currently logged in or on break."
            tone="brand"
          />
          <StatCard
            label="Non-working"
            value={boardData.summary.nonWorkingCount}
            hint="Leave, holiday, or off-day records."
            tone="warning"
          />
        </div>

        <SectionCard
          title="Team attendance"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-secondary" onClick={refreshData} disabled={pending || dataPending}>
                {pending ? 'Refreshing...' : 'Refresh'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={openExportModal}
              >
                Export
              </button>
            </div>
          }
        >
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(13rem,0.8fr)_minmax(13rem,0.8fr)_minmax(13rem,0.8fr)]">
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  search: event.target.value
                }));
              }}
              placeholder="Search employee"
              className="control-input"
            />
            <select
              value={filters.attendanceState}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  attendanceState: event.target.value
                }));
              }}
              className="control-input"
            >
              <option value="">All States</option>
              {attendanceStates.map((state) => (
                <option key={state} value={state}>
                  {formatAttendanceStateLabel(state)}
                </option>
              ))}
            </select>
            <FormattedDateInput
                            value={filters.fromDate}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  fromDate: event.target.value
                }));
              }}
              className="control-input"
              aria-label="From date"
            />
            <DateInputAssist mode="date" value={filters.fromDate} settings={dateDisplaySettings} />
            <FormattedDateInput
                            value={filters.toDate}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  toDate: event.target.value
                }));
              }}
              className="control-input"
              aria-label="To date"
            />
            <DateInputAssist mode="date" value={filters.toDate} settings={dateDisplaySettings} />
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={applyFilters} className="btn-primary" disabled={dataPending}>
              {dataPending ? 'Loading...' : 'Apply filters'}
            </button>
            <button type="button" onClick={resetFilters} className="btn-secondary" disabled={dataPending}>
              Reset
            </button>
          </div>

          {dataError ? <div className="feedback-error mt-4">{dataError}</div> : null}

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.4fr_1fr_0.95fr_1.1fr_0.9fr_0.85fr_0.55fr]">
              <span>Employee Name</span>
              <span>Office</span>
              <span>Business Date</span>
              <span>Schedule</span>
              <span>Worked</span>
              <span>Attendance</span>
              <span>View</span>
            </div>

            {visibleReports.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No direct-report attendance records match the current filters.
              </div>
            ) : (
              visibleReports.map((report) => (
                <div
                  key={`${report.employeeId}:${report.businessDateKey}`}
                  className="table-grid-row lg:grid-cols-[1.4fr_1fr_0.95fr_1.1fr_0.9fr_0.85fr_0.55fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{report.displayName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {report.designation ?? 'Designation not set'}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">{report.office ?? 'Not linked'}</p>
                  <p className="text-sm text-slate-700">
                    {formatDisplayDate(report.businessDateKey, '--', dateDisplaySettings)}
                  </p>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">{report.scheduleName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">{report.timezone}</p>
                  </div>
                  <p className="text-sm text-slate-700">{report.totalWorkedLabel}</p>
                  <div>
                    <span className={getStatusPillClass(report.attendanceState)}>
                      {formatAttendanceStateLabel(report.attendanceState)}
                    </span>
                  </div>
                  <div className="flex justify-start lg:justify-center">
                    <button
                      type="button"
                      className="btn-icon-subtle"
                      onClick={() => void openDetail(report)}
                      disabled={
                        viewPendingKey ===
                        getDetailCacheKey(
                          report.employeeId,
                          report.businessDateKey,
                          report.businessDateKey
                        )
                      }
                      aria-label={`Open attendance detail for ${report.displayName}`}
                    >
                      {viewPendingKey ===
                      getDetailCacheKey(
                        report.employeeId,
                        report.businessDateKey,
                        report.businessDateKey
                      )
                        ? spinnerIcon
                        : eyeIcon}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border)] pt-4">
            <p className="text-sm text-[color:var(--text-muted)]">
              Page {boardData.pagination.page} of {boardData.pagination.totalPages} | {boardData.pagination.total} records
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={dataPending || boardData.pagination.page <= 1}
                onClick={() => void loadBoardData(appliedFilters, boardData.pagination.page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={dataPending || boardData.pagination.page >= boardData.pagination.totalPages}
                onClick={() => void loadBoardData(appliedFilters, boardData.pagination.page + 1)}
              >
                Next
              </button>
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-xl rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-[0_24px_56px_rgba(15,23,42,0.16)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Export team attendance</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Choose export range
                  </h3>
                  <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                    Export keeps the same flat table format shown in team attendance.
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
                  detailData.days.map((day) => {
                    const dayKey = day.businessDateKey ?? '';
                    const createEdit = createEdits[dayKey] ?? { loginAt: '', logoutAt: '' };

                    return (
                    <section key={day.businessDateKey ?? 'empty'} className="surface-card p-5">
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
                                    value={createEdit.loginAt}
                                    onChange={(event) => {
                                      setCreateEdits((current) => ({
                                        ...current,
                                        [dayKey]: {
                                          loginAt: event.target.value,
                                          logoutAt: createEdit.logoutAt
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={createEdit.loginAt}
                                    settings={dateDisplaySettings}
                                    timezone={day.timezone}
                                  />
                              </label>
                              <label className="space-y-2 text-sm">
                                <span className="font-medium text-slate-700">Logout time (optional)</span>
                                  <input
                                    type="datetime-local"
                                    value={createEdit.logoutAt}
                                    onChange={(event) => {
                                      setCreateEdits((current) => ({
                                        ...current,
                                        [dayKey]: {
                                          loginAt: createEdit.loginAt,
                                          logoutAt: event.target.value
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={createEdit.logoutAt}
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
                                  disabled={day.businessDateKey === null || createPendingDateKey === day.businessDateKey}
                                  className="btn-primary"
                                >
                                {createPendingDateKey === day.businessDateKey
                                  ? 'Creating session record...'
                                  : 'Create session record'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          day.sessions.map((session) => {
                            const sessionEdit = sessionEdits[session.id] ?? { loginAt: '', logoutAt: '' };
                            const createBreakEdit =
                              createBreakEdits[session.id] ?? { breakStartAt: '', breakEndAt: '' };

                            return (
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

                              {session.lateLoginReason ? (
                                <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-amber-50 p-3 text-sm text-slate-700">
                                  <span className="font-semibold">Late-login reason: </span>{session.lateLoginReason}
                                </p>
                              ) : null}
                              <div className="mt-4 grid gap-4 md:grid-cols-2">
                                <label className="space-y-2 text-sm">
                                  <span className="font-medium text-slate-700">Login time</span>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdit.loginAt}
                                    onChange={(event) => {
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: event.target.value,
                                          logoutAt: sessionEdit.logoutAt
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={sessionEdit.loginAt}
                                    settings={dateDisplaySettings}
                                    timezone={day.timezone}
                                  />
                                </label>
                                <label className="space-y-2 text-sm">
                                  <span className="font-medium text-slate-700">Logout time</span>
                                  <input
                                    type="datetime-local"
                                    value={sessionEdit.logoutAt}
                                    onChange={(event) => {
                                      setSessionEdits((current) => ({
                                        ...current,
                                        [session.id]: {
                                          loginAt: sessionEdit.loginAt,
                                          logoutAt: event.target.value
                                        }
                                      }));
                                    }}
                                    className="control-input"
                                    placeholder={dateTimeHint}
                                  />
                                  <DateInputAssist
                                    mode="datetime"
                                    value={sessionEdit.logoutAt}
                                    settings={dateDisplaySettings}
                                    timezone={day.timezone}
                                  />
                                </label>
                              </div>

                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-sm text-[color:var(--text-muted)]">
                                  {session.breaks.length > 0
                                    ? String(session.breaks.length) +
                                      ' break ' +
                                      (session.breaks.length === 1 ? 'entry' : 'entries') +
                                      ' recorded for this session.'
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
                                    const durationBadge = getBreakDurationBadge(breakEdits[attendanceBreak.id]);
                                    const breakEdit =
                                      breakEdits[attendanceBreak.id] ?? { breakStartAt: '', breakEndAt: '' };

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
                                              value={breakEdit.breakStartAt}
                                              onChange={(event) => {
                                                setBreakEdits((current) => ({
                                                  ...current,
                                                  [attendanceBreak.id]: {
                                                    breakStartAt: event.target.value,
                                                    breakEndAt: breakEdit.breakEndAt
                                                  }
                                                }));
                                                setBreakEditErrors((current) =>
                                                  Object.fromEntries(
                                                    Object.entries(current).filter(([key]) => key !== attendanceBreak.id)
                                                  )
                                                );
                                              }}
                                              className="control-input"
                                              placeholder={dateTimeHint}
                                            />
                                            <DateInputAssist
                                              mode="datetime"
                                              value={breakEdit.breakStartAt}
                                              settings={dateDisplaySettings}
                                              timezone={day.timezone}
                                            />
                                          </label>
                                          <label className="space-y-2 text-sm">
                                            <span className="font-medium text-slate-700">End</span>
                                            <input
                                              type="datetime-local"
                                              value={breakEdit.breakEndAt}
                                              onChange={(event) => {
                                                setBreakEdits((current) => ({
                                                  ...current,
                                                  [attendanceBreak.id]: {
                                                    breakStartAt: breakEdit.breakStartAt,
                                                    breakEndAt: event.target.value
                                                  }
                                                }));
                                                setBreakEditErrors((current) =>
                                                  Object.fromEntries(
                                                    Object.entries(current).filter(([key]) => key !== attendanceBreak.id)
                                                  )
                                                );
                                              }}
                                              className="control-input"
                                              placeholder={dateTimeHint}
                                            />
                                            <DateInputAssist
                                              mode="datetime"
                                              value={breakEdit.breakEndAt}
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

                              <div className="mt-4 rounded-[1rem] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                                  Add break record
                                </p>
                                <div className="mt-3 grid gap-3 md:grid-cols-2">
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">Start</span>
                                    <input
                                      type="datetime-local"
                                      value={createBreakEdit.breakStartAt}
                                      onChange={(event) => {
                                        setCreateBreakEdits((current) => ({
                                          ...current,
                                          [session.id]: {
                                            breakStartAt: event.target.value,
                                            breakEndAt: createBreakEdit.breakEndAt
                                          }
                                        }));
                                        setBreakCreateErrors((current) =>
                                          Object.fromEntries(
                                            Object.entries(current).filter(([key]) => key !== session.id)
                                          )
                                        );
                                      }}
                                      className="control-input"
                                      placeholder={dateTimeHint}
                                    />
                                    <DateInputAssist
                                      mode="datetime"
                                      value={createBreakEdit.breakStartAt}
                                      settings={dateDisplaySettings}
                                      timezone={day.timezone}
                                    />
                                  </label>
                                  <label className="space-y-2 text-sm">
                                    <span className="font-medium text-slate-700">End</span>
                                    <input
                                      type="datetime-local"
                                      value={createBreakEdit.breakEndAt}
                                      onChange={(event) => {
                                        setCreateBreakEdits((current) => ({
                                          ...current,
                                          [session.id]: {
                                            breakStartAt: createBreakEdit.breakStartAt,
                                            breakEndAt: event.target.value
                                          }
                                        }));
                                        setBreakCreateErrors((current) =>
                                          Object.fromEntries(
                                            Object.entries(current).filter(([key]) => key !== session.id)
                                          )
                                        );
                                      }}
                                      className="control-input"
                                      placeholder={dateTimeHint}
                                    />
                                    <DateInputAssist
                                      mode="datetime"
                                      value={createBreakEdit.breakEndAt}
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
                          );
                        })
                      )}
                      </div>
                    </section>
                  );
                  })
                )}
              </div>
            ) : null}
          </aside>
        </>
      ) : null}
    </>
  );
}
