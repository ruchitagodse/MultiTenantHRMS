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

const formatTimeZoneDateTime = (value: string | null, timeZone: string) => {
  if (!value) {
    return '--';
  }

  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(value));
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

export function TenantAttendanceWorkspace({ data }: TenantAttendanceWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [showHelp, setShowHelp] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPending, setDetailPending] = useState(false);
  const [savePendingId, setSavePendingId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AttendanceDetailResponse | null>(null);
  const [sessionEdits, setSessionEdits] = useState<Record<string, SessionEditState>>({});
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

  const downloadCsv = () => {
    const header = [
      'Employee code',
      'Employee',
      'Designation',
      'Department',
      'Office',
      'Schedule',
      'Schedule source',
      'Timezone',
      'Attendance',
      'Business date',
      'Login',
      'Logout',
      'Worked',
      'Breaks'
    ];

    const rows = visibleReports.map((report) =>
      [
        report.employeeCode,
        report.displayName,
        report.designation,
        report.departmentName,
        report.office,
        report.scheduleName,
        report.scheduleSourceLabel,
        report.timezone,
        report.attendanceLabel,
        report.businessDateKey,
        report.loginTimeLabel,
        report.logoutTimeLabel,
        report.totalWorkedLabel,
        report.totalBreakLabel
      ]
        .map((value) => toCsvValue(value))
        .join(',')
    );

    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'tenant-attendance.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openDetail = async (report: AttendanceReport) => {
    setDetailOpen(true);
    setDetailPending(true);
    setDetailError(null);

    try {
      const params = new URLSearchParams();
      params.set('fromDate', data.filters.fromDateKey);
      params.set('toDate', data.filters.toDateKey);

      const detail = await requestJson<AttendanceDetailResponse>(
        `/api/tenant/attendance/${report.employeeId}?${params.toString()}`
      );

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
    } catch (error) {
      setDetailError(
        error instanceof Error ? error.message : 'Unable to load attendance detail'
      );
    } finally {
      setDetailPending(false);
    }
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setDetailPending(false);
    setSavePendingId(null);
    setDetailError(null);
    setDetailData(null);
    setSessionEdits({});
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
        await openDetail({ employeeId: detailData.employee.id } as AttendanceReport);
      }
      router.refresh();
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'Unable to save attendance correction');
    } finally {
      setSavePendingId(null);
    }
  };

  const getStatusPillClass = (report: AttendanceReport) => {
    if (report.attendanceState === 'completed') {
      return 'status-pill-success';
    }

    if (report.attendanceState === 'not_marked') {
      return 'status-pill-warning';
    }

    return 'status-pill-brand';
  };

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
          label="Attendance master"
          title="Attendance master"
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
                onClick={downloadCsv}
                disabled={visibleReports.length === 0}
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
              Attendance is resolved employee by employee using each employee’s active
              work schedule, timezone, and business date. HR can open a record, review
              the full day detail, and correct login or logout timestamps when an employee
              raises a valid attendance request.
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
              placeholder="Search employee"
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
              <option value="">All Departments</option>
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
              <option value="">All States</option>
              {filterOptions.attendanceStates.map((state) => (
                <option key={state} value={state}>
                  {state.replaceAll('_', ' ')}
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
            <span>Employee Name</span>
            <span>Department</span>
            <span>Business Date</span>
            <span>Login</span>
            <span>Logout</span>
            <span>Attendance</span>
            <span>Open</span>
          </div>

            {visibleReports.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No attendance records match the current filters.
              </div>
            ) : (
              visibleReports.map((report) => (
                <div
                  key={report.employeeId}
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
                    <button
                      type="button"
                      onClick={() => openDetail(report)}
                      className="btn-secondary !rounded-full !px-3 !py-2"
                      aria-label={`Open attendance detail for ${report.displayName}`}
                    >
                      {eyeIcon}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>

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
              <div className="mt-6 text-sm text-[color:var(--text-muted)]">Loading attendance detail...</div>
            ) : detailData ? (
              <div className="mt-6 space-y-6">
                {detailData.days.length === 0 ? (
                  <div className="surface-muted rounded-[var(--radius-xl)] p-5 text-sm text-[color:var(--text-muted)]">
                    No attendance sessions were found in the selected period.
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
                          <div className="surface-muted rounded-[var(--radius-xl)] p-4 text-sm text-[color:var(--text-muted)]">
                            No sessions recorded for this attendance day.
                          </div>
                        ) : (
                          day.sessions.map((session) => (
                            <div key={session.id} className="rounded-[1.25rem] border border-[color:var(--border)] p-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-slate-900">Session detail</p>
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
                                  {savePendingId === session.id ? 'Saving...' : 'Save correction'}
                                </button>
                              </div>

                              {session.breaks.length > 0 ? (
                                <div className="mt-4 space-y-2 rounded-[1rem] bg-[color:var(--surface-muted)] p-4">
                                  {session.breaks.map((attendanceBreak, index) => (
                                    <p key={attendanceBreak.id} className="text-sm text-[color:var(--text-muted)]">
                                      Break {index + 1}: {formatTimeZoneDateTime(attendanceBreak.breakStartAt, day.timezone)} to{' '}
                                      {attendanceBreak.breakEndAt
                                        ? formatTimeZoneDateTime(attendanceBreak.breakEndAt, day.timezone)
                                        : 'Active'}
                                    </p>
                                  ))}
                                </div>
                              ) : null}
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
