'use client';

/* eslint-disable @typescript-eslint/no-misused-promises -- form submission handlers await API requests. */

import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { WorkspaceProjectCategory, WorkspaceProjectTask } from '@/modules/workspaces';

type Option = { id: string; label: string };
type TaskView = 'assigned' | 'completed' | 'all';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'No due date';
const words = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
const activeStatuses = new Set(['pending', 'in_progress', 'on_hold']);

async function request(url: string, method: 'POST' | 'PATCH', payload: Record<string, unknown>) {
  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(result?.error?.message ?? 'Request failed');
}

export function WorkspaceProjectTasks({
  projectId,
  tasks,
  categories,
  employees,
  canManage,
  taskApiBase
}: {
  projectId: string;
  tasks: WorkspaceProjectTask[];
  categories: WorkspaceProjectCategory[];
  employees: Option[];
  canManage: boolean;
  taskApiBase: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<TaskView>('assigned');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WorkspaceProjectTask | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!createOpen && !editingTask) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) { setCreateOpen(false); setEditingTask(null); }
    };
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.body.style.overflow = previousOverflow;
    };
  }, [createOpen, editingTask, pending]);

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    if (view === 'completed') return task.status === 'completed';
    if (view === 'assigned') return activeStatuses.has(task.status);
    return true;
  }), [tasks, view]);

  const createTask = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await request(`${taskApiBase}/tasks`, 'POST', {
        workspaceProjectId: projectId,
        categoryId: form.get('categoryId'),
        title: form.get('title'),
        description: form.get('description') || null,
        assigneeEmployeeId: form.get('assigneeEmployeeId'),
        dueDate: form.get('dueDate') || null,
        priority: form.get('priority')
      });
      setCreateOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create task');
    } finally {
      setPending(false);
    }
  };

  const editTask = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingTask) return;
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const readField = (name: string) => {
      const value = form.get(name);
      return typeof value === 'string' ? value : '';
    };
    const assigneeEmployeeId = readField('assigneeEmployeeId');
    const status = readField('status');
    try {
      await request(`${taskApiBase}/tasks/${editingTask.id}`, 'PATCH', {
        workspaceProjectId: projectId,
        categoryId: form.get('categoryId'),
        title: form.get('title'),
        description: form.get('description') || null,
        dueDate: form.get('dueDate') || null,
        priority: form.get('priority')
      });
      if (assigneeEmployeeId !== editingTask.assignee.employeeId) {
        await request(`${taskApiBase}/tasks/${editingTask.id}/reassign`, 'POST', { assigneeEmployeeId });
      }
      if (status !== editingTask.status) {
        await request(`${taskApiBase}/tasks/${editingTask.id}/status`, 'POST', { status });
      }
      setEditingTask(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update task');
    } finally {
      setPending(false);
    }
  };

  const completedCount = tasks.filter((task) => task.status === 'completed').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Task status">
          {([
            ['assigned', `Assigned (${String(tasks.filter((task) => activeStatuses.has(task.status)).length)})`],
            ['completed', `Completed (${String(completedCount)})`],
            ['all', `All (${String(tasks.length)})`]
          ] as const).map(([key, text]) => (
            <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => { setView(key); }} className={view === key ? 'rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm' : 'rounded-lg px-3 py-2 text-sm font-semibold text-slate-600'}>{text}</button>
          ))}
        </div>
        {canManage ? (
          <button type="button" className="btn-primary !rounded-xl !px-4 !py-2.5" disabled={categories.length === 0 || employees.length === 0} onClick={() => { setError(null); setCreateOpen(true); }}>
            New task
          </button>
        ) : null}
      </div>

      {canManage && categories.length === 0 ? <p className="feedback-warning">Add a work category before creating the first task.</p> : null}
      {error && !createOpen && !editingTask ? <p className="feedback-error" role="alert">{error}</p> : null}

      <div className="table-shell">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            <tr><th className="px-5 py-3">Task</th><th className="px-5 py-3">Category</th><th className="px-5 py-3">Assignee</th><th className="px-5 py-3">Due</th><th className="px-5 py-3">Priority</th><th className="px-5 py-3">Status</th>{canManage ? <th className="px-5 py-3 text-right">Action</th> : null}</tr>
          </thead>
          <tbody>
            {visibleTasks.map((task) => (
              <tr key={task.id} className="border-t border-[color:var(--border)] align-top">
                <td className="max-w-80 px-5 py-4"><p className="font-semibold text-slate-900">{task.title}</p>{task.description ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{task.description}</p> : null}</td>
                <td className="px-5 py-4 text-slate-600">{task.category.name}</td>
                <td className="px-5 py-4"><p className="font-semibold text-slate-800">{task.assignee.displayName}</p><p className="mt-1 text-xs text-slate-500">{task.assignee.email}</p></td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-600">{date(task.dueDate)}</td>
                <td className="px-5 py-4"><span className="status-pill-neutral">{words(task.priority)}</span></td>
                <td className="px-5 py-4"><span className={task.status === 'completed' ? 'status-pill-success' : task.status === 'cancelled' ? 'status-pill-danger' : 'status-pill-neutral'}>{words(task.status)}</span></td>
                {canManage ? (
                  <td className="px-5 py-4 text-right">
                    <button type="button" className="text-sm font-semibold text-blue-700 hover:text-blue-900 hover:underline" onClick={() => { setError(null); setEditingTask(task); }}>Edit task</button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {visibleTasks.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No {view === 'all' ? '' : `${view} `}tasks found for this project.</p> : null}
      </div>

      {createOpen ? (
        <><button type="button" className="app-drawer-backdrop" aria-label="Close new task" onClick={pending ? undefined : () => { setCreateOpen(false); }} /><aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Create project task"><div className="flex items-start justify-between gap-4"><div><p className="section-label">Project tasks</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Create task</h2><p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">Assign a categorized task to a project team member.</p></div><button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setCreateOpen(false); }}>Close</button></div><form onSubmit={createTask} className="mt-8 space-y-5"><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Title<input name="title" required minLength={2} maxLength={160} className="control-input" autoFocus /></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Category<select name="categoryId" required defaultValue="" className="control-input"><option value="" disabled>Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Assignee<select name="assigneeEmployeeId" required defaultValue="" className="control-input"><option value="" disabled>Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}</select></label><div className="grid gap-5 sm:grid-cols-2"><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Due date<input name="dueDate" type="date" className="control-input" /></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Priority<select name="priority" defaultValue="medium" className="control-input"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label></div><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Description<textarea name="description" rows={5} maxLength={5000} className="control-textarea" /></label>{error ? <p className="feedback-error" role="alert">{error}</p> : null}<div className="flex justify-end gap-3 border-t border-[color:var(--border)] pt-5"><button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setCreateOpen(false); }}>Cancel</button><button type="submit" className="btn-primary !rounded-xl !px-4 !py-2.5" disabled={pending}>{pending ? 'Creating...' : 'Create task'}</button></div></form></aside></>
      ) : null}

      {editingTask ? (
        <><button type="button" className="app-drawer-backdrop" aria-label="Close edit task" onClick={pending ? undefined : () => { setEditingTask(null); }} /><aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Edit project task"><div className="flex items-start justify-between gap-4"><div><p className="section-label">Project tasks</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Edit task</h2><p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">Change task details, assignment, and delivery status.</p></div><button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setEditingTask(null); }}>Close</button></div><form onSubmit={editTask} className="mt-8 space-y-5"><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Title<input name="title" required minLength={2} maxLength={160} defaultValue={editingTask.title} className="control-input" autoFocus /></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Category<select name="categoryId" required defaultValue={editingTask.category.id} className="control-input">{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Assignee<select name="assigneeEmployeeId" required defaultValue={editingTask.assignee.employeeId} className="control-input">{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}</select></label><div className="grid gap-5 sm:grid-cols-2"><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Due date<input name="dueDate" type="date" defaultValue={editingTask.dueDate?.slice(0, 10) ?? ''} className="control-input" /></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Priority<select name="priority" defaultValue={editingTask.priority} className="control-input"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label></div><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Status<select name="status" defaultValue={editingTask.status} className="control-input"><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="on_hold">On hold</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label><label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Description<textarea name="description" rows={5} maxLength={5000} defaultValue={editingTask.description ?? ''} className="control-textarea" /></label>{error ? <p className="feedback-error" role="alert">{error}</p> : null}<div className="flex justify-end gap-3 border-t border-[color:var(--border)] pt-5"><button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setEditingTask(null); }}>Cancel</button><button type="submit" className="btn-primary !rounded-xl !px-4 !py-2.5" disabled={pending}>{pending ? 'Saving...' : 'Save changes'}</button></div></form></aside></>
      ) : null}
    </div>
  );
}
