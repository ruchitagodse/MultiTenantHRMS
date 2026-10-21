'use client';

import type { ChangeEvent } from 'react';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { FormLabel, InfoPopover } from '@/components/ui/workspace-primitives';
import type { AllTaskDateFilterType } from '@/hooks/use-all-task-filters';

type Option = { value: string; label: string; secondaryLabel?: string };

export type AllTasksFiltersProps = {
  taskSearch: string;
  onTaskSearchChange: (value: string) => void;
  clientFilter: string[];
  onClientFilterChange: (values: string[]) => void;
  projectFilter: string[];
  onProjectFilterChange: (values: string[]) => void;
  categoryFilter: string[];
  onCategoryFilterChange: (values: string[]) => void;
  assigneeFilter: string[];
  onAssigneeFilterChange: (values: string[]) => void;
  dateFilterType: AllTaskDateFilterType;
  onDateFilterTypeChange: (value: AllTaskDateFilterType) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  clientOptions: Option[];
  projectOptions: Option[];
  categoryOptions: Option[];
  employeeOptions: Option[];
  pageSize: number;
  onPageSizeChange: (value: number) => void;
  pending: boolean;
  exportPending: boolean;
  onExport: () => void;
  onApply: () => void;
  onReset: () => void;
};

export function AllTasksFilters({
  taskSearch,
  onTaskSearchChange,
  clientFilter,
  onClientFilterChange,
  projectFilter,
  onProjectFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  assigneeFilter,
  onAssigneeFilterChange,
  dateFilterType,
  onDateFilterTypeChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  clientOptions,
  projectOptions,
  categoryOptions,
  employeeOptions,
  pageSize,
  onPageSizeChange,
  pending,
  exportPending,
  onExport,
  onApply,
  onReset
}: AllTasksFiltersProps) {
  const updateDateFrom = (event: ChangeEvent<HTMLInputElement>) => {
    const nextDate = event.target.value;
    onDateFromChange(nextDate);
    if (!nextDate) onDateToChange('');
  };

  return (
    <div className="mt-6 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          <span>Task title</span>
          <input type="search" value={taskSearch} onChange={(event) => { onTaskSearchChange(event.target.value); }} placeholder="Search by task title" aria-label="Search tasks by title" className="control-input min-h-12 normal-case tracking-normal" />
        </label>
        <FilterDropdown label="Client" placeholder="Select clients" selectedValues={clientFilter} onChange={onClientFilterChange} options={clientOptions} />
        <FilterDropdown label="Project" placeholder="Select projects" selectedValues={projectFilter} onChange={onProjectFilterChange} options={projectOptions} />
        <FilterDropdown label="Category" placeholder="Select categories" selectedValues={categoryFilter} onChange={onCategoryFilterChange} options={categoryOptions} />
        <FilterDropdown
          label={dateFilterType === 'work_log' ? 'Logged by employee' : 'Assigned employee'}
          placeholder={dateFilterType === 'work_log' ? 'All log employees' : 'All assigned employees'}
          selectedValues={assigneeFilter}
          onChange={onAssigneeFilterChange}
          options={employeeOptions}
        />
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-3">
        <fieldset className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          <span>Date type</span>
          <div className="flex min-h-12 items-center gap-5 rounded-2xl border border-[color:var(--border)] px-4 text-sm normal-case tracking-normal text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2"><input type="radio" name="task-date-filter-type" checked={dateFilterType === 'work_log'} onChange={() => { onDateFilterTypeChange('work_log'); }} className="h-4 w-4 rounded-full border-slate-300 text-[color:var(--brand)]" /><span>Work log</span></label>
            <InfoPopover content="Matches time-log entries recorded on the selected date or date range." label="About Work log date filtering" />
            <label className="inline-flex cursor-pointer items-center gap-2"><input type="radio" name="task-date-filter-type" checked={dateFilterType === 'work_date'} onChange={() => { onDateFilterTypeChange('work_date'); }} className="h-4 w-4 rounded-full border-slate-300 text-[color:var(--brand)]" /><span>Task active date</span></label>
            <InfoPopover content="Matches tasks whose start and due date range overlaps the selected date or date range." label="About Task active date filtering" />
          </div>
        </fieldset>
        <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500"><span>From</span><FormattedDateInput className="input-field min-h-12" value={dateFrom} max={dateTo || undefined} onChange={updateDateFrom} aria-label="Date range from" title="Date range from" /></label>
        <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500"><span>To</span><FormattedDateInput className="input-field min-h-12" value={dateTo} min={dateFrom || undefined} disabled={!dateFrom} onChange={(event) => { onDateToChange(event.target.value); }} aria-label="Date range to" title="Date range to" /></label>
      </div>

      <div className="flex flex-wrap items-end justify-end gap-3 border-t border-slate-100 pt-4">
        <label className="mr-auto grid gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Rows per page<select value={pageSize} onChange={(event) => { onPageSizeChange(Number(event.target.value)); }} className="control-input min-h-12 w-36 normal-case tracking-normal"><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label>
        <button type="button" className="btn-secondary !h-12 !rounded-xl !px-5 !py-3" onClick={onExport} disabled={pending || exportPending}>{exportPending ? 'Exporting…' : 'Export CSV'}</button>
        <button type="button" className="btn-primary !h-12 !rounded-xl !px-5 !py-3" onClick={onApply} disabled={pending}>{pending ? 'Applying…' : 'Apply filters'}</button>
        <button type="button" className="btn-secondary !h-12 !rounded-xl !px-5 !py-3" onClick={onReset} disabled={pending}>Reset</button>
      </div>
    </div>
  );
}

function FilterDropdown({ label, placeholder, selectedValues, onChange, options }: { label: string; placeholder: string; selectedValues: string[]; onChange: (values: string[]) => void; options: Option[] }) {
  return (
    <div className="grid min-w-0 gap-2">
      <FormLabel>{label}</FormLabel>
      <CheckboxDropdown label={label} placeholder={placeholder} selectedValues={selectedValues} onChange={onChange} clearable emptyMeansAll options={options} />
    </div>
  );
}
