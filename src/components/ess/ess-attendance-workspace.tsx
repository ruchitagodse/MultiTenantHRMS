'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { PageHeader } from '@/components/ui/workspace-primitives';
import type { getEssAttendancePageShellData } from '@/modules/attendance';
import { useEssAttendanceStatus } from '@/components/ess/ess-attendance-status-context';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { formatDisplayDate, formatDisplayDateTimeInTimeZone } from '@/shared/config/date-display';

type EssAttendanceWorkspaceProps = {
  data: Awaited<ReturnType<typeof getEssAttendancePageShellData>>;
  initialNowIso: string;
};

type AttendanceEntry = EssAttendanceWorkspaceProps['data']['today'];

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

  const payload = parseJson(await response.text());

  if (!response.ok) {
    if (typeof payload === 'object' && payload !== null) {
      const maybeError = payload as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return payload as T;
};

const formatDateTime = (value: string | null, timeZone: string) =>
  value ? formatDisplayDateTimeInTimeZone(value, timeZone) : 'Active';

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
  return String(hours) + 'h ' + String(minutes).padStart(2, '0') + 'm';
};

const formatSaturdayPatternLabel = (pattern: string) => {
  switch (pattern) {
    case 'all_working':
      return 'All Saturdays working';
    case 'first_third_fifth':
      return '1st / 3rd / 5th Saturday working';
    case 'second_fourth':
      return '2nd / 4th Saturday working';
    case 'second_fourth_fifth':
      return '2nd / 4th / 5th Saturday working';
    case 'all_off':
      return 'All Saturdays off';
    default:
      return pattern.replaceAll('_', ' ');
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
  const durationSeconds = Math.max(
    0,
    Math.floor((sessionEnd.getTime() - loginAt.getTime()) / 1000)
  );
  return Math.max(0, durationSeconds - calculateSessionBreakSeconds(session, now));
};

function AttendanceHero({
  today,
  initialNowIso,
  pending,
  employeeName,
  subtitle,
  onCheckIn,
  onToggleBreak,
  onCheckOut
}: {
  today: AttendanceEntry;
  initialNowIso: string;
  pending: boolean;
  employeeName: string;
  subtitle: string;
  onCheckIn: () => void;
  onToggleBreak: () => void;
  onCheckOut: () => void;
}) {
  const [currentTime, setCurrentTime] = useState(() => new Date(initialNowIso));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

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

  return (
    <>
      <PageHeader
        label=""
        title={`Ready for the day, ${employeeName.split(' ')[0]}?`}
        subtitle={subtitle}
        actions={
          <div className="text-right">
            <p className="text-[3rem] font-semibold leading-none tracking-tight text-slate-900">
              {formatCurrentTime(currentTime, today.timezone)}
            </p>
            <p className="mt-3 text-base text-[color:var(--text-muted)]">
              {formatCurrentDate(currentTime, today.timezone)} | {today.timezone}
            </p>
          </div>
        }
      />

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
                onClick={onCheckIn}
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
                onClick={onToggleBreak}
                disabled={pending || today.state === 'not_marked' || today.state === 'completed'}
                className="rounded-2xl border border-white/10 bg-white px-5 py-3 text-lg font-semibold text-slate-900 transition hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/25 disabled:text-white/55"
              >
                {today.state === 'on_break' ? 'End Break' : 'Start Break'}
              </button>
              <button
                type="button"
                onClick={onCheckOut}
                disabled={pending || today.state === 'not_marked' || today.state === 'completed'}
                className="rounded-2xl border border-white/14 bg-white/8 px-5 py-3 text-lg font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:border-white/8 disabled:bg-white/5 disabled:text-white/35"
              >
                Check Out
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function EssAttendanceWorkspace({ data, initialNowIso }: EssAttendanceWorkspaceProps) {
  const { attendance: sharedAttendance, setAttendance } = useEssAttendanceStatus();
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutWarningOpen, setCheckoutWarningOpen] = useState(false);
  const [expandedSessionBreaks, setExpandedSessionBreaks] = useState<Record<string, boolean>>({});
  const [today, setToday] = useState(data.today);
  const { employee } = data;

  useEffect(() => {
    setToday(sharedAttendance);
  }, [sharedAttendance]);

  const handleCheckIn = () => {
    runAction('/api/tenant/attendance/login', 'Checked in successfully.');
  };

  const handleToggleBreak = () => {
    runAction(
      today.state === 'on_break'
        ? '/api/tenant/attendance/breaks/end'
        : '/api/tenant/attendance/breaks/start',
      today.state === 'on_break'
        ? 'Break ended successfully.'
        : 'Break started successfully.'
    );
  };

  const handleCheckOut = () => {
    setCheckoutWarningOpen(true);
  };

  const runAction = (path: string, successMessage: string) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ attendance: AttendanceEntry }>(path, {
          method: 'POST'
        });
        setToday(response.attendance);
        setAttendance(response.attendance);
        setStatusMessage(successMessage);
      } catch (actionError) {
        setError(
          actionError instanceof Error ? actionError.message : 'Attendance action failed'
        );
      }
    });
  };

  return (
    <>
      <AttendanceHero
        today={today}
        initialNowIso={initialNowIso}
        pending={pending}
        employeeName={employee.displayName}
        subtitle={
          [employee.designation, employee.departmentName, employee.office]
            .filter(Boolean)
            .join(' | ') || 'Employee workspace'
        }
        onCheckIn={handleCheckIn}
        onToggleBreak={handleToggleBreak}
        onCheckOut={handleCheckOut}
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <ConfirmModal
        open={checkoutWarningOpen}
        title="Check out now?"
        message={
          <>
            This will end today&apos;s attendance session. You can&apos;t continue this session
            after checking out, and you&apos;ll need to clock in again to resume work.
          </>
        }
        confirmLabel="Check out"
        cancelLabel="Keep working"
        confirmButtonClassName="btn-accent"
        pending={pending}
        onConfirm={() => {
          setCheckoutWarningOpen(false);
          runAction('/api/tenant/attendance/logout', 'Checked out successfully.');
        }}
        onCancel={() => {
          setCheckoutWarningOpen(false);
        }}
      />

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
                <strong className="text-right text-slate-900">
                  {formatDisplayDate(today.schedule.effectiveFrom)}
                </strong>
              </div>
              <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                <span>Working day</span>
                <strong className="text-right text-slate-900">
                  {today.scheduleDay.enabled ? today.scheduleDay.dailyHoursLabel : 'Off day'}
                </strong>
              </div>
              <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                <span>Saturday pattern</span>
                <strong className="text-right text-slate-900">
                  {formatSaturdayPatternLabel(today.schedule.saturdayPattern)}
                </strong>
              </div>
              {today.scheduleDay.weekday === 'saturday' ? (
                <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                  <span>Saturday occurrence</span>
                  <strong className="text-right text-slate-900">
                    {today.scheduleDay.occurrenceNumber
                      ? String(today.scheduleDay.occurrenceNumber) +
                        (today.scheduleDay.occurrenceNumber === 1
                          ? 'st'
                          : today.scheduleDay.occurrenceNumber === 2
                            ? 'nd'
                            : today.scheduleDay.occurrenceNumber === 3
                              ? 'rd'
                              : 'th') +
                        ' Saturday'
                      : 'Saturday'}
                  </strong>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-4 py-2">
                <span>Holiday</span>
                <strong className="text-right text-slate-900">
                  {today.holiday?.name ?? 'No holiday today'}
                </strong>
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
                        {session.workedLabel}
                      </p>
                      <p>
                        <strong className="text-slate-900">Breaks:</strong>{' '}
                        {session.breakLabel}
                      </p>
                      {session.breaks.length > 0 ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedSessionBreaks((current) => ({
                                ...current,
                                [session.id]: !current[session.id]
                              }));
                            }}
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
                                    Break {breakIndex + 1}:{' '}
                                    {formatDateTime(attendanceBreak.breakStartAt, today.timezone)}
                                    {attendanceBreak.source === 'auto_logout' ? (
                                      <span className="ml-2 status-pill-neutral">Auto-applied</span>
                                    ) : null}
                                  </p>
                                  <p>
                                    End:{' '}
                                    {attendanceBreak.active
                                      ? 'Active'
                                      : formatDateTime(
                                          attendanceBreak.breakEndAt,
                                          today.timezone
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
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
