'use client';

import { Flame } from 'lucide-react';

type TaskDetailOverviewProps = {
  task: {
    dueDate: string | null;
    startDate: string | null;
    priority: string;
    description: string | null;
    permissions: { canEdit: boolean };
  };
  formatDate: (value: string | null) => string;
  renderFormattedContent: (text: string | null) => React.ReactNode;
  onAddDescription: () => void;
};

export function TaskDetailOverview({
  task,
  formatDate,
  renderFormattedContent,
  onAddDescription
}: TaskDetailOverviewProps) {
  return (
    <>
      <div className="border-t border-b border-slate-200 py-3 flex flex-wrap items-center gap-6 text-sm text-slate-700">
        <div>
          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Due Date:</span>{' '}
          <span className="font-semibold text-slate-800">{task.dueDate ? formatDate(task.dueDate) : 'No due date'}</span>
        </div>
        <div className="h-4 w-px bg-slate-200" />
        <div>
          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Start Date:</span>{' '}
          <span className="font-semibold text-slate-800">{task.startDate ? formatDate(task.startDate) : 'No start date'}</span>
        </div>
        <div className="h-4 w-px bg-slate-200" />
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-wider">Priority:</span>
          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${task.priority === 'urgent' ? 'bg-red-100 text-[#DC2626]' : task.priority === 'high' ? 'bg-orange-100 text-[#EA580C]' : task.priority === 'medium' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>
            {task.priority === 'urgent' ? <span className="inline-flex items-center gap-1"><Flame aria-hidden="true" className="h-3 w-3 fill-current" /> URGENT</span> : task.priority.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-slate-800">Description</h3>
        {task.description ? (
          <div className="text-sm text-slate-600 leading-relaxed">{renderFormattedContent(task.description)}</div>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-slate-400 italic">No description provided.</p>
            {task.permissions.canEdit ? (
              <button type="button" onClick={onAddDescription} className="text-xs font-semibold text-[color:var(--brand)] hover:underline flex items-center gap-1">
                + Add Description
              </button>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
