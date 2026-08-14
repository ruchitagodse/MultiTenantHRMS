import type { BirthdayFilters } from './birthday-types';

export function BirthdayFilters({ filters, values, pending, onChange, onApply, onReset }: { filters: BirthdayFilters; values: { search: string; departmentId: string; office: string; jobTitle: string }; pending: boolean; onChange: (field: 'search' | 'departmentId' | 'office' | 'jobTitle', value: string) => void; onApply: () => void; onReset: () => void }) {
  return (
    <div className="filter-bar">
      <label className="grid min-w-[16rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Search<input value={values.search} disabled={pending} onChange={(event) => { onChange('search', event.target.value); }} placeholder="Name, code, department, job title" className="control-input normal-case tracking-normal" /></label>
      <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Department<select value={values.departmentId} disabled={pending} onChange={(event) => { onChange('departmentId', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All departments</option>{filters.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
      <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Office<select value={values.office} disabled={pending} onChange={(event) => { onChange('office', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All offices</option>{filters.offices.map((office) => <option key={office} value={office}>{office}</option>)}</select></label>
      <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">Job title<select value={values.jobTitle} disabled={pending} onChange={(event) => { onChange('jobTitle', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All job titles</option>{filters.jobTitles.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
      <div className="flex items-end justify-start gap-2 lg:col-span-4 lg:justify-end"><button type="button" className="btn-primary" disabled={pending} onClick={onApply}>Apply filters</button><button type="button" className="btn-secondary" disabled={pending} onClick={onReset}>Reset</button></div>
    </div>
  );
}
