'use client';

import Image from 'next/image';
import { getSelectedAttendanceWorkMode } from '@/shared/attendance/work-mode';
import { useEffect, useMemo, useState } from 'react';
import type { getTodayAttendance } from '@/modules/attendance';
import { useEssAttendanceStatus } from '@/components/ess/ess-attendance-status-context';
import { useEssAttendanceActionController } from '@/components/ess/use-ess-attendance-action-controller';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import {
  formatDisplayDateTimeInTimeZone,
  getDisplayDateTimeFormatLabel,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type AttendanceEntry = Awaited<ReturnType<typeof getTodayAttendance>>;
type AttendanceSession = AttendanceEntry['sessions'][number];
type DailyWorkMode = 'wfh' | 'wfo';

const dailyWorkModeOptions: Array<{
  value: DailyWorkMode;
  label: string;
  description: string;
}> = [
  { value: 'wfh', label: 'Work from home', description: 'I am working remotely' },
  { value: 'wfo', label: 'Office', description: 'I am working from the office' }
];

type EssAttendanceActionHeroProps = {
  initialToday: AttendanceEntry;
  initialNowIso: string;
  employeeDisplayName: string;
  employeeDesignation?: string | null;
  employeeProfilePhotoUrl?: string | null;
  celebrationGreeting?: {
    type: 'birthday' | 'work_anniversary';
    yearsCompleted?: number | null;
  } | null;
};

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

const formatDuration = (totalSeconds: number) => {
  const safeSeconds = Math.max(0, totalSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  return `${String(hours)}h ${String(minutes).padStart(2, '0')}m`;
};

const getInitials = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

const ATTENDANCE_ACTION_BUTTON_BASE =
  'group rounded-[1.75rem] border px-5 py-4 text-left transition duration-200 disabled:cursor-not-allowed';

const getAttendanceActionButtonClasses = ({
  active,
  disabled
}: {
  active: boolean;
  disabled: boolean;
}) =>
  [
    ATTENDANCE_ACTION_BUTTON_BASE,
    active
      ? 'border-transparent bg-gradient-to-br from-[color:var(--brand)] to-[color:var(--brand-deep)] text-white shadow-[0_18px_36px_var(--brand-ring)]'
      : 'border-[color:color-mix(in_srgb,var(--brand) 55%, white)] bg-white text-[color:var(--brand-deep)] shadow-[0_10px_28px_rgba(15,23,42,0.08)] hover:border-[color:var(--brand)] hover:shadow-[0_16px_30px_rgba(239,68,68,0.12)]',
    disabled
      ? 'border-[color:var(--border)] bg-[color:var(--surface-muted)] text-slate-400 shadow-none'
      : ''
  ].join(' ');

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

export function EssAttendanceActionHero({
  initialToday,
  initialNowIso,
  employeeDisplayName,
  employeeDesignation,
  employeeProfilePhotoUrl = null,
  celebrationGreeting = null
}: EssAttendanceActionHeroProps) {
  const { attendance: sharedAttendance } = useEssAttendanceStatus();
  const { error, pending, runAction, statusMessage, lateLoginReasonRequired, cancelLateLogin } = useEssAttendanceActionController();
  const [lateLoginReason, setLateLoginReason] = useState('');
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const dateTimeHint = getDisplayDateTimeFormatLabel(dateDisplaySettings);
  const [today, setToday] = useState(initialToday);
  const [checkoutWarningOpen, setCheckoutWarningOpen] = useState(false);
  const [missingBreakModalOpen, setMissingBreakModalOpen] = useState(false);
  const [logoutBreaks, setLogoutBreaks] = useState<LogoutBreakForm[]>([]);
  const [skipBreakReason, setSkipBreakReason] = useState('');
  const [skipBreakReasonOpen, setSkipBreakReasonOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date(initialNowIso));
  const [selectedWorkMode, setSelectedWorkMode] = useState<DailyWorkMode | null>(
    getSelectedAttendanceWorkMode(initialToday.allowedWorkModes, initialToday.workMode)
  );

  useEffect(() => {
    setToday(sharedAttendance);
    setSelectedWorkMode(getSelectedAttendanceWorkMode(sharedAttendance.allowedWorkModes, sharedAttendance.workMode));
  }, [sharedAttendance]);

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
      (sum: number, session: AttendanceSession) =>
        sum + calculateSessionBreakSeconds(session, currentTime),
      0
    );
    const workedSeconds = today.sessions.reduce(
      (sum: number, session: AttendanceSession) =>
        sum + calculateSessionWorkedSeconds(session, currentTime),
      0
    );
    const activeSession = today.sessions.find((session) => session.active) ?? null;

    return {
      workedLabel: formatDuration(workedSeconds),
      breakLabel: formatDuration(breakSeconds),
      activeSession
    };
  }, [currentTime, today.sessions]);

  const handleWorkModeChange = (workMode: DailyWorkMode) => {
    setSelectedWorkMode(workMode);

    if (today.state !== 'not_marked' && today.state !== 'completed') {
      runAction('/api/tenant/attendance/work-mode', 'Work mode updated.', {
        method: 'PATCH',
        body: JSON.stringify({ workMode })
      });
    }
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
  const checkoutDayCountPreview = getLogoutDayCountPreview(today, currentTime);
  const applyBreakDayCountPreview = getLogoutDayCountPreview(today, currentTime, logoutBreaks);

  const anniversaryYears = celebrationGreeting?.yearsCompleted ?? 1;
  const heroEyebrow =
    celebrationGreeting?.type === 'work_anniversary'
        ? `Happy ${String(anniversaryYears)} year${anniversaryYears === 1 ? '' : 's'} anniversary,`
        : 'Welcome back,';
  const heroSubcopy =
    celebrationGreeting?.type === 'work_anniversary'
        ? 'Thanks for the energy and consistency you bring to the team.'
        : "Good to see you again! Let's make today productive.";
  const sessionTone =
    today.state === 'completed'
      ? 'Day closed'
      : today.state === 'not_marked'
        ? 'Ready to start'
        : 'Active session';
  const employeeInitials = getInitials(employeeDisplayName);
  const loginDisabled = pending || today.state !== 'not_marked' || !selectedWorkMode;
  const breakDisabled = pending || today.state === 'not_marked' || today.state === 'completed';
  const logoutDisabled = pending || today.state === 'not_marked' || today.state === 'completed';
  const loginActive = today.state === 'not_marked';
  const breakActive = today.state === 'active_session' || today.state === 'on_break';
  const logoutActive = today.state === 'completed';

  return (
    <section className="surface-card overflow-hidden p-0">
      <div className="grid gap-0 xl:grid-cols-[0.95fr_1.9fr]">
        <div className="relative overflow-hidden bg-white p-6 md:p-8">
          <p className="text-sm font-medium text-slate-500">
            {heroEyebrow}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">
              <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-[color:var(--brand-soft)] text-2xl font-semibold tracking-tight text-[color:var(--brand-deep)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                {employeeProfilePhotoUrl ? (
                  <Image
                    src={employeeProfilePhotoUrl}
                    alt={`${employeeDisplayName} profile photo`}
                    fill
                    sizes="64px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  employeeInitials
                )}
              </div>
              <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full border-2 border-white bg-[color:var(--brand)] shadow-[0_6px_14px_var(--brand-ring)]" />
            </div>
            <div>
              <p className="text-xl font-semibold tracking-tight text-slate-900">
                {employeeDisplayName}
              </p>
              <p className="mt-0.5 text-sm text-slate-500">
                {employeeDesignation ?? 'Employee'}
              </p>
              <span className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[color:var(--brand-soft)] px-2.5 py-1 text-xs font-medium text-[color:var(--brand-deep)]">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-[color:var(--brand-deep)]">
                  {today.state === 'completed' ? 'C' : today.state === 'not_marked' ? 'R' : 'A'}
                </span>
                {sessionTone}
              </span>
            </div>
          </div>

          <div className="mt-6 rounded-[1.5rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Today&apos;s work mode</p>
                <p className="mt-1 text-xs text-slate-500">
                  {today.allowedWorkModes.length === 1
                    ? 'Your assigned work mode.'
                    : 'Choose where you are working before Login.'}
                </p>
              </div>
              {!selectedWorkMode && today.state === 'not_marked' ? (
                <span className="status-pill-neutral">Required</span>
              ) : null}
            </div>
            <div className="mt-3 grid gap-2">
              {dailyWorkModeOptions.filter((option) => today.allowedWorkModes.includes(option.value)).map((option) => {
                const isSelected = selectedWorkMode === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      handleWorkModeChange(option.value);
                    }}
                    disabled={pending || today.state === 'completed'}
                    className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${
                      isSelected
                        ? 'border-[color:var(--brand)] bg-white text-[color:var(--brand-deep)] shadow-sm'
                        : 'border-[color:var(--border)] bg-white text-slate-700 hover:border-[color:var(--brand)]'
                    }`}
                  >
                    <span className="block text-sm font-semibold">{option.label}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-5 max-w-md text-sm leading-6 text-slate-500">
            {heroSubcopy}
          </p>
        </div>

        <div className="bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(255,250,250,0.98))] p-5 md:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--brand)]">
                Actions
              </p>
              {error ? <p className="feedback-error">{error}</p> : null}
              <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                   setLateLoginReason('');
                   runAction('/api/tenant/attendance/login', 'Logged in successfully.', {
                     body: JSON.stringify({ workMode: selectedWorkMode })
                   });
                }}
                disabled={loginDisabled}
                className={getAttendanceActionButtonClasses({
                  active: loginActive,
                  disabled: loginDisabled
                })}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-current/10">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                      <path
                        d="M10 17l5-5-5-5M15 12H3m8-7h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-lg font-semibold leading-tight">
                      {pending ? 'Updating...' : 'Login'}
                    </p>
                    <p className={`mt-0.5 text-xs ${loginActive ? 'text-white/78' : 'text-slate-500'}`}>
                      Start your session
                    </p>
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  runAction(
                    today.state === 'on_break'
                      ? '/api/tenant/attendance/breaks/end'
                      : '/api/tenant/attendance/breaks/start',
                    today.state === 'on_break'
                      ? 'Break ended successfully.'
                      : 'Break started successfully.'
                  );
                }}
                disabled={breakDisabled}
                className={getAttendanceActionButtonClasses({
                  active: breakActive,
                  disabled: breakDisabled
                })}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-current/10">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                      <path
                        d="M18 8h1a2 2 0 0 1 0 4h-1M4 8h14v4a7 7 0 0 1-14 0V8Zm2-4h8M8 2v2m4-2v2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-lg font-semibold leading-tight">
                      {today.state === 'on_break' ? 'Resume work' : 'Take break'}
                    </p>
                    <p className={`mt-0.5 text-xs ${breakActive ? 'text-white/78' : 'text-slate-500'}`}>
                      {today.state === 'on_break'
                        ? 'Return to your active work session'
                        : 'Step away and relax'}
                    </p>
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={handleCheckOut}
                disabled={logoutDisabled}
                className={getAttendanceActionButtonClasses({
                  active: logoutActive,
                  disabled: logoutDisabled
                })}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-current/10">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                      <path
                        d="M14 7l5 5-5 5M21 12H9m5-7H8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-lg font-semibold leading-tight">Logout</p>
                    <p className={`mt-0.5 text-xs ${logoutActive ? 'text-white/78' : 'text-slate-500'}`}>
                      End your session
                    </p>
                  </div>
                </div>
              </button>
              </div>
              {!selectedWorkMode && today.state === 'not_marked' ? (
                <p className="text-xs font-medium text-[color:var(--brand)]">
                  Select a work mode to enable Login.
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-[1.75rem] border border-[color:color-mix(in_srgb,var(--brand) 45%, white)] bg-white p-4 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--brand)]">
                  Login time
                </p>
                <p className="mt-3 text-base font-semibold leading-tight text-[color:var(--brand)]">
                  {today.state === 'not_marked'
                    ? '--'
                    : formatDateTime(
                        todayLive.activeSession?.loginAt ?? today.sessions[0]?.loginAt ?? null,
                        today.timezone
                      )}
                </p>
                <p className="mt-3 text-xs text-slate-500">Today</p>
              </div>

              <div className="rounded-[1.75rem] border border-[color:color-mix(in_srgb,var(--brand) 45%, white)] bg-white p-4 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--brand)]">
                  Work total
                </p>
                <p className="mt-3 whitespace-nowrap text-base font-semibold leading-tight text-[color:var(--brand)]">
                  {todayLive.workedLabel}
                </p>
                <p className="mt-3 text-xs text-slate-500">Today</p>
              </div>

              <div className="rounded-[1.75rem] border border-[color:color-mix(in_srgb,var(--brand) 45%, white)] bg-white p-4 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--brand)]">
                  Break total
                </p>
                <p className="mt-3 whitespace-nowrap text-base font-semibold leading-tight text-[color:var(--brand)]">
                  {todayLive.breakLabel}
                </p>
                <p className="mt-3 text-xs text-slate-500">Today</p>
              </div>
            </div>
          </div>
          {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
        </div>
      </div>

      <ConfirmModal
        open={lateLoginReasonRequired}
        title="Reason for late login"
        message="You are logging in after the grace period. Enter a reason to start attendance. HR and your reporting manager can view it."
        confirmLabel="Submit and Login"
        confirmDisabled={!lateLoginReason.trim() || !selectedWorkMode}
        pending={pending}
        onCancel={cancelLateLogin}
        onConfirm={() => {
          runAction('/api/tenant/attendance/login', 'Logged in successfully.', {
            body: JSON.stringify({ workMode: selectedWorkMode, lateLoginReason })
          });
        }}
      >
        <label className="block space-y-2 text-sm">
          <span className="font-medium text-slate-700">Reason (required)</span>
          <textarea
            required
            maxLength={500}
            rows={4}
            value={lateLoginReason}
            disabled={pending}
            onChange={(event) => { setLateLoginReason(event.target.value); }}
            className="w-full rounded-xl border border-[color:var(--border)] p-3"
          />
        </label>
        {error ? <p role="alert" className="feedback-error mt-3">{error}</p> : null}
      </ConfirmModal>

      <ConfirmModal
        open={checkoutWarningOpen}
        title="End your day?"
        message={
          <>
            This will logout for today and close the current attendance session.
            You will need to login again to resume work.
            <span
              className={`mt-4 block rounded-2xl border px-4 py-3 text-sm font-semibold ${checkoutDayCountPreview.className}`}
            >
              {checkoutDayCountPreview.message}
            </span>
          </>
        }
        confirmLabel="Logout"
        cancelLabel="Cancel"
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
    </section>
  );
}
