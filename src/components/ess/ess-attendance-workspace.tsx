'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { PageHeader } from '@/components/ui/workspace-primitives';
import type { getEssAttendancePageShellData } from '@/modules/attendance';
import { useEssAttendanceStatus } from '@/components/ess/ess-attendance-status-context';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type EssAttendanceWorkspaceProps = {
  data: Awaited<ReturnType<typeof getEssAttendancePageShellData>>;
  initialNowIso: string;
};

type AttendanceEntry = EssAttendanceWorkspaceProps['data']['today'];
type DailyWorkMode = 'wfh' | 'wfo';

const toDailyWorkMode = (value: unknown): DailyWorkMode | null =>
  value === 'wfh' || value === 'wfo' ? value : null;

const dailyWorkModeOptions: Array<{
  value: DailyWorkMode;
  label: string;
  description: string;
}> = [
  { value: 'wfh', label: 'Work from home', description: 'I am working remotely' },
  { value: 'wfo', label: 'Office', description: 'I am working from the office' }
];

type LogoutBreakForm = {
  id: string;
  name: string;
  breakStartAt: string;
  breakEndAt: string;
};
type LogoutDayCountPreview = {
  result: 'full_day' | 'half_day' | 'short_day' | 'not_marked';
  label: string;
  workedLabel: string;
  className: string;
  message: string;
};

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

const formatDateTime = (
  value: string | null,
  timeZone: string,
  settings?: DateDisplaySettings
) => (value ? formatDisplayDateTimeInTimeZone(value, timeZone, '--', settings) : 'Active');

const formatDateTimeLocalInput = (value: Date | string | null) => {
  if (!value) {
    return '';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 16);
};

const parseDateTimeLocalInput = (value: string) =>
  value ? new Date(value).toISOString() : null;

const getTimezoneOffsetMinutes = (date: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)])
  );
  const utcAsLocal = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return (utcAsLocal - date.getTime()) / 60000;
};

const localDateTimeToUtc = (businessDateKey: string, time: string, timeZone: string) => {
  const [year, month, day] = businessDateKey.split('-').map((part) => Number(part));
  const [hour, minute] = time.split(':').map((part) => Number(part));
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const offsetMinutes = getTimezoneOffsetMinutes(utcGuess, timeZone);
  const utcDate = new Date(utcGuess.getTime() - offsetMinutes * 60000);
  const correctedOffsetMinutes = getTimezoneOffsetMinutes(utcDate, timeZone);

  if (correctedOffsetMinutes !== offsetMinutes) {
    return new Date(utcGuess.getTime() - correctedOffsetMinutes * 60000);
  }

  return utcDate;
};

const breaksOverlap = (
  firstStartAt: Date,
  firstEndAt: Date,
  secondStartAt: Date,
  secondEndAt: Date
) => firstStartAt < secondEndAt && secondStartAt < firstEndAt;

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

const calculateSubmittedBreakSeconds = (breaks: LogoutBreakForm[]) =>
  breaks.reduce((sum, attendanceBreak) => {
    if (!attendanceBreak.breakStartAt || !attendanceBreak.breakEndAt) {
      return sum;
    }

    const breakStartAt = new Date(attendanceBreak.breakStartAt);
    const breakEndAt = new Date(attendanceBreak.breakEndAt);

    if (
      Number.isNaN(breakStartAt.getTime()) ||
      Number.isNaN(breakEndAt.getTime()) ||
      breakEndAt <= breakStartAt
    ) {
      return sum;
    }

    return sum + Math.floor((breakEndAt.getTime() - breakStartAt.getTime()) / 1000);
  }, 0);

const getLogoutDayCountPreview = (
  today: AttendanceEntry,
  logoutAt: Date,
  submittedBreaks: LogoutBreakForm[] = []
): LogoutDayCountPreview => {
  const workedSeconds = Math.max(
    0,
    today.sessions.reduce(
      (sum, session) => sum + calculateSessionWorkedSeconds(session, logoutAt),
      0
    ) - calculateSubmittedBreakSeconds(submittedBreaks)
  );
  const workedMinutes = Math.round(workedSeconds / 60);
  const workedLabel = formatDuration(workedMinutes * 60);

  if (workedMinutes >= today.fullDayMinimumMinutes) {
    return {
      result: 'full_day',
      label: 'Full day',
      workedLabel,
      className: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      message: `If you logout now, today will be marked as Full day. Worked time: ${workedLabel}.`
    };
  }

  if (workedMinutes >= today.halfDayMinimumMinutes) {
    return {
      result: 'half_day',
      label: 'Half day',
      workedLabel,
      className: 'border-amber-200 bg-amber-50 text-amber-950',
      message: `If you logout now, today will be marked as Half day. Worked time: ${workedLabel}.`
    };
  }

  if (workedMinutes > 0) {
    return {
      result: 'short_day',
      label: 'Short day',
      workedLabel,
      className: 'border-red-200 bg-red-50 text-red-950',
      message: `If you logout now, today will be marked as Short day. Worked time: ${workedLabel}.`
    };
  }

  return {
    result: 'not_marked',
    label: 'Not marked',
    workedLabel,
    className: 'border-slate-200 bg-slate-50 text-slate-800',
    message: 'If you logout now, no worked time will be counted for today.'
  };
};

const buildMissingLogoutBreakRows = (
  today: AttendanceEntry,
  logoutAt: Date
): LogoutBreakForm[] => {
  const activeSession = today.sessions.find((session) => session.active) ?? null;

  if (!activeSession?.loginAt || !today.businessDateKey || !today.scheduleDay.enabled) {
    return [];
  }

  const businessDateKey = today.businessDateKey;
  const loginAt = new Date(activeSession.loginAt);
  const existingBreaks = activeSession.breaks.flatMap((attendanceBreak) => {
    if (!attendanceBreak.breakStartAt || !attendanceBreak.breakEndAt) {
      return [];
    }

    return [
      {
        breakStartAt: new Date(attendanceBreak.breakStartAt),
        breakEndAt: new Date(attendanceBreak.breakEndAt)
      }
    ];
  });

  return today.scheduleDay.breaks.flatMap((scheduledBreak) => {
    if (!scheduledBreak.autoApplyOnLogout) {
      return [];
    }

    const breakStartAt = localDateTimeToUtc(
      businessDateKey,
      scheduledBreak.startTime,
      today.timezone
    );
    const breakEndAt = localDateTimeToUtc(
      businessDateKey,
      scheduledBreak.endTime,
      today.timezone
    );

    if (breakStartAt < loginAt || breakEndAt > logoutAt || breakEndAt <= breakStartAt) {
      return [];
    }

    const alreadyRecorded = existingBreaks.some((attendanceBreak) =>
      breaksOverlap(
        breakStartAt,
        breakEndAt,
        attendanceBreak.breakStartAt,
        attendanceBreak.breakEndAt
      )
    );

    if (alreadyRecorded) {
      return [];
    }

    return [
      {
        id: scheduledBreak.id,
        name: scheduledBreak.name,
        breakStartAt: formatDateTimeLocalInput(breakStartAt),
        breakEndAt: formatDateTimeLocalInput(breakEndAt)
      }
    ];
  });
};

function AttendanceHero({
  today,
  initialNowIso,
  pending,
  employeeName,
  subtitle,
  dateDisplaySettings,
  selectedWorkMode,
  onWorkModeChange,
  onCheckIn,
  onToggleBreak,
  onCheckOut
}: {
  today: AttendanceEntry;
  initialNowIso: string;
  pending: boolean;
  employeeName: string;
  subtitle: string;
  dateDisplaySettings: DateDisplaySettings;
  selectedWorkMode: DailyWorkMode | null;
  onWorkModeChange: (mode: DailyWorkMode) => void;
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
        <div className="bg-[linear-gradient(135deg,var(--brand-deep)_0%,var(--brand)_52%,var(--accent)_100%)] p-6 text-white md:p-8">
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
                      ? 'Not logged in'
                      : today.state === 'completed'
                        ? 'Logged out'
                        : 'Logged in'}
                  </div>
                  <p className="text-xl font-semibold leading-tight text-white">
                    {today.state === 'not_marked'
                      ? '--'
                      : formatDateTime(
                          todayLive.activeSession?.loginAt ?? today.sessions[0]?.loginAt ?? null,
                          today.timezone,
                          dateDisplaySettings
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
              <div className="rounded-2xl border border-white/14 bg-white/8 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/55">
                  Today&apos;s work mode
                </p>
                <div className="mt-3 grid gap-2">
                  {dailyWorkModeOptions.map((option) => {
                    const isSelected = selectedWorkMode === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          onWorkModeChange(option.value);
                        }}
                        disabled={pending || today.state === 'completed'}
                        className={`rounded-xl border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${
                          isSelected
                            ? 'border-white bg-white text-slate-900 shadow-sm'
                            : 'border-white/14 bg-white/5 text-white hover:bg-white/14'
                        }`}
                      >
                        <span className="block text-sm font-semibold">{option.label}</span>
                        <span
                          className={`mt-0.5 block text-xs ${
                            isSelected ? 'text-slate-500' : 'text-white/60'
                          }`}
                        >
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs leading-5 text-white/55">
                  Select where you are working today before logging in.
                </p>
              </div>
              <button
                type="button"
                onClick={onCheckIn}
                disabled={pending || today.state !== 'not_marked' || !selectedWorkMode}
                className="min-w-[15rem] rounded-2xl border border-white/14 bg-white/8 px-5 py-3 text-lg font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:border-white/8 disabled:bg-white/25 disabled:text-white/55"
              >
                {pending ? 'Updating...' : 'Login'}
                {today.state !== 'not_marked' ? (
                  <span className="ml-3 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-rose-300">
                    done
                  </span>
                ) : null}
              </button>
              {!selectedWorkMode && today.state === 'not_marked' ? (
                <p className="text-center text-xs font-medium text-white/65">
                  Choose a work mode to enable Login.
                </p>
              ) : null}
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
                Logout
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
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const dateTimeHint = getDisplayDateTimeFormatLabel(dateDisplaySettings);
  const [pending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkoutWarningOpen, setCheckoutWarningOpen] = useState(false);
  const [missingBreakModalOpen, setMissingBreakModalOpen] = useState(false);
  const [logoutBreaks, setLogoutBreaks] = useState<LogoutBreakForm[]>([]);
  const [skipBreakReason, setSkipBreakReason] = useState('');
  const [skipBreakReasonOpen, setSkipBreakReasonOpen] = useState(false);
  const [expandedSessionBreaks, setExpandedSessionBreaks] = useState<Record<string, boolean>>({});
  const [today, setToday] = useState(data.today);
  const [selectedWorkMode, setSelectedWorkMode] = useState<DailyWorkMode | null>(
    toDailyWorkMode(data.today.workMode)
  );
  const { employee } = data;

  useEffect(() => {
    setToday(sharedAttendance);
    setSelectedWorkMode(toDailyWorkMode(sharedAttendance.workMode));
  }, [sharedAttendance]);

  const handleCheckIn = () => {
    runAction('/api/tenant/attendance/login', 'Logged in successfully.', {
      body: JSON.stringify({ workMode: selectedWorkMode })
    });
  };

  const handleWorkModeChange = (workMode: DailyWorkMode) => {
    setSelectedWorkMode(workMode);

    if (today.state !== 'not_marked' && today.state !== 'completed') {
      runAction('/api/tenant/attendance/work-mode', 'Work mode updated.', {
        method: 'PATCH',
        body: JSON.stringify({ workMode })
      });
    }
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
    const missingBreaks = buildMissingLogoutBreakRows(today, new Date());

    if (missingBreaks.length) {
      setLogoutBreaks(missingBreaks);
      setSkipBreakReason('');
      setSkipBreakReasonOpen(false);
      setMissingBreakModalOpen(true);
      return;
    }

    setCheckoutWarningOpen(true);
  };

  const runAction = (path: string, successMessage: string, init?: RequestInit) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ attendance: AttendanceEntry }>(path, {
          method: 'POST',
          ...init
        });
        setToday(response.attendance);
        setAttendance(response.attendance);
        setSelectedWorkMode(toDailyWorkMode(response.attendance.workMode));
        setStatusMessage(successMessage);
      } catch (actionError) {
        setError(
          actionError instanceof Error ? actionError.message : 'Attendance action failed'
        );
      }
    });
  };

  const runLogout = (
    breaks: LogoutBreakForm[],
    skippedBreaks: Array<{
      scheduledBreakId: string;
      name: string;
      startTime: string;
      endTime: string;
      reason: string;
    }> = []
  ) => {
    runAction('/api/tenant/attendance/logout', 'Logged out successfully.', {
      body: JSON.stringify({
        breaks: breaks.map((attendanceBreak) => ({
          breakStartAt: parseDateTimeLocalInput(attendanceBreak.breakStartAt),
          breakEndAt: parseDateTimeLocalInput(attendanceBreak.breakEndAt)
        })),
        skippedScheduledBreaks: skippedBreaks
      })
    });
  };

  const runSkipBreakLogout = () => {
    const reason = skipBreakReason.trim();
    const skippedBreaks = logoutBreaks
      .filter((attendanceBreak) => !attendanceBreak.id.startsWith('extra-'))
      .map((attendanceBreak) => {
        const startAt = new Date(attendanceBreak.breakStartAt);
        const endAt = new Date(attendanceBreak.breakEndAt);

        return {
          scheduledBreakId: attendanceBreak.id,
          name: attendanceBreak.name,
          startTime: startAt.toTimeString().slice(0, 5),
          endTime: endAt.toTimeString().slice(0, 5),
          reason
        };
      });

    setMissingBreakModalOpen(false);
    runLogout([], skippedBreaks);
  };

  const updateLogoutBreak = (
    breakId: string,
    patch: Partial<Omit<LogoutBreakForm, 'id'>>
  ) => {
    setLogoutBreaks((current) =>
      current.map((attendanceBreak) =>
        attendanceBreak.id === breakId ? { ...attendanceBreak, ...patch } : attendanceBreak
      )
    );
  };

  const addLogoutBreak = () => {
    const now = new Date();
    const endAt = new Date(now.getTime() + 15 * 60000);
    setLogoutBreaks((current) => [
      ...current,
      {
        id: `extra-${Date.now().toString()}`,
        name: `Break ${String(current.length + 1)}`,
        breakStartAt: formatDateTimeLocalInput(now),
        breakEndAt: formatDateTimeLocalInput(endAt)
      }
    ]);
  };

  const removeLogoutBreak = (breakId: string) => {
    setLogoutBreaks((current) =>
      current.filter((attendanceBreak) => attendanceBreak.id !== breakId)
    );
  };
  const checkoutDayCountPreview = getLogoutDayCountPreview(today, new Date());
  const applyBreakDayCountPreview = getLogoutDayCountPreview(today, new Date(), logoutBreaks);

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
        dateDisplaySettings={dateDisplaySettings}
        selectedWorkMode={selectedWorkMode}
        onWorkModeChange={handleWorkModeChange}
        onCheckIn={handleCheckIn}
        onToggleBreak={handleToggleBreak}
        onCheckOut={handleCheckOut}
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <ConfirmModal
        open={checkoutWarningOpen}
        title="Logout now?"
        message={
          <>
            This will end today&apos;s attendance session. You can&apos;t continue this session
            after logout, and you&apos;ll need to login again to resume work.
            <span
              className={`mt-4 block rounded-2xl border px-4 py-3 text-sm font-semibold ${checkoutDayCountPreview.className}`}
            >
              {checkoutDayCountPreview.message}
            </span>
          </>
        }
        confirmLabel="Logout"
        cancelLabel="Keep working"
        confirmButtonClassName="btn-accent"
        pending={pending}
        onConfirm={() => {
          setCheckoutWarningOpen(false);
          runAction('/api/tenant/attendance/logout', 'Logged out successfully.');
        }}
        onCancel={() => {
          setCheckoutWarningOpen(false);
        }}
      />

      {missingBreakModalOpen ? (
        <>
          <button
            type="button"
            aria-label="Close missing break dialog"
            className="app-drawer-backdrop"
            onClick={() => {
              if (!pending) {
                setMissingBreakModalOpen(false);
              }
            }}
          />
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Missing scheduled break"
          >
            <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[color:var(--border)] bg-white p-6 shadow-xl">
              <div>
                <p className="section-label">Attendance logout</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  Missing scheduled break
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Your schedule includes the break below, but it was not recorded. Review the
                  time before logout. You can apply it, edit the timing, add another break,
                  or skip if you did not take a break today.
                </p>
                <p
                  className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-semibold ${applyBreakDayCountPreview.className}`}
                >
                  Applying these break rows will mark today as {applyBreakDayCountPreview.label}.
                  Worked time after these breaks: {applyBreakDayCountPreview.workedLabel}.
                </p>
              </div>

              <div className="mt-5 space-y-3">
                {logoutBreaks.map((attendanceBreak, index) => (
                  <div
                    key={attendanceBreak.id}
                    className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="grid flex-1 gap-2 text-sm text-[color:var(--text-muted)]">
                        <span className="font-semibold text-slate-900">Break name</span>
                        <input
                          value={attendanceBreak.name}
                          onChange={(event) => {
                            updateLogoutBreak(attendanceBreak.id, {
                              name: event.target.value
                            });
                          }}
                          className="control-input"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          removeLogoutBreak(attendanceBreak.id);
                        }}
                        disabled={pending || logoutBreaks.length <= 1}
                        className="btn-secondary !px-3 !py-2 text-xs"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        <span className="font-semibold text-slate-900">
                          Break {index + 1} start
                        </span>
                        <input
                          type="datetime-local"
                          value={attendanceBreak.breakStartAt}
                          onChange={(event) => {
                            updateLogoutBreak(attendanceBreak.id, {
                              breakStartAt: event.target.value
                            });
                          }}
                          className="control-input"
                          placeholder={dateTimeHint}
                        />
                        <DateInputAssist
                          mode="datetime"
                          value={attendanceBreak.breakStartAt}
                          settings={dateDisplaySettings}
                          timezone={today.timezone}
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        <span className="font-semibold text-slate-900">
                          Break {index + 1} end
                        </span>
                        <input
                          type="datetime-local"
                          value={attendanceBreak.breakEndAt}
                          onChange={(event) => {
                            updateLogoutBreak(attendanceBreak.id, {
                              breakEndAt: event.target.value
                            });
                          }}
                          className="control-input"
                          placeholder={dateTimeHint}
                        />
                        <DateInputAssist
                          mode="datetime"
                          value={attendanceBreak.breakEndAt}
                          settings={dateDisplaySettings}
                          timezone={today.timezone}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={addLogoutBreak}
                  disabled={pending}
                  className="btn-secondary"
                >
                  Add another break
                </button>
              </div>

              {skipBreakReasonOpen ? (
                <label className="mt-5 grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span className="font-semibold text-slate-900">
                    Reason for skipping scheduled break
                  </span>
                  <textarea
                    value={skipBreakReason}
                    onChange={(event) => {
                      setSkipBreakReason(event.target.value);
                    }}
                    className="control-input min-h-24 resize-y"
                    placeholder="Example: urgent client call continued through lunch"
                  />
                  <span className="text-xs text-[color:var(--text-soft)]">
                    Required when you skip the scheduled break. HR can review this reason.
                  </span>
                </label>
              ) : null}

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMissingBreakModalOpen(false);
                    setSkipBreakReason('');
                    setSkipBreakReasonOpen(false);
                  }}
                  disabled={pending}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!skipBreakReasonOpen) {
                      setSkipBreakReasonOpen(true);
                      return;
                    }

                    runSkipBreakLogout();
                  }}
                  disabled={pending || (skipBreakReasonOpen && skipBreakReason.trim().length < 3)}
                  className="btn-secondary"
                >
                  {skipBreakReasonOpen ? 'Confirm skip & logout' : 'Skip break'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMissingBreakModalOpen(false);
                    setSkipBreakReason('');
                    setSkipBreakReasonOpen(false);
                    runLogout(logoutBreaks);
                  }}
                  disabled={pending}
                  className="btn-accent"
                >
                  Apply scheduled break & logout
                </button>
              </div>
            </section>
          </div>
        </>
      ) : null}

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
                  {formatDisplayDate(today.schedule.effectiveFrom, '--', dateDisplaySettings)}
                </strong>
              </div>
              <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                <span>Working day</span>
                <strong className="text-right text-slate-900">
                  {today.scheduleDay.enabled ? today.scheduleDay.dailyHoursLabel : 'Off day'}
                </strong>
              </div>
              {today.scheduleDay.enabled && today.scheduleDay.breaks.length ? (
                <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] py-2">
                  <span>Scheduled breaks</span>
                  <div className="space-y-1 text-right text-slate-900">
                    {today.scheduleDay.breaks.map((scheduledBreak) => (
                      <p key={scheduledBreak.id}>
                        <strong>{scheduledBreak.name}</strong>{' '}
                        <span className="text-[color:var(--text-muted)]">
                          {scheduledBreak.startTime} - {scheduledBreak.endTime}
                          {scheduledBreak.autoApplyOnLogout ? ' · prompt on logout' : ''}
                        </span>
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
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
                        {formatDateTime(session.loginAt, today.timezone, dateDisplaySettings)}
                      </p>
                      <p>
                        <strong className="text-slate-900">Logout:</strong>{' '}
                        {session.active
                          ? 'Active'
                          : formatDateTime(session.logoutAt, today.timezone, dateDisplaySettings)}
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
                                    {formatDateTime(
                                      attendanceBreak.breakStartAt,
                                      today.timezone,
                                      dateDisplaySettings
                                    )}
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
                                          today.timezone,
                                          dateDisplaySettings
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
