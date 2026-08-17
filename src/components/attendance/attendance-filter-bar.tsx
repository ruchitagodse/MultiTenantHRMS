'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import type { DateDisplaySettings } from '@/shared/config/date-display';

type AttendanceFilterValues = {
  search: string;
  department: string;
  attendanceState: string;
  workMode: string;
  fromDate: string;
  toDate: string;
};

type AttendanceFilterOptions = {
  departments: string[];
  attendanceStates: string[];
  workModes: string[];
};

type AttendanceFilterBarProps = {
  values: AttendanceFilterValues;
  options: AttendanceFilterOptions;
  pending: boolean;
  error: string | null;
  dateDisplaySettings: DateDisplaySettings;
  onChange: (field: keyof AttendanceFilterValues, value: string) => void;
  onApply: () => void;
  onReset: () => void;
};

const statusLabel = (state: string) => ({
  present: 'Present',
  full_day: 'Full day',
  half_day: 'Half day',
  short_day: 'Short day',
  logged_in: 'Loggedin',
  on_leave: 'On leave',
  holiday: 'Holiday',
  off_day: 'Off day',
  missed: 'Missed',
  attendance_not_marked: 'Attendance not marked'
}[state] ?? 'Attendance status');

const workModeLabel = (workMode: string) => workMode === 'wfo' ? 'Office' : workMode === 'wfh' ? 'Work from home' : 'Not selected';

export function AttendanceFilterBar({
  values,
  options,
  pending,
  error,
  dateDisplaySettings,
  onChange,
  onApply,
  onReset
}: AttendanceFilterBarProps) {
  const field = (name: keyof AttendanceFilterValues) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    onChange(name, event.target.value);
  };

  return (
    <>
      <div className="grid items-start gap-3 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Search<input aria-label="Search employees" disabled={pending} value={values.search} onChange={field('search')} placeholder="Search employees" className="control-input min-w-0" /></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Department<select aria-label="Department" disabled={pending} value={values.department} onChange={field('department')} className="control-input min-w-0"><option value="">All departments</option>{options.departments.map((department) => <option key={department} value={department}>{department}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Status<select aria-label="Attendance status" disabled={pending} value={values.attendanceState} onChange={field('attendanceState')} className="control-input min-w-0"><option value="">All statuses</option>{options.attendanceStates.map((state) => <option key={state} value={state}>{statusLabel(state)}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Work mode<select aria-label="Work mode" disabled={pending} value={values.workMode} onChange={field('workMode')} className="control-input min-w-0"><option value="">All work modes</option>{options.workModes.map((workMode) => <option key={workMode} value={workMode}>{workModeLabel(workMode)}</option>)}</select></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">From date<FormattedDateInput value={values.fromDate} disabled={pending} onChange={field('fromDate')} className="control-input min-w-0" aria-label="From date" settings={dateDisplaySettings} /></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">To date<FormattedDateInput value={values.toDate} disabled={pending} onChange={field('toDate')} className="control-input min-w-0" aria-label="To date" settings={dateDisplaySettings} /></label>
        <div className="flex items-end justify-start gap-2 lg:col-span-3 lg:justify-end"><button type="button" onClick={onApply} disabled={pending} className="btn-primary disabled:cursor-not-allowed disabled:opacity-60">{pending ? 'Applying filters...' : 'Apply filters'}</button><button type="button" onClick={onReset} disabled={pending} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-60">{pending ? 'Resetting...' : 'Reset'}</button></div>
      </div>
      {error ? <div className="feedback-error mt-4">{error}</div> : null}
    </>
  );
}
