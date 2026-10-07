'use client';

import { TableLoading } from '@/components/ui/table-loading';
import type { TaskSummary } from '@/modules/work-management/work-management.types';

type LogBreakdownEntry = { employeeId: string; displayName: string; minutes: number };

export type AllTasksTableProps = {
  tasks: TaskSummary[];
  taskMeta: { page: number; pageSize: number; total: number; totalPages: number };
  pending: boolean;
  formatDate: (value: string | null) => string;
  formatMinutes: (minutes: number) => string;
  labelize: (value: string) => string;
  priorityTone: (priority: string) => string;
  workedOnDateLabel: (task: TaskSummary) => string;
  displayedLoggedMinutes: (task: TaskSummary) => number;
  workLogBreakdown: (task: TaskSummary) => LogBreakdownEntry[];
  onViewTask: (taskId: string) => void;
  onReassignTask: (task: TaskSummary) => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
};

export function AllTasksTable({
  tasks,
  taskMeta,
  pending,
  formatDate,
  formatMinutes,
  labelize,
  priorityTone,
  workedOnDateLabel,
  displayedLoggedMinutes,
  workLogBreakdown,
  onViewTask,
  onReassignTask,
  onPreviousPage,
  onNextPage
}: AllTasksTableProps) {
  return (
    <>
      <div className="relative mt-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4 md:p-5" aria-busy={pending}>
        <TableLoading pending={pending} />
        {tasks.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">No tasks found for this date and filter selection.</p>
            <p className="mt-2 text-sm text-slate-500">Try changing the date range or choosing different Client, Project, Category, or Employee options.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                {['Task Name', 'Category', 'Current Assignee', 'Logged By', 'Assigned By', 'Start Date', 'Due Date', 'Worked On Date', 'Status', 'Priority', 'Time Logged', 'Actions'].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => {
                  const logBreakdown = workLogBreakdown(task);
                  const hasHistoricalLogger = logBreakdown.some((entry) => entry.employeeId !== task.assignee.employeeId);
                  return (
                    <tr key={task.id}>
                      <td className="px-3 py-4"><p className="font-semibold text-slate-900">{task.title}</p></td>
                      <td className="px-3 py-4">{task.category?.name ?? 'No activity'}</td>
                      <td className="px-3 py-4"><div className="space-y-1"><p className="font-medium text-slate-900">{task.assignee.displayName}</p>{task.wasReassigned && hasHistoricalLogger ? <span className="status-pill-warning">Reassigned</span> : null}</div></td>
                      <td className="px-3 py-4">{logBreakdown.length > 0 ? <div className="space-y-1">{logBreakdown.map((entry) => <p key={entry.employeeId} className="whitespace-nowrap text-xs text-slate-700"><span className="font-medium">{entry.displayName}</span>{' · '}{formatMinutes(entry.minutes)}</p>)}{task.wasReassigned && hasHistoricalLogger ? <p className="text-[11px] text-amber-700">Historical time remains with the original logger.</p> : null}</div> : <span className="text-xs text-slate-500">No time logged</span>}</td>
                      <td className="px-3 py-4">{task.assignedBy.displayName}</td>
                      <td className="px-3 py-4">{formatDate(task.startDate)}</td>
                      <td className="px-3 py-4">{formatDate(task.dueDate)}</td>
                      <td className="px-3 py-4">{workedOnDateLabel(task)}</td>
                      <td className="px-3 py-4"><span className="status-pill-neutral">{labelize(task.status)}</span></td>
                      <td className="px-3 py-4"><span className={priorityTone(task.priority)}>{labelize(task.priority)}</span></td>
                      <td className="px-3 py-4">{formatMinutes(displayedLoggedMinutes(task))}</td>
                      <td className="px-3 py-4"><div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={() => { onViewTask(task.id); }}>View</button>{task.permissions.canReassign ? <button type="button" className="btn-secondary" onClick={() => { onReassignTask(task); }}>Reassign</button> : null}</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm text-slate-600">
        <span>{taskMeta.total === 0 ? 'No tasks to show' : `Showing ${(taskMeta.page - 1) * taskMeta.pageSize + 1}–${Math.min(taskMeta.page * taskMeta.pageSize, taskMeta.total)} of ${taskMeta.total}`}</span>
        <div className="flex items-center gap-3"><button type="button" className="btn-secondary" disabled={pending || taskMeta.page <= 1} onClick={onPreviousPage}>Previous</button><span>Page {taskMeta.page} of {taskMeta.totalPages}</span><button type="button" className="btn-secondary" disabled={pending || taskMeta.page >= taskMeta.totalPages} onClick={onNextPage}>Next</button></div>
      </div>
    </>
  );
}
