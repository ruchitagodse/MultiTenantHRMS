'use client';

import { ChangeEvent, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { WorkspaceProjectFilterControls } from '@/components/workspaces/workspace-project-filter-controls';
import { ArchiveCategoryButton, CategoryDrawerButton } from '@/components/workspaces/workspace-project-drawers';
import type { WorkspaceProjectCategory, WorkspaceProjectMember } from '@/modules/workspaces';

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(value))
    : 'Not set';

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

type WorkspaceProjectCategoriesSectionProps = {
  apiBase: string;
  canManageCategories: boolean;
  categories: WorkspaceProjectCategory[];
  currentEmployeeId?: string;
  currentEndDate?: string;
  currentStartDate?: string;
  includeArchivedCategories: boolean;
  members: WorkspaceProjectMember[];
  projectId: string;
};

export function WorkspaceProjectCategoriesSection({
  apiBase,
  canManageCategories,
  categories,
  currentEmployeeId = '',
  currentEndDate = '',
  currentStartDate = '',
  includeArchivedCategories,
  members,
  projectId
}: WorkspaceProjectCategoriesSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const pushParams = (params: URLSearchParams) => {
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}#categories` : `${pathname}#categories`);
    });
  };

  const updateFilters = (updates: { employeeId?: string; startDate?: string; endDate?: string; clear?: boolean }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.clear) {
      params.delete('categoryEmployeeId');
      params.delete('categoryStartDate');
      params.delete('categoryEndDate');
    } else {
      if (updates.employeeId !== undefined) {
        if (updates.employeeId) {
          params.set('categoryEmployeeId', updates.employeeId);
        } else {
          params.delete('categoryEmployeeId');
        }
      }

      if (updates.startDate !== undefined) {
        if (updates.startDate) {
          params.set('categoryStartDate', updates.startDate);
        } else {
          params.delete('categoryStartDate');
        }
      }

      if (updates.endDate !== undefined) {
        if (updates.endDate) {
          params.set('categoryEndDate', updates.endDate);
        } else {
          params.delete('categoryEndDate');
        }
      }
    }

    pushParams(params);
  };

  const onArchivedToggleChange = (nextChecked: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextChecked) {
      params.set('includeArchivedCategories', '1');
    } else {
      params.delete('includeArchivedCategories');
    }

    pushParams(params);
  };

  const handleMemberChange = (event: ChangeEvent<HTMLSelectElement>) => {
    updateFilters({ employeeId: event.target.value });
  };

  const handleStartDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ startDate: event.target.value });
  };

  const handleEndDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateFilters({ endDate: event.target.value });
  };

  return (
    <SectionCard
      label="Project work classification"
      title="Work categories"
      description="Categories are the project activities used to classify work-management tasks."
      actions={(
        <div className="flex flex-wrap items-center justify-end gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-600" aria-busy={pending}>
            <input
              type="checkbox"
              checked={includeArchivedCategories}
              disabled={pending}
              onChange={(event) => { onArchivedToggleChange(event.target.checked); }}
              className="h-4 w-4"
            />
            <span>{pending ? 'Loading...' : 'Show archived'}</span>
          </label>
          {canManageCategories ? <CategoryDrawerButton projectId={projectId} apiBase={apiBase} /> : null}
        </div>
      )}
    >
      <WorkspaceProjectFilterControls
        currentEmployeeId={currentEmployeeId}
        currentEndDate={currentEndDate}
        currentStartDate={currentStartDate}
        disabled={pending}
        idPrefix="category"
        loadingLabel="Loading..."
        members={members}
        onClear={() => { updateFilters({ clear: true }); }}
        onEndDateChange={handleEndDateChange}
        onMemberChange={handleMemberChange}
        onStartDateChange={handleStartDateChange}
      />

      <div className="table-shell relative mt-4">
        {pending ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm">
              Loading work categories...
            </div>
          </div>
        ) : null}

        <table className={`w-full min-w-[1100px] text-left text-sm transition-opacity ${pending ? 'opacity-40' : 'opacity-100'}`}>
          <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            <tr>
              <th className="px-5 py-3 font-semibold">Category</th>
              <th className="px-5 py-3 text-center font-semibold">Members</th>
              <th className="px-5 py-3 font-semibold">Tasks</th>
              <th className="px-5 py-3 font-semibold">Completed tasks</th>
              <th className="px-5 py-3 font-semibold">Logged time</th>
              <th className="px-5 py-3 text-center font-semibold">Open issues</th>
              <th className="px-5 py-3 font-semibold">Latest update</th>
              <th className="px-5 py-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <tr key={category.id} className="border-t border-[color:var(--border)]">
                <td className="max-w-64 px-5 py-4">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">{category.name}</p>
                    {category.archivedAt ? (
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Archived
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{category.description}</p>
                </td>
                <td className="px-5 py-4 text-center font-semibold text-slate-700">{category.memberCount}</td>
                <td className="px-5 py-4 font-semibold text-slate-700">{category.taskCount}</td>
                <td className="px-5 py-4 font-semibold text-slate-700">{category.completedTaskCount}</td>
                <td className="px-5 py-4 font-semibold text-slate-700">{formatMinutes(category.completedTaskTimeMinutes)}</td>
                <td className="px-5 py-4 text-center">
                  <span className="text-slate-500">-</span>
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(category.latestWorkUpdateAt)}</td>
                <td className="px-5 py-4 text-right">
                  {canManageCategories ? (
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      {!category.archivedAt ? <CategoryDrawerButton projectId={projectId} apiBase={apiBase} category={category} /> : null}
                      <ArchiveCategoryButton projectId={projectId} apiBase={apiBase} category={category} />
                    </div>
                  ) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {categories.length === 0 ? (
          <p className="py-8 text-sm text-slate-500">
            {pending ? 'Loading work categories...' : 'No work categories have been linked to this project.'}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
