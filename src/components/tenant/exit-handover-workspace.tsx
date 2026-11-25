'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { formatDisplayDate, formatDisplayDateTime } from '@/shared/config/date-display';

type Person = { id: string; displayName: string; employeeCode: string | null; designation: string | null; department: { name: string } | null };
type Task = { id: string; title: string; status: string; priority: string; dueDate: string | null; workspaceProjectId: string | null; assigneeEmployeeId: string | null; assigneeEmployee: { displayName: string } | null; workspaceProject: { name: string } | null };
type State = {
  exitCase: { status: string; employee: { displayName: string } };
  projects: Array<{ id: string; name: string; status: string; client: { displayName: string } }>;
  reportees: Person[];
  ownTasks: Task[];
  reporteeTasks: Task[];
  reviews: Array<{ id: string; submittedByEmployeeId: string; task: Task }>;
  keys: string[]; blockers: string[]; complete: boolean; canCompleteExit: boolean;
  exception: { reason: string; keys: string[]; createdAt: string } | null;
  history: Array<{ id: string; summary: string; actorName: string; createdAt: string; action: string; metadata: Record<string, unknown> }>;
};
const workManagementUrl = '/app/work-management?tab=tasks';
function OpenPage({ href, children }: { href: string; children: string }) {
  // These destinations are same-origin application pages. Keeping the opener
  // creates an auxiliary browser tab, which avoids installed-PWA link capture.
  // Do not use this helper for external or user-provided URLs.
  return <a href={href} target="_blank" rel="opener" className="btn-secondary no-underline" title={`${children} (opens in a browser tab)`}>{children}<span className="sr-only"> (opens in a browser tab)</span></a>;
}

async function api(url: string, body?: unknown): Promise<State> {
  const response = await fetch(url, { cache: 'no-store', credentials: 'include', ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message ?? 'Unable to load work handover');
  return data;
}

export type HandoverReadiness = 'pending' | 'complete' | 'exception';

export function ExitHandoverWorkspace({ exitCaseId, onReadinessChange }: { exitCaseId: string; onReadinessChange?: (readiness: HandoverReadiness) => void }) {
  const [state, setState] = useState<State | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState<'exception' | 'revoke_exception' | null>(null);
  const latestRequest = useRef(0);
  const url = `/api/tenant/exit/cases/${exitCaseId}/handover`;
  const load = useCallback(async (initial = false) => {
    const requestId = ++latestRequest.current;
    if (initial) setLoading(true);
    setRefreshing(true);
    try {
      const next = await api(url);
      if (requestId === latestRequest.current) { setState(next); setError(null); }
    } catch (e) {
      if (requestId === latestRequest.current) setError(e instanceof Error ? e.message : 'Unable to load handover');
    } finally {
      if (requestId === latestRequest.current) { setLoading(false); setRefreshing(false); }
    }
  }, [url]);
  useEffect(() => {
    setState(null);
    void load(true);
    return () => { latestRequest.current++; };
  }, [load]);
  useEffect(() => {
    const refreshOnReturn = () => {
      if (!pending && document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [load, pending]);
  useEffect(() => {
    if (state) onReadinessChange?.(state.complete ? 'complete' : state.canCompleteExit ? 'exception' : 'pending');
  }, [state, onReadinessChange]);

  const apply = async () => {
    if (!confirmation) return;
    setPending(true); setError(null); setNotice(null);
    latestRequest.current++;
    try {
      const next = await api(url, { action: confirmation, reason });
      setState(next); setReason(''); setConfirmation(null);
      setNotice(confirmation === 'exception' ? 'Urgent exit exception recorded. Outstanding responsibilities remain visible for follow-up.' : 'Exception revoked. Outstanding handover now blocks exit completion.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to apply handover'); setConfirmation(null); }
    finally { setPending(false); setRefreshing(false); }
  };
  const editable = state?.exitCase.status !== 'cancelled' && (state?.exitCase.status !== 'completed' || Boolean(state.exception));

  const taskDetails = (task: Task) => <div><p className="font-medium">{task.title}</p><p className="text-sm text-[color:var(--text-muted)]">{task.workspaceProject?.name ?? 'No project'} · {task.status.replaceAll('_', ' ')} · {task.priority} priority · Due {task.dueDate ? formatDisplayDate(task.dueDate) : 'not set'}</p></div>;

  if (loading) return <p role="status">Loading work handover…</p>;
  if (!state) return <div><p className="feedback-error" role="alert">{error}</p><button className="btn-secondary" onClick={() => { void load(true); }}>Retry</button></div>;
  const pendingTasks = state.ownTasks.filter((task) => task.status !== 'awaiting_review').length;
  const awaitingReview = state.ownTasks.filter((task) => task.status === 'awaiting_review').length;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Work handover</h2><p className="text-sm text-[color:var(--text-muted)]">Review {state.exitCase.employee.displayName}’s responsibilities. Open the relevant page to make changes, then return here to check progress.</p></div><button className="btn-secondary" disabled={pending || refreshing} onClick={() => { void load(); }}>{refreshing ? 'Refreshing…' : 'Refresh responsibilities'}</button></div>
    <p className="text-sm text-[color:var(--text-muted)]">Pages open in a new tab. This checklist refreshes automatically when you return.</p>
    <div className="grid gap-3 sm:grid-cols-3" aria-label="Task and review counts">
      {[['Pending tasks', pendingTasks, 'Pending, in progress, and on hold'], ['Tasks awaiting review', awaitingReview, 'This employee’s submitted tasks'], ['Reviews pending with employee', state.reviews.length, 'Reviews assigned to this employee']].map(([label, count, hint]) => <div key={label} className="rounded-xl border border-[color:var(--border)] p-4"><p className="text-sm font-medium">{label}</p><p className="mt-1 text-2xl font-semibold">{count}</p><p className="mt-1 text-xs text-[color:var(--text-muted)]">{hint}</p></div>)}
    </div>
    {error ? <p className="feedback-error" role="alert">{error}</p> : null}
    {notice ? <p className="feedback-success" role="status">{notice}</p> : null}
    <div className={`rounded-xl border p-4 ${state.complete ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`} role="status"><p className="font-semibold">{state.complete ? 'Work handover complete' : `${state.keys.length} responsibilities still need handover`}</p><p className="mt-1 text-sm">{state.complete ? 'There are no outstanding owned projects, active direct reportees, unfinished assigned tasks, or pending reviews.' : state.canCompleteExit ? 'An urgent admin exception permits exit completion. These responsibilities still require follow-up.' : `${state.blockers.length} responsibilities block exit completion. Transfer them or record an urgent admin exception.`}</p></div>
    {state.exception ? <div className="rounded-xl border border-amber-200 p-4 text-sm"><p className="font-semibold">Urgent exit exception · {formatDisplayDateTime(state.exception.createdAt)}</p><p className="mt-1 whitespace-pre-wrap">{state.exception.reason}</p><p className="mt-2">Covers only the responsibilities recorded at approval. Newly assigned responsibilities require handover or a new exception.</p>{state.exitCase.status !== 'completed' && editable ? <button className="btn-secondary mt-3" disabled={pending} onClick={() => { setConfirmation('revoke_exception'); }}>Revoke exception</button> : null}</div> : null}
    <SectionCard title={`Owned projects (${state.projects.length})`} description="Open each project and update its project manager on the project details page.">
      <div className="space-y-3">{state.projects.map((project) => <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--border)] pb-3"><div><p className="font-medium">{project.name}</p><p className="text-sm text-[color:var(--text-muted)]">{project.client.displayName} · {project.status.replaceAll('_', ' ')}</p></div><OpenPage href={`/app/workspaces/projects/${encodeURIComponent(project.id)}`}>Open project</OpenPage></div>)}{!state.projects.length ? <p className="text-sm">No open projects require an owner transfer.</p> : null}</div>
    </SectionCard>
    <SectionCard title={`Direct reportees (${state.reportees.length})`} description="Open each employee’s Employment page to update their reporting manager. Their task assignments stay unchanged.">
      <div className="space-y-3">{state.reportees.map((person) => <div key={person.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--border)] pb-3"><div><p className="font-medium">{person.displayName} {person.employeeCode ? `(${person.employeeCode})` : ''}</p><p className="text-sm text-[color:var(--text-muted)]">{[person.designation, person.department?.name].filter(Boolean).join(' · ')}</p></div><OpenPage href={`/app/employees/${encodeURIComponent(person.id)}?tab=employment`}>Open employment details</OpenPage></div>)}{!state.reportees.length ? <p className="text-sm">No active direct reportees require reassignment.</p> : null}</div>
    </SectionCard>
    <SectionCard title={`Leaving employee’s unfinished tasks (${state.ownTasks.length})`} description={`${pendingTasks} pending tasks · ${awaitingReview} tasks awaiting review. Manage assignments from Work Management.`} actions={<OpenPage href={workManagementUrl}>Open Work Management</OpenPage>}>
      <div className="space-y-3">{state.ownTasks.map((task) => <div key={task.id} className="border-b border-[color:var(--border)] pb-3">{taskDetails(task)}</div>)}{!state.ownTasks.length ? <p className="text-sm">No unfinished assigned tasks require transfer.</p> : null}</div>
    </SectionCard>
    <SectionCard title={`Reviews waiting for this employee (${state.reviews.length})`} description="Open Work Management to manage pending reviews, then return to this checklist." actions={<OpenPage href={workManagementUrl}>Open pending reviews</OpenPage>}>
      <div className="space-y-3">{state.reviews.map((review) => <div key={review.id} className="border-b border-[color:var(--border)] pb-3">{taskDetails(review.task)}</div>)}{!state.reviews.length ? <p className="text-sm">No open reviews require transfer.</p> : null}</div>
    </SectionCard>
    <SectionCard title={`Reportees’ unfinished tasks (${state.reporteeTasks.length})`} description="For visibility only. Manage tasks on the Work Management page." actions={<OpenPage href={workManagementUrl}>Open reportee tasks</OpenPage>}>
      <div className="space-y-3">{state.reporteeTasks.map((task) => <div key={task.id} className="border-b border-[color:var(--border)] pb-3">{taskDetails(task)}<p className="mt-1 text-sm">Assigned to {task.assigneeEmployee?.displayName ?? 'Unknown employee'}</p></div>)}{!state.reporteeTasks.length ? <p className="text-sm">No unfinished reportee tasks.</p> : null}</div>
    </SectionCard>
    {!state.complete && editable && state.exitCase.status !== 'completed' ? <SectionCard title="Urgent exit exception" description="Only a tenant admin can approve this exception. It bypasses the handover gate only; all other exit completion requirements still apply."><label className="grid gap-2 text-sm">Reason for urgent exit<textarea className="control-input min-h-24" value={reason} minLength={10} maxLength={2000} disabled={pending} onChange={(event) => { setReason(event.target.value); }} placeholder="Explain why exit completion must proceed before the remaining handover (at least 10 characters)." /></label><button className="btn-secondary mt-3" disabled={pending || reason.trim().length < 10} onClick={() => { setConfirmation('exception'); }}>Review urgent exception</button></SectionCard> : null}
    {state.history.length ? <SectionCard title="Handover history" description="Transfer confirmations and exceptions record the responsible admin, time, and affected responsibilities."><div className="space-y-3">{state.history.map((event) => <div key={event.id} className="border-b border-[color:var(--border)] pb-3 text-sm"><p className="font-medium">{event.summary}</p><p>{event.actorName} · {formatDisplayDateTime(event.createdAt)}</p>{typeof event.metadata.reason === 'string' ? <p className="mt-1 whitespace-pre-wrap">{event.metadata.reason}</p> : null}</div>)}</div></SectionCard> : null}
    <ConfirmModal open={confirmation !== null} title={confirmation === 'exception' ? 'Approve urgent exit exception?' : 'Revoke urgent exception?'} message={confirmation === 'exception' ? `Allow exit completion with ${state.keys.length} outstanding responsibilities? Reason: ${reason.trim()}. All outstanding items will remain visible for follow-up.` : 'Outstanding responsibilities will block exit completion again.'} confirmLabel={confirmation === 'exception' ? 'Approve exception' : 'Revoke exception'} pending={pending} onCancel={() => { if (!pending) setConfirmation(null); }} onConfirm={() => { void apply(); }} />
  </div>;
}
