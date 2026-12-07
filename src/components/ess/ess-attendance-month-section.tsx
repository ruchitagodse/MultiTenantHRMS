'use client';

import { useEffect, useMemo, useState } from 'react';
import type {
  getEssAttendanceCalendarMonthData,
  getEssAttendancePageShellData,
  listEmployeeAttendanceCorrectionRequests
} from '@/modules/attendance';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type AttendanceMonthSectionProps = {
  data: Awaited<ReturnType<typeof getEssAttendancePageShellData>>;
  initialCalendarMonth: Awaited<ReturnType<typeof getEssAttendanceCalendarMonthData>>;
};

type AttendanceEntry = AttendanceMonthSectionProps['initialCalendarMonth']['entries'][number];
type CalendarMonthData = AttendanceMonthSectionProps['initialCalendarMonth'];
type CalendarDayEntry = CalendarMonthData['calendarDays'][number];
type CorrectionRequest = AttendanceEntry['correctionRequests'][number];
type CorrectionRequestDetail = Awaited<ReturnType<typeof listEmployeeAttendanceCorrectionRequests>>[number];
type CorrectionSnapshot = NonNullable<CorrectionRequestDetail['requestedSnapshot']>;

type OverviewStatus =
  | 'present'
  | 'late_mark'
  | 'lop'
  | 'half_lop'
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
  isFuture: boolean;
  entry: AttendanceEntry | null;
  calendarDay: CalendarDayEntry | null;
};

type AttendanceOverview = {
  monthLabel: string;
  days: OverviewDay[];
  presentCount: number;
  missedCount: number;
  offDayCount: number;
  trackedWorkdays: number;
  attendanceRate: number;
};

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);
  const errorPayload = payload as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(errorPayload?.error?.message ?? 'Request failed');
  }

  return payload as T;
};

const parseBusinessDate = (value: string) => new Date(`${value}T12:00:00.000Z`);

const formatBusinessDate = (
  value: string | null,
  settings?: DateDisplaySettings
) => (value ? formatDisplayDate(parseBusinessDate(value), '--', settings) : '--');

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

const formatDateTime = (
  value: string | null,
  timeZone: string,
  settings?: DateDisplaySettings
) => (value ? formatDisplayDateTimeInTimeZone(value, timeZone, '--', settings) : 'Active');

const formatDateTimeLocalInput = (value: string | null) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 16);
};

const parseDateTimeLocalInput = (value: string) =>
  value ? new Date(value).toISOString() : null;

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

const formatOccurrenceLabel = (occurrenceNumber: number | null) => {
  if (!occurrenceNumber) {
    return 'Saturday';
  }

  const suffix =
    occurrenceNumber === 1 ? 'st' : occurrenceNumber === 2 ? 'nd' : occurrenceNumber === 3 ? 'rd' : 'th';

  return `${String(occurrenceNumber)}${suffix} Saturday`;
};

const startOfMonth = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12));

const toMonthKey = (date: Date) =>
  `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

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
    case 'late_mark':
      return 'Late mark';
    case 'lop':
      return 'LOP';
    case 'half_lop':
      return 'Half-day LOP';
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

const getDayPalette = (status: OverviewStatus) => {
  switch (status) {
    case 'today':
      return 'border-emerald-500 bg-emerald-500 text-white shadow-[0_10px_30px_rgba(16,185,129,0.22)]';
    case 'holiday_present':
      return 'border-cyan-300 bg-cyan-50 text-cyan-900';
    case 'late_mark':
      return 'border-orange-300 bg-orange-50 text-orange-900';
    case 'lop':
      return 'border-red-300 bg-red-50 text-red-900';
    case 'half_lop':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    case 'on_leave':
      return 'border-violet-300 bg-violet-50 text-violet-900';
    case 'holiday':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'present':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    case 'missed':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'off_day':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'future':
      return 'border-slate-200 bg-white text-slate-400';
    default:
      return 'border-transparent bg-transparent text-transparent';
  }
};

function AttendanceMonthHeader({
  monthLabel,
  calendarRefreshing,
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext
}: {
  monthLabel: string;
  calendarRefreshing: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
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
      <div className="space-y-2">
        <div className="flex items-center gap-3 rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-3 py-2">
          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous month"
            disabled={!canGoPrevious}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span aria-hidden="true">&lt;</span>
          </button>
          <strong className="min-w-[9rem] text-center text-sm font-semibold text-slate-900">
            {monthLabel}
          </strong>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next month"
            disabled={!canGoNext}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span aria-hidden="true">&gt;</span>
          </button>
        </div>
        {calendarRefreshing ? (
          <p className="text-right text-sm text-[color:var(--text-muted)]">Refreshing month...</p>
        ) : null}
      </div>
    </div>
  );
}

function AttendanceCalendarGrid({
  days,
  selectedDateKey,
  onSelectDate,
  dateDisplaySettings
}: {
  days: OverviewDay[];
  selectedDateKey: string | null;
  onSelectDate: (dateKey: string) => void;
  dateDisplaySettings: DateDisplaySettings;
}) {
  return (
    <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
      <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2">
        {days.map((day) => (
          <button
            key={day.key}
            type="button"
            onClick={() => {
              if (day.status !== 'empty') {
                onSelectDate(day.key);
              }
            }}
            disabled={day.status === 'empty' || day.isFuture}
            title={
              day.calendarDay?.celebrationEvents.length
                ? `Office event: ${day.calendarDay.celebrationEvents.map((event) => event.title).join(', ')}`
                : day.status === 'on_leave'
                ? `On leave${day.calendarDay?.leaveType ? ` (${day.calendarDay.leaveType})` : ''}`
                : day.calendarDay?.holidayName ?? undefined
            }
            className={`relative aspect-square rounded-[1.1rem] border text-sm font-semibold transition disabled:cursor-not-allowed ${getDayPalette(
              day.status
            )} ${day.key === selectedDateKey ? 'ring-2 ring-slate-900/10' : ''}`}
            aria-label={
              day.status === 'empty'
                ? 'Empty'
                : `${formatBusinessDate(day.key, dateDisplaySettings)} ${getStatusLabel(day.status)}${
                    day.calendarDay?.holidayName ? ` ${day.calendarDay.holidayName}` : ''
                  }${day.calendarDay?.celebrationEvents.length ? ` Office event: ${day.calendarDay.celebrationEvents.map((event) => event.title).join(', ')}` : ''}`
            }
          >
            {day.label}
            {day.calendarDay?.celebrationEvents.length ? <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-fuchsia-600 ring-2 ring-white" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap gap-3 text-xs font-medium text-[color:var(--text-muted)]">
        <span className="inline-flex items-center gap-2">
          <i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Present
        </span>
        <span className="inline-flex items-center gap-2">
          <i className="h-2.5 w-2.5 rounded-full bg-orange-400" />
          Late mark
        </span>
        <span className="inline-flex items-center gap-2">
          <i className="h-2.5 w-2.5 rounded-full bg-red-400" />
          LOP
        </span>
        <span className="inline-flex items-center gap-2">
          <i className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          Half-day LOP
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
        <span className="inline-flex items-center gap-2">
          <i className="h-2.5 w-2.5 rounded-full bg-fuchsia-600" />
          Office event
        </span>
      </div>
    </div>
  );
}

function AttendanceMonthStats({
  attendanceRate,
  presentCount,
  missedCount,
  offDayCount
}: Pick<
  AttendanceOverview,
  'attendanceRate' | 'presentCount' | 'missedCount' | 'offDayCount'
>) {
  return (
    <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5">
      <p className="section-label">Attendance</p>
      <div
        className="mx-auto mt-4 flex h-36 w-36 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(#0f766e 0deg ${String(attendanceRate * 3.6)}deg, #e2e8f0 ${String(
            attendanceRate * 3.6
          )}deg 360deg)`
        }}
      >
        <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white">
          <strong className="text-2xl font-semibold text-slate-900">{attendanceRate}%</strong>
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
          <p className="mt-2 text-xl font-semibold text-slate-900">{presentCount}</p>
        </div>
        <div className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
            Missed
          </p>
          <p className="mt-2 text-xl font-semibold text-slate-900">{missedCount}</p>
        </div>
        <div className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
            Holidays & off
          </p>
          <p className="mt-2 text-xl font-semibold text-slate-900">{offDayCount}</p>
        </div>
      </div>
    </div>
  );
}

type CorrectionBreakForm = {
  id: string | null;
  breakStartAt: string;
  breakEndAt: string;
};

type CorrectionFormState = {
  loginAt: string;
  logoutAt: string;
  breaks: CorrectionBreakForm[];
  employeeReason: string;
};

const createDefaultBreakRows = (
  session: AttendanceEntry['sessions'][number] | null
): CorrectionBreakForm[] => {
  const rows: CorrectionBreakForm[] =
    session?.breaks.map((attendanceBreak) => ({
      id: attendanceBreak.id,
      breakStartAt: formatDateTimeLocalInput(attendanceBreak.breakStartAt),
      breakEndAt: formatDateTimeLocalInput(attendanceBreak.breakEndAt)
    })) ?? [];

  while (rows.length < 2) {
    rows.push({
      id: null,
      breakStartAt: '',
      breakEndAt: ''
    });
  }

  return rows;
};

const getLatestCompletedBreakEnd = (
  session: AttendanceEntry['sessions'][number] | null
) => {
  const latestBreakEnd = session?.breaks.reduce<string | null>((latest, attendanceBreak) => {
    if (!attendanceBreak.breakEndAt) {
      return latest;
    }

    if (!latest || new Date(attendanceBreak.breakEndAt) > new Date(latest)) {
      return attendanceBreak.breakEndAt;
    }

    return latest;
  }, null);

  return latestBreakEnd ?? null;
};

function AttendanceCorrectionModal({
  open,
  employee,
  selectedDateKey,
  selectedEntry,
  timezone,
  dateDisplaySettings,
  pending,
  error,
  formState,
  latestBreakEndInput,
  onChange,
  onBreakChange,
  onAddBreak,
  onRemoveBreak,
  onSubmit,
  onCancel
}: {
  open: boolean;
  employee: AttendanceMonthSectionProps['data']['employee'];
  selectedDateKey: string | null;
  selectedEntry: AttendanceEntry | null;
  timezone: string;
  dateDisplaySettings: DateDisplaySettings;
  pending: boolean;
  error: string | null;
  formState: CorrectionFormState;
  latestBreakEndInput: string;
  onChange: <K extends keyof CorrectionFormState>(key: K, value: CorrectionFormState[K]) => void;
  onBreakChange: (index: number, patch: Partial<CorrectionBreakForm>) => void;
  onAddBreak: () => void;
  onRemoveBreak: (index: number) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { dateTimeHint } = useTenantDateTimeFormat();

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="section-label">Attendance correction</p>
            <h3 className="mt-2 text-xl font-semibold text-slate-900">
              Request full-day correction
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
          >
            Close
          </button>
        </div>

        <div className="mt-5 grid gap-3 rounded-[1.25rem] bg-[color:var(--surface-muted)] p-4 text-sm md:grid-cols-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
              Employee
            </p>
            <p className="mt-1 font-semibold text-slate-900">{employee.displayName}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
              Employee ID
            </p>
            <p className="mt-1 font-semibold text-slate-900">{employee.id}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
              Attendance date
            </p>
            <p className="mt-1 font-semibold text-slate-900">
              {formatBusinessDate(selectedDateKey, dateDisplaySettings)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-800">
            Login time
            <input
              type="datetime-local"
              value={formState.loginAt}
              onChange={(event) => {
                onChange('loginAt', event.target.value);
              }}
              className="mt-2 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
              placeholder={dateTimeHint}
              required
            />
            <DateInputAssist
              mode="datetime"
              value={formState.loginAt}
              settings={dateDisplaySettings}
              timezone={timezone}
            />
          </label>
          <label className="text-sm font-semibold text-slate-800">
            Logout time
            <input
              type="datetime-local"
              value={formState.logoutAt}
              onChange={(event) => {
                onChange('logoutAt', event.target.value);
              }}
              className="mt-2 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
              placeholder={dateTimeHint}
              required
            />
            <DateInputAssist
              mode="datetime"
              value={formState.logoutAt}
              settings={dateDisplaySettings}
              timezone={timezone}
            />
            {!formState.logoutAt && latestBreakEndInput ? (
              <button
                type="button"
                onClick={() => {
                  onChange('logoutAt', latestBreakEndInput);
                }}
                className="mt-2 text-xs font-semibold text-[color:var(--brand-strong)] transition hover:text-slate-900"
              >
                Use latest break end as logout
              </button>
            ) : null}
            {!formState.logoutAt ? (
              <p className="mt-2 text-xs leading-5 text-[color:var(--text-muted)]">
                Full-day correction needs the requested logout time. Enter it if checkout was not
                recorded.
              </p>
            ) : null}
          </label>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">Breaks</p>
            <button
              type="button"
              onClick={onAddBreak}
              className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-[color:var(--brand-strong)] transition hover:bg-[color:var(--surface-muted)]"
            >
              Add break
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {formState.breaks.map((attendanceBreak, index) => (
              <div
                key={`${attendanceBreak.id ?? 'new'}-${String(index)}`}
                className="grid gap-3 rounded-[1.1rem] border border-[color:var(--border)] p-3 md:grid-cols-[1fr_1fr_auto]"
              >
                <label className="text-sm font-semibold text-slate-800">
                  Break {index + 1} start
                  <input
                    type="datetime-local"
                    value={attendanceBreak.breakStartAt}
                    onChange={(event) => {
                      onBreakChange(index, { breakStartAt: event.target.value });
                    }}
                    className="mt-2 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
                    placeholder={dateTimeHint}
                  />
                  <DateInputAssist
                    mode="datetime"
                    value={attendanceBreak.breakStartAt}
                    settings={dateDisplaySettings}
                    timezone={timezone}
                  />
                </label>
                <label className="text-sm font-semibold text-slate-800">
                  Break {index + 1} end
                  <input
                    type="datetime-local"
                    value={attendanceBreak.breakEndAt}
                    onChange={(event) => {
                      onBreakChange(index, { breakEndAt: event.target.value });
                    }}
                    className="mt-2 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
                    placeholder={dateTimeHint}
                  />
                  <DateInputAssist
                    mode="datetime"
                    value={attendanceBreak.breakEndAt}
                    settings={dateDisplaySettings}
                    timezone={timezone}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveBreak(index);
                  }}
                  disabled={formState.breaks.length <= 1}
                  className="self-end rounded-2xl border border-rose-100 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>

        <label className="mt-5 block text-sm font-semibold text-slate-800">
          Reason for correction
          <textarea
            value={formState.employeeReason}
            onChange={(event) => {
              onChange('employeeReason', event.target.value);
            }}
            className="mt-2 min-h-28 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
            required
          />
        </label>

        {error ? <p className="feedback-error mt-4">{error}</p> : null}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-2xl border border-[color:var(--border)] px-5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={pending || !selectedEntry?.id}
            className="btn-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'Submitting...' : 'Submit request'}
          </button>
        </div>
      </div>
    </div>
  );
}

const getCorrectionStatusClassName = (status: CorrectionRequest['status']) => {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700';
    case 'rejected':
      return 'bg-rose-50 text-rose-700';
    default:
      return 'bg-amber-50 text-amber-700';
  }
};

const formatAuditDateTime = (
  value: string | null | undefined,
  settings?: DateDisplaySettings
) => (value ? formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', settings) : '--');

function CorrectionSnapshotPanel({
  title,
  snapshot,
  dateDisplaySettings
}: {
  title: string;
  snapshot: CorrectionSnapshot | null;
  dateDisplaySettings: DateDisplaySettings;
}) {
  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4">
      <p className="section-label">{title}</p>
      <div className="mt-4 space-y-3 text-sm">
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Login</span>
          <strong className="text-right text-slate-900">
            {formatAuditDateTime(snapshot?.loginAt, dateDisplaySettings)}
          </strong>
        </div>
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Logout</span>
          <strong className="text-right text-slate-900">
            {formatAuditDateTime(snapshot?.logoutAt, dateDisplaySettings)}
          </strong>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Breaks</p>
          {snapshot?.breaks.length ? (
            <div className="mt-2 space-y-2">
              {snapshot.breaks.map((attendanceBreak, index) => (
                <div
                  key={`${attendanceBreak.id ?? 'break'}-${String(index)}`}
                  className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                >
                  <p>Break {index + 1}: {formatAuditDateTime(attendanceBreak.breakStartAt, dateDisplaySettings)}</p>
                  <p>End: {formatAuditDateTime(attendanceBreak.breakEndAt, dateDisplaySettings)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[color:var(--text-muted)]">No breaks recorded.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function AttendanceCorrectionAuditModal({
  open,
  selectedDateKey,
  dateDisplaySettings,
  requests,
  selectedRequest,
  loading,
  error,
  onSelectRequest,
  onClose
}: {
  open: boolean;
  selectedDateKey: string | null;
  dateDisplaySettings: DateDisplaySettings;
  requests: CorrectionRequestDetail[];
  selectedRequest: CorrectionRequestDetail | null;
  loading: boolean;
  error: string | null;
  onSelectRequest: (request: CorrectionRequestDetail) => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="section-label">Correction audit</p>
            <h3 className="mt-2 text-xl font-semibold text-slate-900">
              {formatBusinessDate(selectedDateKey, dateDisplaySettings)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
          >
            Close
          </button>
        </div>

        {loading ? (
          <p className="mt-5 text-sm text-[color:var(--text-muted)]">Loading audit trail...</p>
        ) : null}
        {error ? <p className="feedback-error mt-4">{error}</p> : null}

        {!loading && requests.length > 0 ? (
          <div className="mt-5 grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <div className="space-y-2">
              {requests.map((request) => (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => {
                    onSelectRequest(request);
                  }}
                  className={`w-full rounded-[1rem] border p-3 text-left text-sm transition ${
                    selectedRequest?.id === request.id
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-[color:var(--border)] bg-white hover:bg-[color:var(--surface-muted)]'
                  }`}
                >
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${getCorrectionStatusClassName(
                      request.status
                    )}`}
                  >
                    {request.status}
                  </span>
                  <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                    Submitted {formatAuditDateTime(request.submittedAt, dateDisplaySettings)}
                  </p>
                </button>
              ))}
            </div>

            {selectedRequest ? (
              <div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <CorrectionSnapshotPanel
                    title="Existing attendance"
                    snapshot={selectedRequest.originalSnapshot}
                    dateDisplaySettings={dateDisplaySettings}
                  />
                  <CorrectionSnapshotPanel
                    title="Requested correction"
                    snapshot={selectedRequest.requestedSnapshot}
                    dateDisplaySettings={dateDisplaySettings}
                  />
                </div>
                {selectedRequest.finalSnapshot ? (
                  <div className="mt-4">
                    <CorrectionSnapshotPanel
                      title="Final approved attendance"
                      snapshot={selectedRequest.finalSnapshot}
                      dateDisplaySettings={dateDisplaySettings}
                    />
                  </div>
                ) : null}
                <div className="mt-4 grid gap-3 rounded-[1.25rem] bg-[color:var(--surface-muted)] p-4 text-sm">
                  <div>
                    <p className="section-label">Employee reason</p>
                    <p className="mt-2 leading-7 text-slate-900">{selectedRequest.employeeReason}</p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        HR decision
                      </p>
                      <p className="mt-1 font-semibold capitalize text-slate-900">
                        {selectedRequest.status}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        Decision date
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {formatAuditDateTime(
                          selectedRequest.approvedAt ?? selectedRequest.rejectedAt,
                          dateDisplaySettings
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        Reviewed by
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedRequest.approvedBy?.displayName ??
                          selectedRequest.rejectedBy?.displayName ??
                          '--'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        Submitted by
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedRequest.submittedBy?.displayName ?? '--'}
                      </p>
                    </div>
                  </div>
                  {selectedRequest.hrRemarks ? (
                    <div className="rounded-[1rem] bg-white p-3">
                      <p className="section-label">HR remarks</p>
                      <p className="mt-2 leading-7 text-slate-900">{selectedRequest.hrRemarks}</p>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {!loading && !error && requests.length === 0 ? (
          <p className="mt-5 rounded-[1rem] bg-[color:var(--surface-muted)] p-4 text-sm text-[color:var(--text-muted)]">
            No correction audit entries are available for this date.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function AttendanceSelectedDayPanel({
  selectedDateKey,
  selectedDay,
  selectedEntry,
  todayTimezone,
  employee,
  correctionRequests,
  dateDisplaySettings,
  onCorrectionCreated
}: {
  selectedDateKey: string | null;
  selectedDay: OverviewDay | null;
  selectedEntry: AttendanceEntry | null;
  todayTimezone: string;
  employee: AttendanceMonthSectionProps['data']['employee'];
  correctionRequests: CorrectionRequest[];
  dateDisplaySettings: DateDisplaySettings;
  onCorrectionCreated: (request: CorrectionRequest) => void;
}) {
  const selectedSession = selectedEntry?.sessions[0] ?? null;
  const timezone = selectedEntry?.timezone ?? todayTimezone;
  const latestBreakEndInput = formatDateTimeLocalInput(getLatestCompletedBreakEnd(selectedSession));
  const selectedSaturdayPattern = selectedEntry ? selectedEntry.schedule.saturdayPattern : null;
  const selectedSaturdayOccurrence =
    selectedEntry?.scheduleDay.weekday === 'saturday'
      ? selectedEntry.scheduleDay.occurrenceNumber
      : null;
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionPending, setCorrectionPending] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionSuccess, setCorrectionSuccess] = useState<string | null>(null);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditRequests, setAuditRequests] = useState<CorrectionRequestDetail[]>([]);
  const [selectedAuditRequest, setSelectedAuditRequest] = useState<CorrectionRequestDetail | null>(
    null
  );
  const [formState, setFormState] = useState<CorrectionFormState>(() => ({
    loginAt: formatDateTimeLocalInput(selectedSession?.loginAt ?? null),
    logoutAt: formatDateTimeLocalInput(selectedSession?.logoutAt ?? null),
    breaks: createDefaultBreakRows(selectedSession),
    employeeReason: ''
  }));
  const pendingCorrection = correctionRequests.find((request) => request.status === 'pending') ?? null;
  const latestCorrection = correctionRequests.length > 0 ? correctionRequests[0] : null;
  const correctionUnavailableMessage = !selectedSession
    ? 'Correction requires an existing attendance session.'
    : !selectedSession.logoutAt
      ? 'Correction can be requested after checkout is completed.'
      : null;

  const openCorrectionModal = () => {
    setCorrectionError(null);
    setCorrectionSuccess(null);
    setFormState({
      loginAt: formatDateTimeLocalInput(selectedSession?.loginAt ?? null),
      logoutAt: formatDateTimeLocalInput(selectedSession?.logoutAt ?? null),
      breaks: createDefaultBreakRows(selectedSession),
      employeeReason: ''
    });
    setCorrectionModalOpen(true);
  };

  const openAuditModal = async () => {
    if (!selectedDateKey) {
      return;
    }

    setAuditModalOpen(true);
    setAuditLoading(true);
    setAuditError(null);

    try {
      const response = await requestJson<{ correctionRequests: CorrectionRequestDetail[] }>(
        `/api/tenant/attendance/corrections/my?businessDateKey=${encodeURIComponent(
          selectedDateKey
        )}`
      );
      setAuditRequests(response.correctionRequests);
      setSelectedAuditRequest(response.correctionRequests[0] ?? null);
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'Unable to load audit trail.');
      setAuditRequests([]);
      setSelectedAuditRequest(null);
    } finally {
      setAuditLoading(false);
    }
  };

  const submitCorrectionRequest = async () => {
    setCorrectionError(null);
    setCorrectionSuccess(null);

    if (!selectedEntry?.id) {
      setCorrectionError('Correction requests require an existing attendance record.');
      return;
    }

    if (!formState.loginAt) {
      setCorrectionError('Login time is required for full-day correction.');
      return;
    }

    if (!formState.logoutAt) {
      setCorrectionError('Requested logout time is required for full-day correction.');
      return;
    }

    if (!formState.employeeReason.trim()) {
      setCorrectionError('Reason for correction is required.');
      return;
    }

    const breaks = formState.breaks
      .filter((attendanceBreak) => attendanceBreak.breakStartAt || attendanceBreak.breakEndAt)
      .map((attendanceBreak) => ({
        id: attendanceBreak.id,
        breakStartAt: parseDateTimeLocalInput(attendanceBreak.breakStartAt),
        breakEndAt: parseDateTimeLocalInput(attendanceBreak.breakEndAt)
      }));

    if (breaks.some((attendanceBreak) => !attendanceBreak.breakStartAt || !attendanceBreak.breakEndAt)) {
      setCorrectionError('Break rows must include both start and end time.');
      return;
    }

    setCorrectionPending(true);

    try {
      const response = await requestJson<{ correctionRequest: CorrectionRequest }>(
        '/api/tenant/attendance/corrections',
        {
          method: 'POST',
          body: JSON.stringify({
            attendanceDayId: selectedEntry.id,
            requestedSnapshot: {
              loginAt: parseDateTimeLocalInput(formState.loginAt),
              logoutAt: parseDateTimeLocalInput(formState.logoutAt),
              breaks
            },
            employeeReason: formState.employeeReason
          })
        }
      );

      onCorrectionCreated(response.correctionRequest);
      setCorrectionSuccess('Correction request submitted.');
      setCorrectionModalOpen(false);
    } catch (error) {
      setCorrectionError(
        error instanceof Error ? error.message : 'Unable to submit correction request.'
      );
    } finally {
      setCorrectionPending(false);
    }
  };

  return (
    <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="section-label">Selected date</p>
        <span className="rounded-full border border-[color:var(--border)] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
          {selectedDateKey ? formatBusinessDate(selectedDateKey, dateDisplaySettings) : '--'}
        </span>
      </div>
      <h3 className="mt-3 text-xl font-semibold text-slate-900">
        {selectedDay ? getStatusLabel(selectedDay.status) : 'No day selected'}
      </h3>
      {latestCorrection ? (
        <div className="mt-3 rounded-[1rem] border border-[color:var(--border)] bg-white p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${getCorrectionStatusClassName(
                latestCorrection.status
              )}`}
            >
              {latestCorrection.status}
            </span>
            <button
              type="button"
              onClick={() => {
                void openAuditModal();
              }}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--brand-strong)] transition hover:text-slate-900"
            >
              View audit log
            </button>
          </div>
          {latestCorrection.status === 'rejected' && latestCorrection.hrRemarks ? (
            <p className="mt-2 text-[color:var(--text-muted)]">
              Remarks: {latestCorrection.hrRemarks}
            </p>
          ) : null}
        </div>
      ) : null}
      {correctionSuccess ? <p className="feedback-success mt-3">{correctionSuccess}</p> : null}
      <div className="mt-4 grid gap-3">
        <div className="rounded-[1.2rem] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
            Login
          </p>
          <p className="mt-2 text-base font-semibold text-slate-900">
            {formatClock(selectedSession?.loginAt ?? null, timezone)}
          </p>
        </div>
        <div className="rounded-[1.2rem] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
            Logout
          </p>
          <p className="mt-2 text-base font-semibold text-slate-900">
            {formatClock(selectedSession?.logoutAt ?? null, timezone)}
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
            <div className="mt-3 space-y-2 text-sm leading-7 text-[color:var(--text-muted)]">
              {selectedSession.breaks.map((attendanceBreak, breakIndex) => (
                <div
                  key={attendanceBreak.id}
                  className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                >
                  <p>
                    Break {breakIndex + 1}:{' '}
                    {formatDateTime(attendanceBreak.breakStartAt, timezone, dateDisplaySettings)}
                  </p>
                  <p>
                    End:{' '}
                    {attendanceBreak.active
                      ? 'Active'
                      : formatDateTime(attendanceBreak.breakEndAt, timezone, dateDisplaySettings)}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {selectedSaturdayPattern ? (
          <div className="rounded-[1.2rem] bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
              Saturday pattern
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">
              {formatSaturdayPatternLabel(selectedSaturdayPattern)}
            </p>
            {selectedSaturdayOccurrence ? (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                {formatOccurrenceLabel(selectedSaturdayOccurrence)}
              </p>
            ) : null}
          </div>
        ) : null}
        {selectedEntry?.id ? (
          <div className="rounded-[1.2rem] bg-white p-4">
            {pendingCorrection ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-900">Correction request</span>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">
                  Pending
                </span>
              </div>
            ) : correctionUnavailableMessage ? (
              <div className="rounded-2xl bg-[color:var(--surface-muted)] px-4 py-3 text-sm font-semibold text-[color:var(--text-muted)]">
                {correctionUnavailableMessage}
              </div>
            ) : (
              <button
                type="button"
                onClick={openCorrectionModal}
                className="btn-accent w-full justify-center"
              >
                Request Correction
              </button>
            )}
            {correctionRequests.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  void openAuditModal();
                }}
                className="mt-3 w-full rounded-2xl border border-[color:var(--border)] px-4 py-2 text-sm font-semibold text-[color:var(--brand-strong)] transition hover:bg-[color:var(--surface-muted)]"
              >
                View Audit Log
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <AttendanceCorrectionModal
        open={correctionModalOpen}
        employee={employee}
        selectedDateKey={selectedDateKey}
        selectedEntry={selectedEntry}
        timezone={timezone}
        dateDisplaySettings={dateDisplaySettings}
        pending={correctionPending}
        error={correctionError}
        formState={formState}
        latestBreakEndInput={latestBreakEndInput}
        onChange={(key, value) => {
          setFormState((current) => ({
            ...current,
            [key]: value
          }));
        }}
        onBreakChange={(index, patch) => {
          setFormState((current) => ({
            ...current,
            breaks: current.breaks.map((attendanceBreak, currentIndex) =>
              currentIndex === index ? { ...attendanceBreak, ...patch } : attendanceBreak
            )
          }));
        }}
        onAddBreak={() => {
          setFormState((current) => ({
            ...current,
            breaks: [
              ...current.breaks,
              {
                id: null,
                breakStartAt: '',
                breakEndAt: ''
              }
            ]
          }));
        }}
        onRemoveBreak={(index) => {
          setFormState((current) => ({
            ...current,
            breaks: current.breaks.filter((_, currentIndex) => currentIndex !== index)
          }));
        }}
        onSubmit={() => {
          void submitCorrectionRequest();
        }}
        onCancel={() => {
          setCorrectionModalOpen(false);
        }}
      />
      <AttendanceCorrectionAuditModal
        open={auditModalOpen}
        selectedDateKey={selectedDateKey}
        dateDisplaySettings={dateDisplaySettings}
        requests={auditRequests}
        selectedRequest={selectedAuditRequest}
        loading={auditLoading}
        error={auditError}
        onSelectRequest={setSelectedAuditRequest}
        onClose={() => {
          setAuditModalOpen(false);
        }}
      />
    </div>
  );
}

export function EssAttendanceMonthSection({
  data,
  initialCalendarMonth
}: AttendanceMonthSectionProps) {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const [calendarMonth, setCalendarMonth] = useState(initialCalendarMonth);
  const [calendarRefreshing, setCalendarRefreshing] = useState(false);
  const [monthError, setMonthError] = useState<string | null>(null);
  const [localCorrectionRequests, setLocalCorrectionRequests] = useState<
    Partial<Record<string, CorrectionRequest[]>>
  >({});
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(parseBusinessDate(`${initialCalendarMonth.monthKey}-01`))
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(
    initialCalendarMonth.defaultSelectedDateKey
  );
  const { employee, today } = data;

  useEffect(() => {
    let cancelled = false;

    const loadCalendarMonth = async () => {
      const month = toMonthKey(selectedMonth);

      if (month === calendarMonth.monthKey) {
        return;
      }

      setCalendarRefreshing(true);

      try {
        const payload = await requestJson<{ calendarMonth: CalendarMonthData }>(
          `/api/tenant/attendance/calendar?month=${month}`
        );

        if (!cancelled) {
          setCalendarMonth(payload.calendarMonth);
          setMonthError(null);
        }
      } catch {
        if (!cancelled) {
          setMonthError('Unable to load calendar month.');
        }
      } finally {
        if (!cancelled) {
          setCalendarRefreshing(false);
        }
      }
    };

    void loadCalendarMonth();

    return () => {
      cancelled = true;
    };
  }, [calendarMonth.monthKey, selectedMonth]);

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

  const calendarDayMap = useMemo(
    () => new Map(calendarMonth.calendarDays.map((day) => [day.businessDateKey, day])),
    [calendarMonth.calendarDays]
  );

  const currentMonthCap = useMemo(
    () => startOfMonth(parseBusinessDate(`${data.currentMonthKey}-01`)),
    [data.currentMonthKey]
  );

  const earliestCalendarMonth = useMemo(
    () =>
      startOfMonth(
        parseBusinessDate(`${employee.joinDate?.slice(0, 7) ?? data.currentMonthKey}-01`)
      ),
    [data.currentMonthKey, employee.joinDate]
  );

  const attendanceOverview = useMemo<AttendanceOverview>(() => {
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
          key: `empty-${String(index)}`,
          label: '',
          status: 'empty',
          isFuture: false,
          entry: null,
          calendarDay: null
        });
        continue;
      }

      const key = getDayKey(day);
      const entry = attendanceMap.get(key) ?? null;
      const calendarDay = calendarDayMap.get(key) ?? null;
      const hasSessions = Boolean(entry?.sessions.length);
      const isFuture = key > todayKey;
      let status: OverviewStatus;

      if (calendarDay?.hasApprovedLeave && !hasSessions) {
        status = 'on_leave';
      } else if (calendarDay?.isHoliday) {
        status = hasSessions ? 'holiday_present' : 'holiday';
      } else if (calendarDay && !calendarDay.isWorkingDay && !hasSessions) {
        status = 'off_day';
      } else if (isFuture) {
        status = 'future';
      } else if (hasSessions && calendarDay?.isLateMarkPenalty) {
        status = calendarDay.lateMarkPenaltyMode === 'lop_half_day' ? 'half_lop' : 'lop';
      } else if (hasSessions && calendarDay?.isLateMark) {
        status = 'late_mark';
      } else if (hasSessions) {
        status = key === todayKey ? 'today' : 'present';
      } else {
        status = 'missed';
      }

      if (status === 'present' || status === 'today' || status === 'late_mark') {
        presentCount += 1;
        trackedWorkdays += 1;
      }

      if (status === 'missed' || status === 'lop' || status === 'half_lop') {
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
        isFuture,
        entry,
        calendarDay
      });
    }

    return {
      monthLabel: formatMonthLabel(monthStart),
      days,
      presentCount,
      missedCount,
      offDayCount,
      trackedWorkdays,
      attendanceRate:
        trackedWorkdays > 0 ? Math.round((presentCount / trackedWorkdays) * 100) : 0
    };
  }, [attendanceMap, calendarDayMap, currentMonthCap, selectedMonth, today.businessDateKey]);

  useEffect(() => {
    const selectedExists =
      selectedDateKey &&
      attendanceOverview.days.some((day) => day.key === selectedDateKey && day.status !== 'empty');

    if (selectedExists === true) {
      return;
    }

    const preferred =
      calendarMonth.defaultSelectedDateKey
        ? attendanceOverview.days.find(
            (day) => day.key === calendarMonth.defaultSelectedDateKey && day.status !== 'empty'
          ) ?? null
        : null;
    const fallbackPreferred =
      attendanceOverview.days.find((day) => day.status === 'today') ??
      attendanceOverview.days.find((day) => day.status === 'late_mark') ??
      attendanceOverview.days.find((day) => day.status === 'lop') ??
      attendanceOverview.days.find((day) => day.status === 'half_lop') ??
      attendanceOverview.days.find((day) => day.status === 'present') ??
      attendanceOverview.days.find((day) => day.status === 'missed') ??
      null;

    setSelectedDateKey(preferred?.key ?? fallbackPreferred?.key ?? null);
  }, [attendanceOverview.days, calendarMonth.defaultSelectedDateKey, selectedDateKey]);

  const selectedDay =
    attendanceOverview.days.find((day) => day.key === selectedDateKey) ?? null;
  const selectedEntry = selectedDay?.entry ?? null;
  const selectedCorrectionRequests =
    (selectedDateKey ? localCorrectionRequests[selectedDateKey] : undefined) ??
    selectedEntry?.correctionRequests ??
    [];

  return (
    <section className="surface-card p-6">
      <AttendanceMonthHeader
        monthLabel={attendanceOverview.monthLabel}
        calendarRefreshing={calendarRefreshing}
        canGoPrevious={
          !calendarRefreshing && toMonthKey(selectedMonth) > toMonthKey(earliestCalendarMonth)
        }
        canGoNext={
          !calendarRefreshing && toMonthKey(selectedMonth) < toMonthKey(currentMonthCap)
        }
        onPrevious={() =>
          {
            setSelectedMonth(
              (current) =>
                new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1, 12))
            );
          }
        }
        onNext={() =>
          {
            setSelectedMonth(
              (current) =>
                new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1, 12))
            );
          }
        }
      />

      {monthError ? <p className="feedback-error mt-4">{monthError}</p> : null}

      <div
        className={`mt-6 grid gap-6 transition-opacity xl:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.8fr)_minmax(16rem,0.9fr)] ${
          calendarRefreshing ? 'opacity-70' : 'opacity-100'
        }`}
      >
        <AttendanceCalendarGrid
          days={attendanceOverview.days}
          selectedDateKey={selectedDateKey}
          onSelectDate={setSelectedDateKey}
          dateDisplaySettings={dateDisplaySettings}
        />
        <AttendanceMonthStats
          attendanceRate={attendanceOverview.attendanceRate}
          presentCount={attendanceOverview.presentCount}
          missedCount={attendanceOverview.missedCount}
          offDayCount={attendanceOverview.offDayCount}
        />
        <AttendanceSelectedDayPanel
          selectedDateKey={selectedDateKey}
          selectedDay={selectedDay}
          selectedEntry={selectedEntry}
          todayTimezone={today.timezone}
          employee={employee}
          correctionRequests={selectedCorrectionRequests}
          dateDisplaySettings={dateDisplaySettings}
          onCorrectionCreated={(request) => {
            setLocalCorrectionRequests((current) => {
              const existingRequests =
                current[request.businessDateKey] ??
                attendanceMap.get(request.businessDateKey)?.correctionRequests ??
                [];

              return {
                ...current,
                [request.businessDateKey]: [request, ...existingRequests]
              };
            });
          }}
        />
      </div>
    </section>
  );
}
