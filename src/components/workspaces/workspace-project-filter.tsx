'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ChangeEvent } from 'react';

type FilterBarProps = {
  members: Array<{
    employee: {
      id: string;
      displayName: string;
    };
  }>;
  currentEmployeeId?: string;
  currentStartDate?: string;
  currentEndDate?: string;
};

export function WorkspaceProjectFilterBar({
  members,
  currentEmployeeId = '',
  currentStartDate = '',
  currentEndDate = ''
}: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateFilters = (updates: { employeeId?: string; startDate?: string; endDate?: string; clear?: boolean }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.clear) {
      params.delete('employeeId');
      params.delete('startDate');
      params.delete('endDate');
    } else {
      if (updates.employeeId !== undefined) {
        if (updates.employeeId) {
          params.set('employeeId', updates.employeeId);
        } else {
          params.delete('employeeId');
        }
      }
      if (updates.startDate !== undefined) {
        if (updates.startDate) {
          params.set('startDate', updates.startDate);
        } else {
          params.delete('startDate');
        }
      }
      if (updates.endDate !== undefined) {
        if (updates.endDate) {
          params.set('endDate', updates.endDate);
        } else {
          params.delete('endDate');
        }
      }
    }

    router.push(`${pathname}?${params.toString()}#categories`);
  };

  const handleMemberChange = (e: ChangeEvent<HTMLSelectElement>) => {
    updateFilters({ employeeId: e.target.value });
  };

  const handleStartDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ startDate: e.target.value });
  };

  const handleEndDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ endDate: e.target.value });
  };

  const handleClear = () => {
    updateFilters({ clear: true });
  };

  const hasActiveFilters = Boolean(currentEmployeeId || currentStartDate || currentEndDate);

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 shadow-sm backdrop-blur-sm">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          {/* Member Dropdown */}
          <div className="w-full sm:w-60">
            <label htmlFor="member-filter" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Filter by Member
            </label>
            <div className="relative">
              <select
                id="member-filter"
                value={currentEmployeeId}
                onChange={handleMemberChange}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer"
              >
                <option value="">All Members</option>
                {members.map((m) => (
                  <option key={m.employee.id} value={m.employee.id}>
                    {m.employee.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date range - Start Date */}
          <div className="w-full sm:w-44">
            <label htmlFor="start-date-filter" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Start Date
            </label>
            <input
              id="start-date-filter"
              type="date"
              value={currentStartDate}
              onChange={handleStartDateChange}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>

          {/* Date range - End Date */}
          <div className="w-full sm:w-44">
            <label htmlFor="end-date-filter" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              End Date
            </label>
            <input
              id="end-date-filter"
              type="date"
              value={currentEndDate}
              onChange={handleEndDateChange}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>
        </div>

        {/* Clear Filters Button */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 hover:border-rose-300 active:bg-rose-200 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Clear Filters
          </button>
        )}
      </div>
    </div>
  );
}
