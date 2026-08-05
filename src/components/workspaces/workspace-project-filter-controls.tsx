'use client';

import { ChangeEvent } from 'react';
import type { WorkspaceProjectMember } from '@/modules/workspaces';

type WorkspaceProjectFilterControlsProps = {
  currentEmployeeId?: string;
  currentEndDate?: string;
  currentStartDate?: string;
  disabled?: boolean;
  idPrefix?: string;
  loadingLabel?: string;
  members: WorkspaceProjectMember[];
  onClear: () => void;
  onEndDateChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onMemberChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onStartDateChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

export function WorkspaceProjectFilterControls({
  currentEmployeeId = '',
  currentEndDate = '',
  currentStartDate = '',
  disabled = false,
  idPrefix = 'project-filter',
  loadingLabel = 'Loading...',
  members,
  onClear,
  onEndDateChange,
  onMemberChange,
  onStartDateChange
}: WorkspaceProjectFilterControlsProps) {
  const hasActiveFilters = Boolean(currentEmployeeId || currentStartDate || currentEndDate);
  const memberFilterId = `${idPrefix}-member-filter`;
  const startDateFilterId = `${idPrefix}-start-date-filter`;
  const endDateFilterId = `${idPrefix}-end-date-filter`;

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 shadow-sm backdrop-blur-sm">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full sm:w-60">
            <label htmlFor={memberFilterId} className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Filter by Member
            </label>
            <div className="relative">
              <select
                id={memberFilterId}
                value={currentEmployeeId}
                onChange={onMemberChange}
                disabled={disabled}
                className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 transition-all focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-wait disabled:bg-slate-100"
              >
                <option value="">All Members</option>
                {members.map((member) => (
                  <option key={member.employee.id} value={member.employee.id}>
                    {member.employee.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="w-full sm:w-44">
            <label htmlFor={startDateFilterId} className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Start Date
            </label>
            <input
              id={startDateFilterId}
              type="date"
              value={currentStartDate}
              onChange={onStartDateChange}
              disabled={disabled}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 transition-all focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-wait disabled:bg-slate-100"
            />
          </div>

          <div className="w-full sm:w-44">
            <label htmlFor={endDateFilterId} className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              End Date
            </label>
            <input
              id={endDateFilterId}
              type="date"
              value={currentEndDate}
              onChange={onEndDateChange}
              disabled={disabled}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 transition-all focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-wait disabled:bg-slate-100"
            />
          </div>
        </div>

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition-all duration-200 hover:border-rose-300 hover:bg-rose-100 active:bg-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            {disabled ? loadingLabel : 'Clear Filters'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
