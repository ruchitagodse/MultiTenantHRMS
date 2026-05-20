'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/workspace-primitives';
import type { getEssAttendanceWorkspaceData } from '@/modules/attendance';

type EssAttendanceWorkspaceProps = {
  data: Awaited<ReturnType<typeof getEssAttendanceWorkspaceData>>;
  initialNowIso: string;
};

type AttendanceEntry = EssAttendanceWorkspaceProps['data']['today'];
type CalendarMonthData = EssAttendanceWorkspaceProps['data']['calendarMonth'];
type CalendarDayEntry = CalendarMonthData['calendarDays'][number];

type OverviewStatus =
  | 'present'
  | 'missed'
  | 'today'
  | 'future'
  | 'on_leave'
  | 'holiday'
  | 'holiday_present'
  | 'off_day'
  | 'empty';

type OverviewDay = {
  key: string;
  label: string;
  status: OverviewStatus;
  entry: AttendanceEntry | null;
  calendarDay: CalendarDayEntry | null;
};

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.error?.message ?? 'Request failed');
  }

  return payload as T;
};

const parseBusinessDate = (value: string) => new Date(`${value}T12:00:00.000Z`);

const formatBusinessDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(parseBusinessDate(value))
    : '--';

const formatMonthLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);

const formatClock = (value: string | null, timeZone: string) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone
      }).format(new Date(value))
    : '--';

const formatDateTime = (value: string | null, timeZone: string) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone
      }).format(new Date(value))
    : 'Active';

const formatCurrentDate = (value: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone
  }).format(value);

const formatCurrentTime = (value: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone
  }).format(value);

const formatDuration = (totalSeconds: number) => {
  const safeSeconds = Math.max(0, totalSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
};

const startOfMonth = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12));

const toMonthKey = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const getDayKey = (date: Date) =>
  [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0')
  ].join('-');

const getStatusLabel = (status: OverviewStatus) => {
  switch (status) {
    case 'present':
      return 'Present';
    case 'missed':
      return 'Missed';
    case 'today':
      return 'Today';
    case 'future':
      return 'Upcoming';
    case 'on_leave':
      return 'On leave';
    case 'holiday':
      return 'Holiday';
    case 'holiday_present':
      return 'Holiday attendance';
    case 'off_day':
      return 'Off day';
    default:
      return '--';
  }
};

const calculateSessionBreakSeconds = (
  session: AttendanceEntry['sessions'][number],
  now: Date
) =>
  session.breaks.reduce((sum, currentBreak) => {
    const breakStart = currentBreak.breakStartAt ? new Date(currentBreak.breakStartAt) : null;
    const breakEnd = currentBreak.breakEndAt ? new Date(currentBreak.breakEndAt) : now;

    if (!breakStart) {
      return sum;
    }

    return sum + Math.max(0, Math.floor((breakEnd.getTime() - breakStart.getTime()) / 1000));
  }, 0);

const calculateSessionWorkedSeconds = (
  session: AttendanceEntry['sessions'][number],
  now: Date
) => {
  if (!session.loginAt) {
    return 0;
  }

  const loginAt = new Date(session.loginAt);
  const sessionEnd = session.logoutAt ? new Date(session.logoutAt) : now;
  const durationSeconds = Math.max(0, Math.floor((sessionEnd.getTime() - loginAt.getTime()) / 1000));
  return Math.max(0, durationSeconds - calculateSessionBreakSeconds(session, now));
};

export function EssAttendanceWorkspace({ data, initialNowIso }: EssAttendanceWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedSessionBreaks, setExpandedSessionBreaks] = useState<Record<string, boolean>>({});
  const [selectedBreakHistoryOpen, setSelectedBreakHistoryOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<CalendarMonthData>(data.calendarMonth);
  const [currentTime, setCurrentTime] = useState(() => new Date(initialNowIso));
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(parseBusinessDate(data.calendarMonth.monthKey + '-01'))
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(
    data.calendarMonth.defaultSelectedDateKey
  );
  const { employee, today } = data;

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const runAction = (path: string, successMessage: string) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson(path, {
          method: 'POST'
        });
        setStatusMessage(successMessage);
        router.refresh();
      } catch (actionError) {
        setError(
          actionError instanceof Error ? actionError.message : 'Attendance action failed'
        );
      }
    });
  };

  useEffect(() => {
    let cancelled = false;

    const loadCalendarMonth = async () => {
      const month = toMonthKey(selectedMonth);

      if (month === calendarMonth.monthKey) {
        return;
      }

      try {
        const payload = await requestJson<{ calendarMonth: CalendarMonthData }>(
          `/api/tenant/attendance/calendar?month=${month}`
        );

        if (!cancelled) {
          setCalendarMonth(payload.calendarMonth);
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load calendar month.');
        }
      }
    };

    void loadCalendarMonth();

    return () => {
      cancelled = true;
    };
  }, [calendarMonth.monthKey, selectedMonth]);

  const todayLive = useMemo(() => {
    const breakSeconds = today.sessions.reduce(
      (sum, session) => sum + calculateSessionBreakSeconds(session, currentTime),
      0
    );
    const workedSeconds = today.sessions.reduce(
      (sum, session) => sum + calculateSessionWorkedSeconds(session, currentTime),
      0
    );
    const activeSession = today.sessions.find((session) => session.active) ?? null;
    const activeBreak = activeSession?.breaks.find((currentBreak) => currentBreak.active) ?? null;

    return {
      workedLabel: formatDuration(workedSeconds),
      breakLabel: formatDuration(breakSeconds),
      activeSession,
      activeBreak
    };
  }, [currentTime, today.sessions]);

  const attendanceMap = useMemo(() => {
    const entries = new Map<string, AttendanceEntry>();

    for (const entry of calendarMonth.entries) {
      if (entry.businessDateKey) {
        entries.set(entry.businessDateKey, entry);
      }
    }

    if (today.businessDateKey) {
      entries.set(today.businessDateKey, today);
    }

    return entries;
  }, [calendarMonth.entries, today]);

  const calendarDayMap = useMemo(() => {
    return new Map(calendarMonth.calendarDays.map((day) => [day.businessDateKey, day]));
  }, [calendarMonth.calendarDays]);

  const currentMonthCap = useMemo(
    () =>
      startOfMonth(
        parseBusinessDate(today.businessDateKey ?? initialNowIso.slice(0, 10))
      ),
    [initialNowIso, today.businessDateKey]
  );
  const earliestCalendarMonth = useMemo(
    () =>
      startOfMonth(
        parseBusinessDate(`${calendarMonth.earliestMonthKey}-01`)
      ),
    [calendarMonth.earliestMonthKey]
  );

  const attendanceOverview = useMemo(() => {
    const monthStart = startOfMonth(selectedMonth);
    const monthEnd = new Date(
      Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0, 12)
    );
    const gridStart = new Date(monthStart);
    gridStart.setUTCDate(monthStart.getUTCDate() - monthStart.getUTCDay());
    const todayKey = today.businessDateKey ?? getDayKey(currentMonthCap);

    const days: OverviewDay[] = [];
    let presentCount = 0;
    let missedCount = 0;
    let offDayCount = 0;
    let trackedWorkdays = 0;

    for (let index = 0; index < 42; index += 1) {
      const day = new Date(gridStart);
      day.setUTCDate(gridStart.getUTCDate() + index);
      const inMonth = day >= monthStart && day <= monthEnd;

      if (!inMonth) {
        days.push({
          key: `empty-${index}`,
          label: '',
          status: 'empty',
          entry: null,
          calendarDay: null
        });
        continue;
      }

      const key = getDayKey(day);
      const entry = attendanceMap.get(key) ?? null;
      const calendarDay = calendarDayMap.get(key) ?? null;
      const hasSessions = Boolean(entry?.sessions.length);
      const status: OverviewStatus =
        calendarDay?.hasApprovedLeave && !hasSessions
          ? 'on_leave'
          : key > todayKey
            ? 'future'
            : calendarDay?.isHoliday
            ? hasSessions
              ? 'holiday_present'
              : 'holiday'
            : hasSessions
              ? key === todayKey
                ? 'today'
                : 'present'
              : calendarDay && !calendarDay.isWorkingDay
                ? 'off_day'
                : 'missed';

      if (status === 'present' || status === 'today') {
        presentCount += 1;
        trackedWorkdays += 1;
      }

      if (status === 'missed') {
        missedCount += 1;
        trackedWorkdays += 1;
      }

      if (status === 'off_day' || status === 'holiday') {
        offDayCount += 1;
      }

      days.push({
        key,
        label: String(day.getUTCDate()),
        status,
        entry,
        calendarDay
      });
    }

    const attendanceRate =
      trackedWorkdays > 0 ? Math.round((presentCount / trackedWorkdays) * 100) : 0;

    return {
      monthLabel: formatMonthLabel(monthStart),
      days,
      presentCount,
      missedCount,
      offDayCount,
      trackedWorkdays,
      attendanceRate
    };
  }, [attendanceMap, calendarDayMap, currentMonthCap, selectedMonth, today.businessDateKey]);

  useEffect(() => {
    const selectedExists =
      selectedDateKey &&
      attendanceOverview.days.some((day) => day.key === selectedDateKey && day.status !== 'empty');

    if (selectedExists) {
      return;
    }

    const preferred =
      attendanceOverview.days.find((day) => day.status === 'today') ??
      attendanceOverview.days.find((day) => day.status === 'present') ??
      attendanceOverview.days.find((day) => day.status === 'missed') ??
      null;

    setSelectedDateKey(preferred?.key ?? null);
  }, [attendanceOverview.days, calendarMonth.monthKey, selectedDateKey]);

  useEffect(() => {
    setSelectedBreakHistoryOpen(false);
  }, [selectedDateKey]);

  const selectedDay =
    attendanceOverview.days.find((day) => day.key === selectedDateKey) ?? null;
  const selectedEntry = selectedDay?.entry ?? null;
  const selectedSession = selectedEntry?.sessions[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        label=""
        title={`Ready for the day, ${employee.displayName.split(' ')[0]}?`}
        subtitle={
          [employee.designation, employee.departmentName, employee.office]
            .filter(Boolean)
            .join(' · ') || 'Employee workspace'
        }
        actions={
          <div className="text-right">
            <p className="text-[3rem] font-semibold leading-none tracking-tight text-slate-900">
              {formatCurrentTime(currentTime, today.timezone)}
            </p>
            <p className="mt-3 text-base text-[color:var(--text-muted)]">
              {formatCurrentDate(currentTime, today.timezone)} · {today.timezone}
            </p>
          </div>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <section className="surface-card overflow-hidden p-0">
        <div className="bg-[linear-gradient(135deg,#123c36_0%,#10362f_52%,#0c2925_100%)] p-6 text-white md:p-8">
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
            <div className="grid gap-5 md:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/45">
                  Status
                </p>
                <div className="mt-3 space-y-2">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-white/14 bg-white/8 px-3 py-2 text-base font-semibold text-white">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        today.state === 'not_marked'
                          ? 'bg-white/45'
                          : today.state === 'completed'
                            ? 'bg-sky-300'
                            : 'bg-emerald-400'
                      }`}
                    />
                    {today.state === 'not_marked'
                      ? 'Not checked in'
                      : today.state === 'completed'
                        ? 'Checked out'
                        : 'Checked in'}
                  </div>
                  <p className="text-xl font-semibold leading-tight text-white">
                    {today.state === 'not_marked'
                      ? '--'
                      : formatDateTime(
                          todayLive.activeSession?.loginAt ?? today.sessions[0]?.loginAt ?? null,
                          today.timezone
                        )}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/45">
                  Work today
                </p>
                <p className="mt-3 text-[1.9rem] font-semibold leading-tight text-white">
                  {todayLive.workedLabel}
                </p>
                <p className="mt-2 text-base text-white/72">
                  {today.scheduleDay.enabled
                    ? `of ${today.scheduleDay.dailyHoursLabel} scheduled`
                    : 'Off day'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/45">
                  Break total
                </p>
                <p className="mt-3 text-[1.9rem] font-semibold leading-tight text-white">
                  {todayLive.breakLabel}
                </p>
                <p className="mt-2 text-base text-white/72">Across all breaks</p>
              </div>
            </div>

            <div className="flex flex-col gap-3 xl:self-center">
              <button
                type="button"
                onClick={() => runAction('/api/tenant/attendance/login', 'Checked in successfully.')}
                disabled={pending || today.state !== 'not_marked'}
                className="min-w-[15rem] rounded-2xl border border-white/14 bg-white/8 px-5 py-3 text-lg font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:border-white/8 disabled:bg-white/25 disabled:text-white/55"
              >
                {pending ? 'Updating...' : 'Check In'}
                {today.state !== 'not_marked' ? (
                  <span className="ml-3 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-rose-300">
                    done
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() =>
                  today.state === 'on_break'
                    ? runAction('/api/tenant/attendance/breaks/end', 'Break ended successfully.')
                    : runAction('/api/tenant/attendance/breaks/start', 'Break started successfully.')
                }
                disabled={
                  pending ||
                  today.state === 'not_marked' ||
                  today.state === 'completed'
                }
                className="rounded-2xl border border-white/10 bg-white px-5 py-3 text-lg font-semibold text-slate-900 transition hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/25 disabled:text-white/55"
              >
                {today.state === 'on_break' ? 'End Break' : 'Start Break'}
              </button>
              <button
                type="button"
                onClick={() => runAction('/api/tenant/attendance/logout', 'Checked out successfully.')}
                disabled={pending || today.state === 'not_marked' || today.state === 'completed'}
                className="rounded-2xl border border-white/14 bg-white/8 px-5 py-3 text-lg font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:border-white/8 disabled:bg-white/5 disabled:text-white/35"
              >
                Check Out
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-6">
        <div className="space-y-6">
          <section className="surface-card p-6">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="surface-muted rounded-[1.5rem] p-5">
                <p className="section-label">Schedule & assignment</p>
                <div className="mt-4 grid gap-0 text-sm leading-7 text-[color:var(--text-muted)]">
                  <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                    <span>Schedule</span>
                    <strong className="text-right text-slate-900">{today.schedule.name}</strong>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                    <span>Source</span>
                    <strong className="text-right text-slate-900">{today.schedule.sourceLabel}</strong>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                    <span>Timezone</span>
                    <strong className="text-right text-slate-900">{today.timezone}</strong>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                    <span>Effective from</span>
                    <strong className="text-right text-slate-900">{today.schedule.effectiveFrom.slice(0, 10)}</strong>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                    <span>Working day</span>
                    <strong className="text-right text-slate-900">
                      {today.scheduleDay.enabled ? today.scheduleDay.dailyHoursLabel : 'Off day'}
                    </strong>
                  </div>
                  <div className="flex items-start justify-between gap-4 py-2">
                    <span>Holiday</span>
                    <strong className="text-right text-slate-900">{today.holiday?.name ?? 'No holiday today'}</strong>
                  </div>
                </div>
              </div>

              <div className="surface-muted rounded-[1.5rem] p-5">
                <p className="section-label">Session</p>
                {today.sessions.length === 0 ? (
                  <div className="mt-4 rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4 text-sm text-[color:var(--text-muted)]">
                    No sessions recorded for today yet.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {today.sessions.map((session, index) => (
                      <div
                        key={session.id}
                        className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4"
                      >
                        <p className="text-base font-semibold text-slate-900">Session {index + 1}</p>
                        <div className="mt-3 grid gap-2 text-sm leading-7 text-[color:var(--text-muted)]">
                          <p>
                            <strong className="text-slate-900">Login:</strong>{' '}
                            {formatDateTime(session.loginAt, today.timezone)}
                          </p>
                          <p>
                            <strong className="text-slate-900">Logout:</strong>{' '}
                            {session.active ? 'Active' : formatDateTime(session.logoutAt, today.timezone)}
                          </p>
                          <p>
                            <strong className="text-slate-900">Worked:</strong>{' '}
                            {session.active ? todayLive.workedLabel : session.workedLabel}
                          </p>
                          <p>
                            <strong className="text-slate-900">Breaks:</strong>{' '}
                            {session.active ? todayLive.breakLabel : session.breakLabel}
                          </p>
                          {session.breaks.length > 0 ? (
                            <div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSessionBreaks((current) => ({
                                    ...current,
                                    [session.id]: !current[session.id]
                                  }))
                                }
                                className="text-sm font-semibold text-[color:var(--brand-strong)] transition hover:text-slate-900"
                              >
                                {expandedSessionBreaks[session.id]
                                  ? 'Hide break history'
                                  : 'Show break history'}
                              </button>
                              {expandedSessionBreaks[session.id] ? (
                                <div className="mt-2 space-y-2">
                                  {session.breaks.map((attendanceBreak, breakIndex) => (
                                    <div
                                      key={attendanceBreak.id}
                                      className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                                    >
                                      <p>
                                        Break {breakIndex + 1}: {formatDateTime(attendanceBreak.breakStartAt, today.timezone)}
                                      </p>
                                      <p>
                                        End:{' '}
                                        {attendanceBreak.active
                                          ? 'Active'
                                          : formatDateTime(attendanceBreak.breakEndAt, today.timezone)}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="surface-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="section-label">Attendance overview</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  Your attendance overview
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-[color:var(--text-muted)]">
                  Explore the month at a glance, spot missed workdays quickly, and open a date to
                  review the saved session details.
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-3 py-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMonth(
                      (current) =>
                        new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1, 12))
                    )
                  }
                  aria-label="Previous month"
                  disabled={toMonthKey(selectedMonth) <= toMonthKey(earliestCalendarMonth)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span aria-hidden="true">‹</span>
                </button>
                <strong className="min-w-[9rem] text-center text-sm font-semibold text-slate-900">
                  {attendanceOverview.monthLabel}
                </strong>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMonth(
                      (current) =>
                        new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1, 12))
                    )
                  }
                  aria-label="Next month"
                  disabled={toMonthKey(selectedMonth) >= toMonthKey(currentMonthCap)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span aria-hidden="true">›</span>
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.8fr)_minmax(16rem,0.9fr)]">
              <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
                <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                  {WEEKDAY_LABELS.map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-7 gap-2">
                  {attendanceOverview.days.map((day) => {
                    const palette =
                      day.status === 'today'
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-[0_10px_30px_rgba(16,185,129,0.22)]'
                        : day.status === 'holiday_present'
                          ? 'border-cyan-300 bg-cyan-50 text-cyan-900'
                          : day.status === 'on_leave'
                            ? 'border-violet-300 bg-violet-50 text-violet-900'
                          : day.status === 'holiday'
                            ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : day.status === 'present'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : day.status === 'missed'
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : day.status === 'off_day'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : day.status === 'future'
                                ? 'border-slate-200 bg-white text-slate-400'
                                : 'border-transparent bg-transparent text-transparent';

                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => {
                          if (day.status !== 'empty') {
                            setSelectedDateKey(day.key);
                          }
                        }}
                        disabled={day.status === 'empty'}
                        title={
                          day.status === 'on_leave'
                            ? `On leave${day.calendarDay?.leaveType ? ` (${day.calendarDay.leaveType})` : ''}`
                            : day.calendarDay?.holidayName ?? undefined
                        }
                        className={`aspect-square rounded-[1.1rem] border text-sm font-semibold transition ${palette} ${
                          day.key === selectedDateKey ? 'ring-2 ring-slate-900/10' : ''
                        }`}
                        aria-label={
                          day.status === 'empty'
                            ? 'Empty'
                            : `${formatBusinessDate(day.key)} ${getStatusLabel(day.status)}${
                                day.calendarDay?.holidayName ? ` ${day.calendarDay.holidayName}` : ''
                              }`
                        }
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap gap-3 text-xs font-medium text-[color:var(--text-muted)]">
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Present
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    Missed
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                    Holiday
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-violet-400" />
                    On leave
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    Off day
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <i className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    Upcoming
                  </span>
                </div>
              </div>

              <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5">
                <p className="section-label">Attendance</p>
                <div
                  className="mx-auto mt-4 flex h-36 w-36 items-center justify-center rounded-full"
                  style={{
                    background: `conic-gradient(#0f766e 0deg ${attendanceOverview.attendanceRate * 3.6}deg, #e2e8f0 ${attendanceOverview.attendanceRate * 3.6}deg 360deg)`
                  }}
                >
                  <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white">
                    <strong className="text-2xl font-semibold text-slate-900">
                      {attendanceOverview.attendanceRate}%
                    </strong>
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      attendance
                    </span>
                  </div>
                </div>

                <div className="mt-5 grid gap-3">
                  <div className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Present
                    </p>
                    <p className="mt-2 text-xl font-semibold text-slate-900">
                      {attendanceOverview.presentCount}
                    </p>
                  </div>
                  <div className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Missed
                    </p>
                    <p className="mt-2 text-xl font-semibold text-slate-900">
                      {attendanceOverview.missedCount}
                    </p>
                  </div>
                  <div className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Holidays & off
                    </p>
                    <p className="mt-2 text-xl font-semibold text-slate-900">
                      {attendanceOverview.offDayCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="section-label">Selected date</p>
                  <span className="rounded-full border border-[color:var(--border)] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    {selectedDateKey ? formatBusinessDate(selectedDateKey) : '--'}
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-semibold text-slate-900">
                  {selectedDay ? getStatusLabel(selectedDay.status) : 'No day selected'}
                </h3>
                <div className="mt-4 grid gap-3">
                  <div className="rounded-[1.2rem] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Login
                    </p>
                    <p className="mt-2 text-base font-semibold text-slate-900">
                      {formatClock(selectedSession?.loginAt ?? null, selectedEntry?.timezone ?? today.timezone)}
                    </p>
                  </div>
                  <div className="rounded-[1.2rem] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Logout
                    </p>
                    <p className="mt-2 text-base font-semibold text-slate-900">
                      {formatClock(selectedSession?.logoutAt ?? null, selectedEntry?.timezone ?? today.timezone)}
                    </p>
                  </div>
                  <div className="rounded-[1.2rem] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Worked
                    </p>
                    <p className="mt-2 text-base font-semibold text-slate-900">
                      {selectedEntry?.totalWorkedLabel ?? '0h 00m'}
                    </p>
                  </div>
                  <div className="rounded-[1.2rem] bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      Break total
                    </p>
                    <p className="mt-2 text-base font-semibold text-slate-900">
                      {selectedEntry?.totalBreakLabel ?? '0h 00m'}
                    </p>
                    {selectedSession?.breaks.length ? (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setSelectedBreakHistoryOpen((current) => !current)}
                          className="text-sm font-semibold text-[color:var(--brand-strong)] transition hover:text-slate-900"
                        >
                          {selectedBreakHistoryOpen ? 'Hide break history' : 'Show break history'}
                        </button>
                        {selectedBreakHistoryOpen ? (
                          <div className="mt-2 space-y-2 text-sm leading-7 text-[color:var(--text-muted)]">
                            {selectedSession.breaks.map((attendanceBreak, breakIndex) => (
                              <div
                                key={attendanceBreak.id}
                                className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                              >
                                <p>
                                  Break {breakIndex + 1}:{' '}
                                  {formatDateTime(
                                    attendanceBreak.breakStartAt,
                                    selectedEntry?.timezone ?? today.timezone
                                  )}
                                </p>
                                <p>
                                  End:{' '}
                                  {attendanceBreak.active
                                    ? 'Active'
                                    : formatDateTime(
                                        attendanceBreak.breakEndAt,
                                        selectedEntry?.timezone ?? today.timezone
                                      )}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

