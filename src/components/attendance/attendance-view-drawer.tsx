'use client';

import { formatDisplayDate, type DateDisplaySettings } from '@/shared/config/date-display';
import { useEffect } from 'react';
import Link from 'next/link';

type AttendanceViewDrawerProps = {
  open: boolean;
  pending: boolean;
  error: string | null;
  detailData: {
    employee: {
      displayName: string;
      designation: string | null;
      departmentName: string | null;
      office: string | null;
    };
    days: Array<{
      businessDateKey: string | null;
      timezone: string;
      label: string;
      totalWorkedLabel: string;
      totalBreakLabel: string;
      sessions: Array<{
        loginAt: string | null;
        lateLoginReason?: string | null;
        logoutAt: string | null;
        workedLabel: string;
        breakLabel: string;
        active: boolean;
        breaks: Array<{
          breakStartAt: string | null;
          breakEndAt: string | null;
          sourceLabel: string;
          active: boolean;
        }>;
      }>;
    }>;
  } | null;
  report: {
    employeeId: string;
    displayName: string;
    employeeCode: string | null;
    businessDateKey: string;
    reportCode: string;
    attendanceLabel: string;
    workMode: string | null;
    timezone: string;
    totalWorkedLabel: string;
    totalBreakLabel: string;
  } | null;
  dateDisplaySettings: DateDisplaySettings;
  onClose: () => void;
  onEdit: () => void;
};

const formatTime = (value: string | null, timezone: string) => {
  if (!value) return '--';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '--'
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: timezone });
};

const formatWorkMode = (value: string | null) => {
  if (value === 'wfo') return 'Office';
  if (value === 'wfh') return 'Work from home';
  return 'Not selected';
};

type ActivityEvent = {
  key: string;
  time: string | null;
  title: string;
  detail: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
};

const getActivityEvents = (day: NonNullable<AttendanceViewDrawerProps['detailData']>['days'][number]) => {
  const events: ActivityEvent[] = [];

  day.sessions.forEach((session, sessionIndex) => {
    if (session.loginAt) {
      events.push({ key: `session-${sessionIndex}-login`, time: session.loginAt, title: `Clock in · Session ${sessionIndex + 1}`, detail: session.lateLoginReason ? `Late-login reason: ${session.lateLoginReason}` : 'Attendance session started', tone: 'success' });
    }
    session.breaks.forEach((breakRecord, breakIndex) => {
      if (breakRecord.breakStartAt) {
        events.push({ key: `session-${sessionIndex}-break-${breakIndex}-start`, time: breakRecord.breakStartAt, title: `Break started · ${breakRecord.sourceLabel}`, detail: breakRecord.active ? 'Break is currently active' : 'Break interval started', tone: 'warning' });
      }
      if (breakRecord.breakEndAt) {
        events.push({ key: `session-${sessionIndex}-break-${breakIndex}-end`, time: breakRecord.breakEndAt, title: 'Break ended', detail: 'Active work resumed', tone: 'neutral' });
      }
    });
    events.push({ key: `session-${sessionIndex}-logout`, time: session.logoutAt, title: session.logoutAt ? `Clock out · Session ${sessionIndex + 1}` : `Session ${sessionIndex + 1} in progress`, detail: session.logoutAt ? `Worked ${session.workedLabel}` : 'No clock-out recorded yet', tone: session.logoutAt ? 'danger' : 'success' });
  });

  return events.sort((left, right) => {
    if (!left.time) return 1;
    if (!right.time) return -1;
    return new Date(left.time).getTime() - new Date(right.time).getTime();
  });
};

const activityToneClass: Record<ActivityEvent['tone'], string> = {
  success: 'bg-emerald-500 ring-emerald-100',
  warning: 'bg-amber-500 ring-amber-100',
  danger: 'bg-rose-500 ring-rose-100',
  neutral: 'bg-slate-400 ring-slate-100'
};

const profileLinkIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
    <path d="M11 3h6v6M17 3l-8 8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M15 11v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export function AttendanceViewDrawer({
  open,
  pending,
  error,
  detailData,
  report,
  dateDisplaySettings,
  onClose,
  onEdit
}: AttendanceViewDrawerProps) {
  useEffect(() => {
    if (!open || pending) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, open, pending]);

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Close attendance view drawer"
        className="app-drawer-backdrop"
        onClick={onClose}
      />
      <aside className="app-drawer-panel" aria-label="Attendance view drawer">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="section-label">Attendance view</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {detailData && report ? (
                <Link
                  href={`/app/employees/${report.employeeId}`}
                  className="inline-flex flex-wrap items-center gap-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)]"
                  aria-label={`Open ${detailData.employee.displayName} employee profile`}
                  title="Open employee profile"
                >
                  {detailData.employee.displayName}
                  <span className="inline-flex items-center text-[color:var(--text-muted)]" aria-hidden="true">
                    {profileLinkIcon}
                  </span>
                </Link>
              ) : 'Loading attendance'}
            </h2>
            {detailData ? (
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                {detailData.employee.designation ?? 'Designation not set'} |{' '}
                {detailData.employee.departmentName ?? 'Department not linked'} |{' '}
                {detailData.employee.office ?? 'Office not linked'}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onEdit} className="btn-primary" disabled={pending || !detailData}>
              Edit attendance
            </button>
            <button type="button" onClick={onClose} className="btn-secondary" disabled={pending}>
              Close
            </button>
          </div>
        </div>

        {error ? <div className="feedback-error mt-6">{error}</div> : null}
        {pending ? (
          <div className="mt-6 flex items-center gap-3 text-sm text-[color:var(--text-muted)]" role="status">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--border)] border-t-[color:var(--brand)]" aria-hidden="true" />
            Loading attendance details...
          </div>
        ) : detailData ? (
          <div className="mt-6 space-y-5">
            {report ? (
              <section className="surface-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
                <div><p className="section-label">Employee code</p><p className="mt-2 font-semibold text-slate-900">{report.employeeCode ?? 'Code not set'}</p></div>
                <div><p className="section-label">Date</p><p className="mt-2 font-semibold text-slate-900">{formatDisplayDate(report.businessDateKey, '--', dateDisplaySettings)}</p></div>
                <div><p className="section-label">Day status</p><p className="mt-2 font-semibold text-slate-900">{report.reportCode} · {report.attendanceLabel}</p></div>
                <div><p className="section-label">Work mode</p><p className="mt-2 font-semibold text-slate-900">{formatWorkMode(report.workMode)}</p></div>
                <div><p className="section-label">Worked</p><p className="mt-2 font-semibold text-slate-900">{report.totalWorkedLabel}</p></div>
                <div><p className="section-label">Breaks · timezone</p><p className="mt-2 font-semibold text-slate-900">{report.totalBreakLabel} · {report.timezone}</p></div>
              </section>
            ) : null}
            {detailData.days.length === 0 ? (
              <div className="surface-muted rounded-[var(--radius-xl)] p-5 text-sm text-[color:var(--text-muted)]">
                No attendance sessions were found for the selected period.
              </div>
            ) : detailData.days.map((day) => (
              <section key={day.businessDateKey ?? day.label} className="surface-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="section-label">
                      {day.businessDateKey
                        ? formatDisplayDate(day.businessDateKey, 'Attendance day', dateDisplaySettings)
                        : 'Attendance day'}
                    </p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900">{day.label}</h3>
                  </div>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Worked {day.totalWorkedLabel} | Breaks {day.totalBreakLabel}
                  </p>
                </div>

                {day.sessions.length === 0 ? (
                  <p className="mt-5 rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4 text-sm text-[color:var(--text-muted)]">
                    No sessions recorded for this day.
                  </p>
                ) : (
                  <div className="relative mt-5 space-y-5 pl-8 before:absolute before:bottom-2 before:left-[0.55rem] before:top-2 before:w-px before:bg-[color:var(--border)]">
                    {getActivityEvents(day).map((event) => (
                      <div key={event.key} className="relative">
                        <span className={`absolute -left-8 top-1 h-5 w-5 rounded-full ring-4 ${activityToneClass[event.tone]}`} aria-hidden="true" />
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <time className="min-w-[5.5rem] text-xs font-semibold text-[color:var(--text-muted)]">{formatTime(event.time, day.timezone)}</time>
                          <p className="font-semibold text-slate-900">{event.title}</p>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[color:var(--text-muted)]">{event.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-4 text-xs text-[color:var(--text-muted)]">Timezone: {day.timezone}</p>
              </section>
            ))}
          </div>
        ) : null}
      </aside>
    </>
  );
}
