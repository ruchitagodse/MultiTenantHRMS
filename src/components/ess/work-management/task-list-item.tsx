'use client';

import { Clock3, TriangleAlert } from 'lucide-react';

export type TaskListItemTask = {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string | null;
  completedAt: string | null;
  workspaceProjectId: string | null;
  category: { categoryColor?: string } | null;
  totalTimeLoggedMinutes: number;
};

type TaskListItemProps = {
  task: TaskListItemTask;
  isSelected: boolean;
  isArchivedView: boolean;
  isBucketView: boolean;
  friendlyDue: string;
  isOverdue: boolean;
  displayedTimeMinutes: number;
  latestReviewOutcome: string | null;
  projectLabel: string;
  ribbonStyles: { borderClass: string; ribbonClass: string };
  statusClassName: string;
  statusText: string;
  onSelect: (taskId: string) => void;
};

export function TaskListItem({
  task,
  isSelected,
  isArchivedView,
  isBucketView,
  friendlyDue,
  isOverdue,
  displayedTimeMinutes,
  latestReviewOutcome,
  projectLabel,
  ribbonStyles,
  statusClassName,
  statusText,
  onSelect
}: TaskListItemProps) {
  return (
    <button
      type="button"
      data-task-id={task.id}
      onClick={() => onSelect(task.id)}
      className={`w-full text-left px-4 pb-2 pt-2 rounded-2xl border transition-all flex flex-col gap-1 shadow-sm relative overflow-visible flex-shrink-0 ${isSelected ? 'border-[color:var(--border)] border-b-4 border-b-[color:var(--brand)] bg-white' : 'border-[color:var(--border)] bg-white hover:bg-slate-50'} border-l-4 ${ribbonStyles.borderClass}`}
      style={{ backgroundColor: task.category?.categoryColor && task.category.categoryColor !== '#ffffff' ? `color-mix(in srgb, ${task.category.categoryColor} 14%, white)` : '#ffffff' }}
    >
      <div className="pointer-events-none absolute left-3 right-3 top-1.5 z-10 flex flex-wrap justify-end gap-1">
        <span
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide shadow-sm ${ribbonStyles.ribbonClass}`}
          style={{ ...(task.priority === 'urgent' ? { animation: 'urgent-ribbon-blink 1s ease-in-out infinite', color: undefined } : {}) }}
        >
          {task.priority}
        </span>
        {latestReviewOutcome ? (
          <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white shadow-sm ${latestReviewOutcome === 'approved' ? 'bg-emerald-600' : 'bg-orange-500'}`}>
            {latestReviewOutcome === 'approved' ? 'Approved' : 'Reviewed'}
          </span>
        ) : null}
        <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide shadow-sm ${isArchivedView ? 'border-slate-300 bg-slate-100 text-slate-600' : isBucketView ? 'border-amber-200 bg-amber-50 text-amber-700' : statusClassName}`}>
          {isArchivedView ? 'Archived' : isBucketView ? 'Bucket' : statusText}
        </span>
      </div>

      <div className="flex min-w-0 items-start gap-2 pr-28">
        <span className="block min-w-0 flex-1 truncate whitespace-nowrap font-semibold text-slate-900 text-sm md:text-base leading-tight">{task.title}</span>
      </div>
      <div className="flex items-center justify-between text-[11px] leading-tight">
        <div className="flex items-center gap-1 flex-wrap">
          {(task.status === 'completed' || displayedTimeMinutes > 0) && (
            <>
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[9px] font-bold text-slate-600 bg-slate-100 rounded px-1 py-0.5">
                <Clock3 aria-hidden="true" className="h-3 w-3" />
                {displayedTimeMinutes >= 60 ? `${Math.floor(displayedTimeMinutes / 60)}h${displayedTimeMinutes % 60 ? ` ${displayedTimeMinutes % 60}m` : ''}` : `${displayedTimeMinutes}m`}
              </span>
              {task.totalTimeLoggedMinutes === 0 ? (
                <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                  <span className="inline-flex items-center gap-1"><TriangleAlert aria-hidden="true" className="h-3 w-3" /> Missing Time Log!</span>
                </span>
              ) : null}
            </>
          )}
          <span className="text-[color:var(--text-muted)]">{projectLabel}</span>
        </div>
        <span className={`text-[color:var(--text-muted)] ${isOverdue ? 'text-red-500 font-semibold' : ''}`}>{friendlyDue}</span>
      </div>
    </button>
  );
}
