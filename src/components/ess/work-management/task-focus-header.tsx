'use client';

import { Check, CheckCircle2, CircleX, Clock3, Pause, Pencil, Play, TriangleAlert, Trash2 } from 'lucide-react';
import { labelize, formatMinutes } from '@/components/ess/work-management/work-management.utils';

type FocusTask = {
  id: string;
  title: string;
  status: string;
  workspaceProjectId: string | null;
  category: { name: string } | null;
  assignee: { displayName: string };
  reviewerOptions: Array<{ id: string; displayName: string }>;
  timeLogs: Array<{ minutesSpent: number }>;
  permissions: { canLogTime: boolean; canEdit: boolean; canArchive: boolean };
};

type TaskFocusHeaderProps = {
  task: FocusTask;
  projectLabel: string | null;
  pending: boolean;
  statusClassName: string;
  onAddTime: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onStart: () => void;
  onPause: () => void;
  onCancel: () => void;
  onComplete: () => void;
  onSubmitForReview: (reviewerId: string) => void;
  onReopen: () => void;
};

export function TaskFocusHeader({ task, projectLabel, pending, statusClassName, onAddTime, onEdit, onArchive, onStart, onPause, onCancel, onComplete, onSubmitForReview, onReopen }: TaskFocusHeaderProps) {
  const totalMinutes = task.timeLogs.reduce((sum, entry) => sum + entry.minutesSpent, 0);
  return <>
    <div className="flex flex-wrap justify-between items-start gap-4">
      <div className="space-y-1 min-w-0"><div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--text-muted)] font-medium">{projectLabel ? <><span>{projectLabel}</span><span aria-hidden="true">|</span></> : null}<span>{task.category?.name ?? 'No activity'}</span><span aria-hidden="true">|</span><span>Assignee: {task.assignee.displayName}</span></div><h2 className="text-xl md:text-2xl font-bold text-[#1E293B] leading-tight">{task.title}</h2></div>
      <div className="flex items-center gap-2 flex-shrink-0">{task.permissions.canLogTime ? <button type="button" disabled={pending} onClick={onAddTime} className="btn-primary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm"><Clock3 aria-hidden="true" className="h-3.5 w-3.5" />Add Time Log</button> : null}{task.permissions.canEdit ? <button type="button" onClick={onEdit} className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm"><Pencil aria-hidden="true" className="h-3 w-3" />Edit</button> : null}{task.permissions.canArchive ? <button type="button" disabled={pending} onClick={onArchive} className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1 shadow-sm text-red-650 border-red-200 hover:bg-red-50"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />Remove</button> : null}</div>
    </div>
    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-4"><div className="space-y-1"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current Status</span><span className={`inline-flex items-center rounded-xl border px-3 py-1 text-xs font-semibold ${statusClassName}`}>{labelize(task.status)}</span></div><div className="flex flex-wrap items-center gap-2">{(task.status === 'pending' || task.status === 'on_hold') ? <button type="button" disabled={pending} onClick={onStart} className="btn-primary !py-2 !px-4 text-xs !bg-[#E11D48] border-none text-white font-semibold flex items-center gap-1.5"><Play aria-hidden="true" className="h-3.5 w-3.5" />{task.status === 'on_hold' ? 'Resume Work' : 'Start Work'}</button> : null}{task.status === 'in_progress' ? <><button type="button" disabled={pending} onClick={onPause} className="btn-secondary !py-2.5 !px-4 text-sm flex items-center gap-1.5"><Pause aria-hidden="true" className="h-4 w-4" />Pause Work</button><button type="button" disabled={pending} onClick={onCancel} className="btn-secondary !py-2.5 !px-4 text-sm text-red-600 border-red-200 flex items-center gap-1.5"><CircleX aria-hidden="true" className="h-4 w-4" />Cancel Task</button><button type="button" disabled={pending} onClick={onComplete} className="btn-secondary !py-2.5 !px-4 text-sm text-emerald-600 border-emerald-200 flex items-center gap-1.5"><Check aria-hidden="true" className="h-4 w-4" />Complete Task</button>{task.reviewerOptions.length ? <button type="button" disabled={pending} onClick={() => onSubmitForReview(task.reviewerOptions[0].id)} className="btn-primary !py-2.5 !px-5 text-sm flex items-center gap-1.5"><CheckCircle2 aria-hidden="true" className="h-4 w-4" />Submit for Review</button> : null}</> : null}{task.status === 'awaiting_review' ? <span className="text-xs font-medium text-slate-500 italic">Awaiting feedback from reviewer</span> : null}{task.status === 'completed' ? <><button type="button" disabled={pending} onClick={onReopen} className="btn-primary !py-2.5 !px-4 text-sm">Reopen to In Progress</button><span className="flex items-center gap-1.5 text-emerald-600 font-bold text-sm bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5"><CheckCircle2 className="h-5 w-5" />Task Completed!</span><span className="flex items-center gap-1.5 text-slate-700 font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"><Clock3 className="h-4 w-4" />Time taken: {formatMinutes(totalMinutes)}</span>{totalMinutes === 0 ? <span className="flex items-center gap-1.5 text-amber-700 font-bold text-xs bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5"><TriangleAlert className="h-3.5 w-3.5" />Missing Time Log!</span> : null}</> : null}</div></div>
  </>;
}
