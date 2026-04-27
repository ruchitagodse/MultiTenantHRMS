'use client';

import { useMemo, useState } from 'react';
import {
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { getManagerTeamAttendanceSummary } from '@/modules/attendance';

type TeamAttendanceBoardProps = {
  data: NonNullable<Awaited<ReturnType<typeof getManagerTeamAttendanceSummary>>>;
};

export function TeamAttendanceBoard({ data }: TeamAttendanceBoardProps) {
  const [filters, setFilters] = useState({
    search: '',
    attendanceState: '',
    fromDate: data.reports[0]?.businessDateKey ?? '',
    toDate: data.reports[0]?.businessDateKey ?? ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    attendanceState: '',
    fromDate: data.reports[0]?.businessDateKey ?? '',
    toDate: data.reports[0]?.businessDateKey ?? ''
  });

  const getStatusPillClass = (
    state: TeamAttendanceBoardProps['data']['reports'][number]['attendanceState']
  ) => {
    if (state === 'completed') {
      return 'status-pill-success';
    }

    if (state === 'not_marked') {
      return 'status-pill-warning';
    }

    return 'status-pill-brand';
  };

  const attendanceStates = useMemo(
    () => Array.from(new Set(data.reports.map((report) => report.attendanceState))),
    [data.reports]
  );

  const visibleReports = useMemo(() => {
    const searchTerm = appliedFilters.search.trim().toLowerCase();

    return data.reports.filter((report) => {
      const matchesSearch =
        !searchTerm ||
        report.displayName.toLowerCase().includes(searchTerm) ||
        (report.designation ?? '').toLowerCase().includes(searchTerm) ||
        (report.office ?? '').toLowerCase().includes(searchTerm) ||
        report.scheduleName.toLowerCase().includes(searchTerm);

      const matchesAttendanceState =
        !appliedFilters.attendanceState ||
        report.attendanceState === appliedFilters.attendanceState;

      const matchesFromDate =
        !appliedFilters.fromDate || report.businessDateKey >= appliedFilters.fromDate;

      const matchesToDate =
        !appliedFilters.toDate || report.businessDateKey <= appliedFilters.toDate;

      return matchesSearch && matchesAttendanceState && matchesFromDate && matchesToDate;
    });
  }, [appliedFilters, data.reports]);

  const applyFilters = () => {
    setAppliedFilters({
      search: filters.search,
      attendanceState: filters.attendanceState,
      fromDate: filters.fromDate,
      toDate: filters.toDate
    });
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      attendanceState: '',
      fromDate: data.reports[0]?.businessDateKey ?? '',
      toDate: data.reports[0]?.businessDateKey ?? ''
    });
    setAppliedFilters({
      search: '',
      attendanceState: '',
      fromDate: data.reports[0]?.businessDateKey ?? '',
      toDate: data.reports[0]?.businessDateKey ?? ''
    });
  };

  const downloadCsv = () => {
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

    const rows = visibleReports.map((report) =>
      [
        report.displayName,
        report.designation,
        report.office,
        report.businessDateKey,
        report.scheduleName,
        report.timezone,
        report.totalWorkedLabel,
        report.attendanceLabel
      ]
        .map((value) => `"${(value ?? '').replaceAll('"', '""')}"`)
        .join(',')
    );

    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'team-attendance.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Direct reports"
          value={data.summary.directReportsCount}
          hint="Current active direct reports in ESS scope."
          tone="brand"
        />
        <StatCard
          label="Marked today"
          value={data.summary.markedCount}
          hint="Employees who have at least one attendance session for today."
          tone="success"
        />
        <StatCard
          label="Active now"
          value={data.summary.activeCount}
          hint="Employees currently checked in or on a break."
          tone="brand"
        />
        <StatCard
          label="Pending"
          value={data.summary.pendingCount}
          hint="Direct reports without attendance marked yet today."
          tone="warning"
        />
      </div>

      <SectionCard
        title="Team attendance"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
              Refresh
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={downloadCsv}
              disabled={visibleReports.length === 0}
            >
              Export
            </button>
          </div>
        }
      >
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(13rem,0.8fr)_minmax(13rem,0.8fr)_minmax(13rem,0.8fr)]">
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
            {attendanceStates.map((state) => (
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
            className="control-input"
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
            className="control-input"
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

        <div className="table-shell">
          <div className="table-grid-header lg:grid-cols-[1.5fr_1fr_0.95fr_1.1fr_1fr_0.9fr]">
            <span>Employee Name</span>
            <span>Office</span>
            <span>Business Date</span>
            <span>Schedule</span>
            <span>Worked</span>
            <span>Attendance</span>
          </div>

          {visibleReports.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No direct-report attendance records match the current filters.
            </div>
          ) : (
            visibleReports.map((report) => (
              <div
                key={report.employeeId}
                className="table-grid-row lg:grid-cols-[1.5fr_1fr_0.95fr_1.1fr_1fr_0.9fr]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{report.displayName}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {report.designation ?? 'Designation not set'}
                  </p>
                </div>
                <p className="text-sm text-slate-700">{report.office ?? 'Not linked'}</p>
                <p className="text-sm text-slate-700">{report.businessDateKey}</p>
                <div className="min-w-0">
                  <p className="text-sm text-slate-700">{report.scheduleName}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">{report.timezone}</p>
                </div>
                <p className="text-sm text-slate-700">{report.totalWorkedLabel}</p>
                <div>
                  <span className={getStatusPillClass(report.attendanceState)}>
                    {report.attendanceLabel}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}
