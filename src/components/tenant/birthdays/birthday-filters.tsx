import type { BirthdayFilters } from './birthday-types';

export function BirthdayFilters({ filters, values, pending, onChange, onApply, onReset, compact = false }: { filters: BirthdayFilters; values: { search: string; departmentId: string; office: string; jobTitle: string }; pending: boolean; onChange: (field: 'search' | 'departmentId' | 'office' | 'jobTitle', value: string) => void; onApply: () => void; onReset: () => void; compact?: boolean }) {
  const labelClassName = compact ? 'min-w-0' : 'grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]';
  const labelTextClassName = compact ? 'sr-only' : '';

  return (
    <div className={compact ? 'grid gap-3 xl:grid-cols-[minmax(18rem,1.8fr)_repeat(3,minmax(10rem,0.6fr))_auto]' : 'filter-bar'}>
      <label className={compact ? 'min-w-0 xl:col-span-1' : 'grid min-w-[16rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]'}><span className={labelTextClassName}>Search</span><input value={values.search} disabled={pending} onChange={(event) => { onChange('search', event.target.value); }} placeholder={compact ? 'Search by employee, code, department, or job title' : 'Name, code, department, job title'} className="control-input normal-case tracking-normal" /></label>
      <label className={labelClassName}><span className={labelTextClassName}>Department</span><select value={values.departmentId} disabled={pending} onChange={(event) => { onChange('departmentId', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All departments</option>{filters.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
      <label className={labelClassName}><span className={labelTextClassName}>Office</span><select value={values.office} disabled={pending} onChange={(event) => { onChange('office', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All offices</option>{filters.offices.map((office) => <option key={office} value={office}>{office}</option>)}</select></label>
      <label className={labelClassName}><span className={labelTextClassName}>Job title</span><select value={values.jobTitle} disabled={pending} onChange={(event) => { onChange('jobTitle', event.target.value); }} className="control-input normal-case tracking-normal"><option value="">All job titles</option>{filters.jobTitles.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
      <div className={compact ? 'flex items-center gap-2' : 'flex items-end justify-start gap-2 lg:col-span-4 lg:justify-end'}><button type="button" className={compact ? 'btn-secondary whitespace-nowrap' : 'btn-primary'} disabled={pending} onClick={onApply}>{compact ? 'Apply' : 'Apply filters'}</button><button type="button" className="btn-secondary" disabled={pending} onClick={onReset}>Reset</button></div>
    </div>
  );
}
